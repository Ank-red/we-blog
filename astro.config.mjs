import { defineConfig } from "astro/config";

import svelte from "@astrojs/svelte";

export default defineConfig({
  output: "static",
  outDir: "./dist-astro",
  integrations: [svelte()],
});
