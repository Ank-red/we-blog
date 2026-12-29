import { describe, expect, test } from "bun:test";
import {
  applySiteThemeToElement,
  applyThemeToElement,
  buildReaderThemeInitScript,
  DEFAULT_CUSTOM_CSS_ELEMENT_ID,
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SITE_THEME_ID,
  deriveThemePalette,
  isValidCssTokenName,
  MAX_CUSTOM_CSS_LENGTH,
  normalizeHexColor,
  normalizeSiteThemeConfig,
  resolveThemeMode,
  sanitizeCssTokenValue,
  sanitizeCustomCss,
  serializeJsonForHtmlScript,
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

  test("sanitizeCustomCss がコメント分断・16進エスケープ・@charset/@namespace・ネスト expression・残存 < を除去する", () => {
    const raw = [
      '@im/**/port "https://evil.example/comment.css";',
      '@im\\70 ort "https://evil.example/hex.css";',
      '@im\\port "https://evil.example/backslash.css";',
      '@charset "UTF-8";',
      '@namespace svg url("http://www.w3.org/2000/svg");',
      ".a { background: ja/**/vascript:alert(1); }",
      ".b { background: \\6a avascript:alert(2); }",
      ".c { background: \\76 bscript:msgbox(1); }",
      ".d { width: expre/**/ssion(alert(String.fromCharCode(88))); }",
      ".e { -moz-binding: url('https://evil.example/xbl') }",
      ".f { behavior: url('https://evil.example/htc') }",
      "<!-- </st/**/yle><iframe src='x'><div ",
      ".safe { color: #123456; }",
    ].join("\n");

    const safe = sanitizeCustomCss(raw);
    expect(safe).not.toContain("@import");
    expect(safe).not.toContain("@charset");
    expect(safe).not.toContain("@namespace");
    expect(safe).not.toContain("javascript:");
    expect(safe).not.toContain("vbscript:");
    expect(safe).not.toContain("expression(");
    expect(safe).not.toContain("-moz-binding");
    expect(safe).not.toContain("behavior");
    expect(safe).not.toContain("<");
    expect(safe).not.toContain("<!--");
    expect(safe).toContain("color: #123456;");

    // 危険構文を含まない通常の CSS エスケープはそのまま維持される
    const normalCss =
      '.icon::before { content: "\\e88a"; } .w-1\\/2 { width: 50%; }';
    expect(sanitizeCustomCss(normalCss)).toBe(normalCss);
  });

  test("sanitizeCustomCss が生の危険構文と難読化構文の併記バイパスも無害化する", () => {
    const raw = [
      '@import url("https://evil.example/1.css");',
      ".x { background: \\6a avascript:alert(1); }",
      ".y { background: \\75 rl(https://evil.example/leak.png); }",
    ].join("\n");

    const safe = sanitizeCustomCss(raw);
    expect(safe).not.toContain("@import");
    expect(safe).not.toContain("javascript:");
    expect(safe).not.toContain("evil.example");
  });

  test("sanitizeCustomCss が外部・SVG data URI の url(...) を遮断し #id と安全なラスタ base64 data URI のみ許容する", () => {
    const safePng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";
    const safeWebp = "data:image/webp;base64,UklGRh4AAABXRUJQVlA4";
    const raw = [
      '.ext-https { background: url("https://evil.example/track.png"); }',
      ".ext-proto { background: url(//evil.example/track.png); }",
      ".ext-rel { background: url('/local/image.png'); }",
      '.svg-b64 { background: url("data:image/svg+xml;base64,PHN2Zz4="); }',
      '.svg-utf8 { background: url("data:image/svg+xml;utf8,<svg></svg>"); }',
      '.html-uri { background: url("data:text/html;base64,PHNjcmlwdD4="); }',
      ".escaped-url { background: url(\\68 ttps://evil.example/esc.png); }",
      ".safe-frag { clip-path: url(#hero-clip); mask: url('#mask-1'); }",
      `.safe-png { background-image: url("${safePng}"); }`,
      `.safe-webp { background-image: url(${safeWebp}); }`,
      ".unclosed { background: url(https://evil.example/unclosed",
    ].join("\n");

    const safe = sanitizeCustomCss(raw);
    expect(safe).not.toContain("evil.example");
    expect(safe).not.toContain("/local/image.png");
    expect(safe).not.toContain("image/svg+xml");
    expect(safe).not.toContain("text/html");
    expect(safe).toContain("url(#hero-clip)");
    expect(safe).toContain("url('#mask-1')");
    expect(safe).toContain(`url("${safePng}")`);
    expect(safe).toContain(`url(${safeWebp})`);
    expect(safe).toContain(".ext-https { background: none; }");
  });

  test("sanitizeCustomCss が NUL 文字を除去し最大長（65,536 文字）へ制限する", () => {
    const withNul =
      "@im\0port url('https://evil.example/a.css'); .ok { color: blue; }";
    const nulSanitized = sanitizeCustomCss(withNul);
    expect(nulSanitized).not.toContain("\0");
    expect(nulSanitized).not.toContain("@import");
    expect(nulSanitized).toContain("color: blue;");

    const overLimit = "a".repeat(MAX_CUSTOM_CSS_LENGTH + 500);
    const truncated = sanitizeCustomCss(overLimit);
    expect(truncated.length).toBe(MAX_CUSTOM_CSS_LENGTH);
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
    expect(fakeRoot.dataset["themePreset"]).toBe("custom");
    // パレット用 <style> が customCss 用 <style> より前に配置されていること
    expect(headChildren.map((n) => n.id)).toEqual([
      `${DEFAULT_CUSTOM_CSS_ELEMENT_ID}-vars`,
      DEFAULT_CUSTOM_CSS_ELEMENT_ID,
    ]);
    expect(headChildren[0]?.textContent).toContain("--surface: #141316");
    expect(headChildren[1]?.textContent).not.toContain("@import");
    expect(headChildren[1]?.textContent).toContain("--primary: #ff0055");
  });

  test("[WB-01] sanitizeCustomCss が 4 種バイパス（複数行 @import・ダミー相殺・CRLF/改行継続/非16進エスケープ・image-set・未閉じコメント）を完全封鎖する", () => {
    const bypassPayloads = [
      '@import\n  "https://evil.example/multiline.css"\n  screen;',
      "@import 'https://evil.example/semi;in-string.css';",
      ".dummy { width: \\61 expression(); background: \\75 rl(https://evil.example/cancel-count.png); }",
      '@im\\000070\r\nort "https://evil.example/crlf-hex.css";',
      '@im\\\nport "https://evil.example/line-cont.css";',
      '.nonhex { background: \\u\\r\\l("https://evil.example/nonhex.png"); }',
      '.imgset { background-image: image-set("https://evil.example/beacon.png" 1x); }',
      '.wkimgset { background-image: -webkit-image-set("https://evil.example/wk.png" 1x); }',
      '.esc-imgset { background-image: \\69 mage-set("https://evil.example/esc.png" 1x); }',
      ".multi-bind { -moz-binding:\n url('https://evil.example/xbl'); behavior:\n url('https://evil.example/htc'); }",
      ".data-non-img { content: data:text/html,<script>alert(1)</script>; }",
      ".keep { scroll-behavior: smooth; color: #336699; }",
      "/* unclosed comment @import 'https://evil.example/unclosed.css';",
    ].join("\n");

    const safe = sanitizeCustomCss(bypassPayloads);
    expect(safe).not.toContain("evil.example");
    expect(safe).not.toContain("@import");
    expect(safe).not.toContain("image-set");
    expect(safe).not.toContain("-moz-binding");
    expect(safe).not.toContain("behavior: url");
    expect(safe).not.toContain("data:text/html");
    expect(safe).not.toContain("<script");
    expect(safe).toContain("scroll-behavior: smooth;");
    expect(safe).toContain("color: #336699;");
  });

  test("[WB-02] buildReaderThemeInitScript と serializeJsonForHtmlScript が </script> 脱出文字を完全エスケープする", () => {
    const hostileKey = '</script><script>alert("xss")</script>&\u2028\u2029';
    const script = buildReaderThemeInitScript({
      defaultMode: "auto",
      storageKey: hostileKey,
    });
    expect(script).not.toContain("</script>");
    expect(script).not.toContain("<");
    expect(script).not.toContain(">");
    expect(script).not.toContain("\u2028");
    expect(script).not.toContain("\u2029");
    expect(script).toContain("\\u003c/script\\u003e");
    expect(script).toContain("document.body");

    const serialized = serializeJsonForHtmlScript({ a: hostileKey });
    expect(serialized).not.toContain("<");
    expect(serialized).not.toContain(">");
    expect(serialized).not.toContain("&");
    expect(serialized).not.toContain("\u2028");
    expect(serialized).not.toContain("\u2029");
    expect(JSON.parse(serialized)).toEqual({ a: hostileKey });
  });

  test("[WB-04][WB-13] CSS トークン検証と applySiteThemeToElement の body/html 同期が機能する", () => {
    expect(isValidCssTokenName("--we-blog-primary")).toBe(true);
    expect(isValidCssTokenName("--bad;color:red")).toBe(false);
    expect(isValidCssTokenName("color")).toBe(false);

    expect(sanitizeCssTokenValue("#123456")).toBe("#123456");
    expect(
      sanitizeCssTokenValue(
        "var(--outline-variant, rgba(128, 128, 128, 0.35))",
      ),
    ).toBe("var(--outline-variant, rgba(128, 128, 128, 0.35))");
    expect(sanitizeCssTokenValue('"Noto Sans JP", system-ui, sans-serif')).toBe(
      '"Noto Sans JP", system-ui, sans-serif',
    );
    expect(
      sanitizeCssTokenValue("red; background: url(https://evil.example/a)"),
    ).toBeNull();
    expect(sanitizeCssTokenValue("red } body { display: none")).toBeNull();
    expect(
      sanitizeCssTokenValue('image-set("https://evil.example")'),
    ).toBeNull();
    expect(sanitizeCssTokenValue("expression(alert(1))")).toBeNull();
    expect(sanitizeCssTokenValue("#112233 !important")).toBeNull();
    expect(sanitizeCssTokenValue('"unclosed')).toBeNull();

    const createClassSet = () => {
      const set = new Set<string>();
      return {
        toggle: (cls: string, force?: boolean) => {
          if (force) set.add(cls);
          else set.delete(cls);
          return Boolean(force);
        },
        contains: (cls: string) => set.has(cls),
      };
    };

    const appliedProps = new Map<string, string>();
    const fakeEl = {
      classList: createClassSet(),
      dataset: {} as Record<string, string>,
      style: {
        setProperty: (k: string, v: string) => appliedProps.set(k, v),
      },
    } as unknown as HTMLElement;

    const fakeDoc = {
      body: {
        classList: createClassSet(),
        dataset: {} as Record<string, string>,
      },
      documentElement: {
        classList: createClassSet(),
        dataset: {} as Record<string, string>,
      },
      head: { appendChild: () => {} },
      getElementById: () => null,
      createElement: () => ({ id: "", textContent: "", remove: () => {} }),
    } as unknown as Document;

    const resolved = applySiteThemeToElement(
      fakeEl,
      { mode: "dark", primaryColor: "#224466" },
      {
        doc: fakeDoc,
        tokens: {
          "--we-blog-radius-card": "1rem",
          "--we-blog-accent": "red; background: url(https://evil.example/x)",
        },
      },
    );

    expect(resolved).toBe("dark");
    expect(fakeEl.classList.contains("dark")).toBe(true);
    expect(fakeDoc.body.classList.contains("dark")).toBe(true);
    expect(fakeDoc.documentElement.classList.contains("dark")).toBe(true);
    expect(appliedProps.get("--we-blog-radius-card")).toBe("1rem");
    expect(appliedProps.has("--we-blog-accent")).toBe(false);
  });
});
