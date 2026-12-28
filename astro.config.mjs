import svelte from "@astrojs/svelte";
import { defineConfig } from "astro/config";

const UNUSED_FONT_FACE_RE =
  /@font-face\s*\{[^}]*font-family:\s*["']Material Symbols (?:Rounded|Sharp)["'][^}]*\}/g;
const OUTLINED_CDN_FALLBACK_RE =
  /,\s*url\(["']?https:\/\/cdn\.jsdelivr\.net\/[^)"']+material-symbols-outlined\.woff2["']?\)\s*format\(["']woff2["']\)/g;

/** BeerCSS の未使用アイコンフォントと外部 CDN フォールバック URL を除去するプラグイン */
function beerCssFontSanitizerPlugin() {
  return {
    name: "ankred:beercss-font-sanitizer",
    enforce: "pre",
    transform(code, id) {
      const cleanId = (id.split("?")[0] ?? "").replaceAll("\\", "/");
      if (
        !cleanId.includes("/node_modules/beercss/") ||
        !cleanId.endsWith(".css")
      ) {
        return null;
      }
      const next = code
        .replace(UNUSED_FONT_FACE_RE, "")
        .replace(OUTLINED_CDN_FALLBACK_RE, "");
      return next === code ? null : { code: next, map: null };
    },
  };
}

export default defineConfig({
  output: "static",
  outDir: "./dist-astro",
  integrations: [svelte()],
  vite: {
    plugins: [beerCssFontSanitizerPlugin()],
    css: {
      transformer: "lightningcss",
    },
  },
});
