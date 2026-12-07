import { describe, expect, test } from "bun:test";
import {
  buildReaderThemeInitScript,
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SITE_THEME_ID,
  deriveThemePalette,
  normalizeHexColor,
  normalizeSiteThemeConfig,
  resolveThemeMode,
  sanitizeCustomCss,
} from "../src/core/themeEngine.ts";

describe("we-blog: themeEngine", () => {
  test("resolveThemeMode が auto 時に OS ダークモード設定へ追従する", () => {
    expect(resolveThemeMode("auto", true)).toBe("dark");
    expect(resolveThemeMode("auto", false)).toBe("light");
    expect(resolveThemeMode("dark", false)).toBe("dark");
    expect(resolveThemeMode("light", true)).toBe("light");
  });

  test("normalizeHexColor が 3 桁・6 桁 HEX を正規化し不正値をフォールバックする", () => {
    expect(normalizeHexColor("#AbC")).toBe("#aabbcc");
    expect(normalizeHexColor("#123456")).toBe("#123456");
    expect(normalizeHexColor("not-a-color")).toBe(DEFAULT_PRIMARY_COLOR);
    expect(normalizeHexColor(undefined)).toBe(DEFAULT_PRIMARY_COLOR);
  });

  test("deriveThemePalette が BeerCSS の --primary 系変数をモード別に算出する", () => {
    const light = deriveThemePalette("#6750a4", "light");
    expect(light["--primary"]).toBe("#6750a4");
    expect(light["--on-primary"]).toBe("#ffffff");
    expect(light["--primary-container"]).toMatch(/^#[0-9a-f]{6}$/);
    expect(light["--on-primary-container"]).toMatch(/^#[0-9a-f]{6}$/);
    expect(light["--we-blog-primary"]).toBe("#6750a4");

    const dark = deriveThemePalette("#6750a4", "dark");
    expect(dark["--primary"]).not.toBe("#6750a4");
    expect(dark["--primary"]).toMatch(/^#[0-9a-f]{6}$/);
    expect(dark["--primary-container"]).toMatch(/^#[0-9a-f]{6}$/);
  });

  test("sanitizeCustomCss が危険なディレクティブやタグ脱出を無害化する", () => {
    const raw = [
      '@import url("https://evil.example/a.css");',
      "</style><script>alert(1)</script>",
      ".we-blog-cms { background: url(javascript:alert(1)); width: expression(1); color: red; }",
    ].join("\n");

    const safe = sanitizeCustomCss(raw);
    expect(safe).not.toContain("@import");
    expect(safe).not.toContain("</style>");
    expect(safe).not.toContain("javascript:");
    expect(safe).not.toContain("expression(");
    expect(safe).toContain("color: red;");
  });

  test("normalizeSiteThemeConfig が欠損・不正値を安全な公開サイトテーマ設定へ補完する", () => {
    const normalized = normalizeSiteThemeConfig({
      activeThemeId: "   ",
      primaryColor: "#abc",
      layout: {
        postsPerPage: 999,
        showToc: false,
      },
    });
    expect(normalized.activeThemeId).toBe(DEFAULT_SITE_THEME_ID);
    expect(normalized.primaryColor).toBe("#aabbcc");
    expect(normalized.layout.postsPerPage).toBe(100);
    expect(normalized.layout.showToc).toBe(false);
    expect(normalized.layout.showReadingTime).toBe(true);
    expect(normalized.allowReaderToggle).toBe(true);
  });

  test("buildReaderThemeInitScript が FOUC 防止用インラインスクリプトを生成する", () => {
    const script = buildReaderThemeInitScript({
      defaultMode: "dark",
      storageKey: "custom_reader_mode",
    });
    expect(script).toContain('"custom_reader_mode"');
    expect(script).toContain('"dark"');
    expect(script).toContain("document.documentElement");
  });
});
