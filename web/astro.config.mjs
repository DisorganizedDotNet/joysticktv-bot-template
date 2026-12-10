import { defineConfig } from "astro/config";

// Static pages only; the bot's own server serves web/dist and the API.
export default defineConfig({
  output: "static",
  outDir: "./dist",
  build: { format: "directory" },
  vite: {
    server: {
      // `bun dev`: Astro on :4321 proxies API calls to the bot on :3000.
      proxy: Object.fromEntries(["/api", "/install", "/callback", "/health"].map((p) => [p, "http://localhost:3000"])),
    },
  },
});
