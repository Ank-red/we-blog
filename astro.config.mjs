import svelte from "@astrojs/svelte";
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "static",
  outDir: "./dist-astro",
  integrations: [svelte()],
  vite: {
    css: {
      transformer: "lightningcss",
    },
  },
});
