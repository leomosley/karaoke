import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { startWifi } from "./wifi.mjs";

const SECONDS = Number(process.env.BENCH_SECONDS ?? 25);
const CHROME =
  process.env.CHROME_PATH ??
  join(homedir(), ".cache/ms-playwright/chromium-1248/chrome-linux64/chrome");

const PROFILES = {
  "good wifi": { delayMs: 1.5, jitterMs: 1, loss: 0, stallMs: 0, stallEveryMs: 1000 },
  "busy wifi": { delayMs: 3, jitterMs: 6, loss: 0.01, stallMs: 0, stallEveryMs: 1000 },
  "busy wifi, slow TV": { delayMs: 3, jitterMs: 6, loss: 0.01, stallMs: 0, stallEveryMs: 1000, cpuSlowdown: 6 },
  "bad wifi": { delayMs: 5, jitterMs: 12, loss: 0.03, stallMs: 60, stallEveryMs: 4000 },
};

const percentile = (values, fraction) =>
  [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * fraction)];

const { outputFiles } = await build({
  entryPoints: ["bench/page.ts"],
  bundle: true,
  write: false,
  format: "iife",
});

const server = createServer(async ({ url }, response) => {
  if (url === "/") return response.setHeader("content-type", "text/html").end("<!doctype html>");
  if (!/^\/worklets\/[\w-]+\.js$/.test(url)) return response.writeHead(404).end();
  response.setHeader("content-type", "text/javascript").end(await readFile(join("public", url)));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

const browser = await chromium.launch({
  executablePath: CHROME,
  args: ["--autoplay-policy=no-user-gesture-required", "--disable-features=WebRtcHideLocalIpsWithMdns"],
});

const measure = async (network, profile, pipeline) => {
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.error(error));
  const links = [];
  await page.exposeFunction("startWifi", async (phone, stage) => {
    const link = await startWifi({ phone, stage, profile });
    links.push(link);
    return { stagePortForPhone: link.stagePortForPhone, phonePortForStage: link.phonePortForStage };
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const devtools = await page.context().newCDPSession(page);
  await devtools.send("Emulation.setCPUThrottlingRate", { rate: profile.cpuSlowdown ?? 1 });
  await page.addScriptTag({ content: outputFiles[0].text });
  const { delays, buffer } = await page.evaluate(([name, seconds]) => window.runBench(name, seconds), [pipeline, SECONDS]);
  await page.close();
  links.forEach((link) => link.stop());
  return {
    network,
    pipeline,
    "median ms": percentile(delays, 0.5),
    "p95 ms": percentile(delays, 0.95),
    heard: delays.length,
    "buffer ms": buffer?.bufferedMilliseconds,
    dropouts: buffer?.dropouts,
  };
};

const results = [];
for (const [network, profile] of Object.entries(PROFILES)) {
  for (const pipeline of ["harness-floor", "webrtc-call", "raw-worklet"]) {
    results.push(await measure(network, profile, pipeline));
  }
}
console.table(results);
await browser.close();
server.close();
