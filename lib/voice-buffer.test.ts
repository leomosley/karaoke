import { describe, expect, it } from "vitest";
import { createVoiceBuffer } from "@/lib/voice-buffer";
import { BLOCK_FRAMES, decodePacket, encodePacket, toInt16 } from "@/lib/voice-packet";

type Network = {
  readonly phoneRate: number;
  readonly delayMs: (block: number) => number;
  readonly isLost: (block: number) => boolean;
  readonly callbackFrames: number;
};

const STAGE_RATE = 48000;
const QUANTUM_FRAMES = 128;
const TONE_HZ = 200;

const seededRandom = (block: number): number => {
  const hash = Math.sin(block * 12.9898) * 43758.5453;
  return hash - Math.floor(hash);
};

const simulate = ({ phoneRate, delayMs, isLost, callbackFrames }: Network, seconds: number) => {
  const buffer = createVoiceBuffer({ sourceRate: STAGE_RATE, outputRate: STAGE_RATE, callbackFrames });
  const block = (index: number): Int16Array =>
    Int16Array.from({ length: BLOCK_FRAMES }, (_, offset) =>
      toInt16(0.5 * Math.sin((2 * Math.PI * TONE_HZ * (index * BLOCK_FRAMES + offset)) / STAGE_RATE)),
    );
  const arrivals = Array.from({ length: Math.floor((seconds * phoneRate) / BLOCK_FRAMES) }, (_, index) => ({
    index,
    time: ((index + 1) * BLOCK_FRAMES) / phoneRate + delayMs(index) / 1000,
  }))
    .filter(({ index }) => !isLost(index))
    .sort((a, b) => a.time - b.time);

  const quanta = Math.floor((seconds * STAGE_RATE) / QUANTUM_FRAMES);
  const halfway = Math.floor(quanta / 2);
  let arrived = 0;
  let underrunsAtHalfway = 0;
  let largestStep = 0;
  let last = 0;

  for (let quantum = 0; quantum < quanta; quantum += 1) {
    const callback = Math.floor((quantum * QUANTUM_FRAMES) / callbackFrames);
    const now = (callback * callbackFrames) / STAGE_RATE;
    for (let next = arrivals[arrived]; next !== undefined && next.time <= now; next = arrivals[arrived]) {
      const packet = decodePacket(
        encodePacket({ blockIndex: next.index, current: block(next.index), previous: block(next.index - 1) }),
      );
      if (packet !== null) buffer.write(packet);
      arrived += 1;
    }
    const output = new Float32Array(QUANTUM_FRAMES);
    buffer.read(output);
    if (quantum === halfway) underrunsAtHalfway = buffer.stats().underruns;
    output.forEach((sample) => {
      if (quantum > halfway) largestStep = Math.max(largestStep, Math.abs(sample - last));
      last = sample;
    });
  }

  const { bufferedSeconds, underruns } = buffer.stats();
  return { bufferedMs: bufferedSeconds * 1000, lateUnderruns: underruns - underrunsAtHalfway, largestStep };
};

const STEADY: Network = { phoneRate: STAGE_RATE, delayMs: () => 3, isLost: () => false, callbackFrames: 128 };

describe("voice buffer over a simulated network", () => {
  it("settles to a few milliseconds on a steady network", () => {
    const { bufferedMs, lateUnderruns } = simulate(STEADY, 20);
    expect(bufferedMs).toBeLessThan(12);
    expect(lateUnderruns).toBe(0);
  });

  it.each([STAGE_RATE * 1.0003, STAGE_RATE * 0.9997])("absorbs clock drift at %d Hz", (phoneRate) => {
    const { bufferedMs, lateUnderruns } = simulate({ ...STEADY, phoneRate }, 60);
    expect(bufferedMs).toBeLessThan(12);
    expect(lateUnderruns).toBeLessThanOrEqual(1);
  });

  it("hides isolated packet loss without clicks", () => {
    const { lateUnderruns, largestStep } = simulate({ ...STEADY, isLost: (block) => block % 40 === 0 }, 20);
    expect(lateUnderruns).toBeLessThanOrEqual(1);
    expect(largestStep).toBeLessThan(0.05);
  });

  it("stays under 20 ms with 8 ms of jitter", () => {
    const { bufferedMs, lateUnderruns } = simulate(
      { ...STEADY, delayMs: (block) => 3 + 8 * seededRandom(block) },
      30,
    );
    expect(bufferedMs).toBeLessThan(20);
    expect(lateUnderruns).toBeLessThanOrEqual(3);
  });

  it("returns to low delay after a long stall", () => {
    const delayMs = (block: number): number => {
      const sentMs = (block * BLOCK_FRAMES * 1000) / STAGE_RATE;
      return sentMs > 5000 && sentMs < 5200 ? 5203 - sentMs : 3;
    };
    expect(simulate({ ...STEADY, delayMs }, 20).bufferedMs).toBeLessThan(12);
  });

  it("plays cleanly when a TV pulls 85 ms of audio at once", () => {
    const { lateUnderruns, largestStep } = simulate({ ...STEADY, callbackFrames: 4096 }, 30);
    expect(lateUnderruns).toBe(0);
    expect(largestStep).toBeLessThan(0.05);
  });

  it("keeps delay bounded through repeated stalls", () => {
    const delayMs = (block: number): number => {
      const sinceStall = ((block * BLOCK_FRAMES * 1000) / STAGE_RATE) % 3000;
      return 5 + Math.max(0, 60 - sinceStall);
    };
    expect(simulate({ ...STEADY, delayMs }, 60).bufferedMs).toBeLessThan(30);
  });
});
