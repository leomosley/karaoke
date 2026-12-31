import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type Plugin } from "vite";

const pathTo = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

const searchFunction = (): Plugin => ({
  name: "search-function",
  configureServer: (server) => {
    server.middlewares.use("/api/search", async (request, response) => {
      const { GET } = await server.ssrLoadModule("/api/search.ts");
      const result: Response = await GET(new Request(new URL(request.originalUrl ?? "", "http://localhost")));
      response.writeHead(result.status, Object.fromEntries(result.headers));
      response.end(await result.text());
    });
    server.middlewares.use((request, _, next) => {
      request.url = request.url?.replace(/^\/join(?=\?|$)/, "/join.html");
      next();
    });
  },
});

export default defineConfig({
  plugins: [tailwindcss(), searchFunction()],
  resolve: { alias: { "@": pathTo(".") } },
  build: {
    target: ["chrome87", "safari15"],
    modulePreload: { polyfill: false },
    rollupOptions: { input: { stage: pathTo("index.html"), join: pathTo("join.html") } },
  },
});
