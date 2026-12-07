import { describe, expect, test } from "bun:test";
import {
  applyThemeToElement,
  buildReaderThemeInitScript,
  DEFAULT_CUSTOM_CSS_ELEMENT_ID,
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

  test("deriveThemePalette と applyThemeToElement が BeerCSS 5 全変数・body 同期・カスタム CSS 優先適用を行う", () => {
    const light = deriveThemePalette("#006494", "light");
    const dark = deriveThemePalette("#006494", "dark");

    expect(light["--surface"]).toBe("#fdf8fd");
    expect(light["--on-surface"]).toBe("#1c1b1e");
    expect(dark["--surface"]).toBe("#141316");
    expect(dark["--on-surface"]).toBe("#e6e1e6");
    expect(dark["--surface-container"]).toBe("#201f22");
    expect(dark["--error"]).toBe("#ffb4ab");

    function createClassList() {
      const set = new Set<string>();
      return {
        toggle: (cls: string, force?: boolean) => {
          if (force === undefined) {
            if (set.has(cls)) {
              set.delete(cls);
              return false;
            }
            set.add(cls);
            return true;
          }
          if (force) set.add(cls);
          else set.delete(cls);
          return force;
        },
        contains: (cls: string) => set.has(cls),
      };
    }

    function createFakeStyle() {
      const props = new Map<string, string>();
      return {
        setProperty: (k: string, v: string) => props.set(k, v),
        removeProperty: (k: string) => props.delete(k),
        getPropertyValue: (k: string) => props.get(k) ?? "",
      };
    }

    interface FakeStyleNode {
      id: string;
      textContent: string;
      remove: () => void;
    }

    const headChildren: FakeStyleNode[] = [];
    const fakeDoc = {
      body: {
        classList: createClassList(),
      },
      head: {
        appendChild: (node: FakeStyleNode) => {
          const idx = headChildren.indexOf(node);
          if (idx !== -1) headChildren.splice(idx, 1);
          headChildren.push(node);
          return node;
        },
      },
      getElementById: (id: string) =>
        headChildren.find((n) => n.id === id) ?? null,
      createElement: () => {
        const node: FakeStyleNode = {
          id: "",
          textContent: "",
          remove: () => {
            const idx = headChildren.indexOf(node);
            if (idx !== -1) headChildren.splice(idx, 1);
          },
        };
        return node;
      },
    } as unknown as Document;

    const fakeRoot = {
      classList: createClassList(),
      dataset: {} as Record<string, string>,
      style: createFakeStyle(),
      setAttribute: () => {},
    } as unknown as HTMLElement;

    const mode = applyThemeToElement(
      fakeRoot,
      {
        mode: "auto",
        preset: "custom",
        primaryColor: "#1177aa",
        customCss:
          '@import url("https://evil.test"); .we-blog-cms { --primary: #ff0055; }',
      },
      { prefersDark: true, doc: fakeDoc },
    );

    expect(mode).toBe("dark");
    expect(fakeRoot.classList.contains("dark")).toBe(true);
    expect(fakeDoc.body.classList.contains("dark")).toBe(true);
    expect(fakeRoot.dataset.themePreset).toBe("custom");
    // パレット用 <style> が customCss 用 <style> より前に配置されていること
    expect(headChildren.map((n) => n.id)).toEqual([
      `${DEFAULT_CUSTOM_CSS_ELEMENT_ID}-vars`,
      DEFAULT_CUSTOM_CSS_ELEMENT_ID,
    ]);
    expect(headChildren[0]?.textContent).toContain("--surface: #141316");
    expect(headChildren[1]?.textContent).not.toContain("@import");
    expect(headChildren[1]?.textContent).toContain("--primary: #ff0055");
  });
});
