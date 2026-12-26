/**
 * We-Blog テーマ設定の正規化・M3 カラーパレット生成・DOM 適用エンジン
 */
import {
  isValidCssTokenName,
  MAX_CUSTOM_CSS_LENGTH,
  sanitizeCssTokenValue,
  sanitizeCustomCss,
  serializeJsonForHtmlScript,
} from "./themeCssSanitizer.ts";
import type {
  WeBlogCmsThemeConfig,
  WeBlogSiteThemeConfig,
  WeBlogThemeMode,
} from "./types.ts";

export {
  isValidCssTokenName,
  MAX_CUSTOM_CSS_LENGTH,
  sanitizeCssTokenValue,
  sanitizeCustomCss,
  serializeJsonForHtmlScript,
};

/** 管理画面カスタム CSS 注入用の既定 `<style>` 要素 ID */
export const DEFAULT_CUSTOM_CSS_ELEMENT_ID = "we-blog-cms-custom-css";

/** 公開サイトカスタム CSS 注入用の既定 `<style>` 要素 ID */
export const DEFAULT_SITE_CUSTOM_CSS_ELEMENT_ID = "we-blog-site-custom-css";

/** 閲覧者向けカラーモード保存用の既定ストレージキー */
export const DEFAULT_READER_THEME_STORAGE_KEY = "we_blog_reader_theme_mode";

/** 内蔵デフォルト閲覧テーマ ID */
export const DEFAULT_SITE_THEME_ID = "beercss-default";

/** 既定のアクセントカラー */
export const DEFAULT_PRIMARY_COLOR = "#6750a4";

/** 既定のセカンダリカラー */
export const DEFAULT_SECONDARY_COLOR = "#625b71";

/**
 * 公開サイトテーマ設定の既定オブジェクトを生成する
 */
export function createDefaultSiteThemeConfig(): WeBlogSiteThemeConfig {
  return {
    activeThemeId: DEFAULT_SITE_THEME_ID,
    mode: "auto",
    allowReaderToggle: true,
    primaryColor: DEFAULT_PRIMARY_COLOR,
    secondaryColor: DEFAULT_SECONDARY_COLOR,
    customCss: "",
    layout: {
      showReadingTime: true,
      showToc: true,
      showAuthorCard: true,
      showRelatedArticles: true,
      postsPerPage: 10,
    },
    enableMicroformats: true,
  };
}

function pickBooleanOr(value: unknown, fallback = true): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function normalizeSiteThemeLayout(
  rawLayout: Partial<WeBlogSiteThemeConfig["layout"]> | undefined,
  defaults: WeBlogSiteThemeConfig["layout"],
): WeBlogSiteThemeConfig["layout"] {
  const layout =
    rawLayout && typeof rawLayout === "object"
      ? rawLayout
      : ({} as Partial<WeBlogSiteThemeConfig["layout"]>);
  const postsPerPageRaw = layout.postsPerPage;
  const postsPerPage =
    typeof postsPerPageRaw === "number" && Number.isFinite(postsPerPageRaw)
      ? Math.min(100, Math.max(1, Math.floor(postsPerPageRaw)))
      : defaults.postsPerPage;

  return {
    showReadingTime: pickBooleanOr(
      layout.showReadingTime,
      defaults.showReadingTime,
    ),
    showToc: pickBooleanOr(layout.showToc, defaults.showToc),
    showAuthorCard: pickBooleanOr(
      layout.showAuthorCard,
      defaults.showAuthorCard,
    ),
    showRelatedArticles: pickBooleanOr(
      layout.showRelatedArticles,
      defaults.showRelatedArticles,
    ),
    postsPerPage,
  };
}

function resolveEnableMicroformats(
  raw: Partial<WeBlogSiteThemeConfig> & { urara?: unknown },
  fallback = true,
): boolean {
  if (typeof raw.enableMicroformats === "boolean") {
    return raw.enableMicroformats;
  }
  const legacy =
    raw.urara && typeof raw.urara === "object"
      ? (raw.urara as { enableMicroformats?: unknown })
      : undefined;
  if (typeof legacy?.enableMicroformats === "boolean") {
    return legacy.enableMicroformats;
  }
  return fallback;
}

/**
 * 任意の入力から公開サイトテーマ設定を安全な構造へ正規化する
 */
export function normalizeSiteThemeConfig(
  raw?: Partial<WeBlogSiteThemeConfig> | null,
): WeBlogSiteThemeConfig {
  const defaults = createDefaultSiteThemeConfig();
  if (!raw || typeof raw !== "object") {
    return defaults;
  }

  const activeThemeId =
    typeof raw.activeThemeId === "string" && raw.activeThemeId.trim()
      ? raw.activeThemeId.trim()
      : defaults.activeThemeId;

  const mode: WeBlogThemeMode =
    raw.mode === "light" || raw.mode === "dark" || raw.mode === "auto"
      ? raw.mode
      : defaults.mode;

  const primaryColor =
    typeof raw.primaryColor === "string" && raw.primaryColor.trim()
      ? normalizeHexColor(raw.primaryColor, DEFAULT_PRIMARY_COLOR)
      : defaults.primaryColor;

  const secondaryColor =
    typeof raw.secondaryColor === "string" && raw.secondaryColor.trim()
      ? normalizeHexColor(raw.secondaryColor, DEFAULT_SECONDARY_COLOR)
      : defaults.secondaryColor;

  return {
    activeThemeId,
    mode,
    allowReaderToggle: pickBooleanOr(
      raw.allowReaderToggle,
      defaults.allowReaderToggle,
    ),
    primaryColor,
    secondaryColor,
    customCss:
      typeof raw.customCss === "string" ? raw.customCss : defaults.customCss,
    layout: normalizeSiteThemeLayout(raw.layout, defaults.layout),
    enableMicroformats: resolveEnableMicroformats(
      raw,
      defaults.enableMicroformats,
    ),
  };
}

/**
 * テーマモード設定と OS のダークモード設定から実際の適用モードを決定する
 */
export function resolveThemeMode(
  mode: WeBlogThemeMode,
  prefersDark: boolean,
): "light" | "dark" {
  if (mode === "dark") return "dark";
  if (mode === "light") return "light";
  return prefersDark ? "dark" : "light";
}

/**
 * 16 進数カラー文字列を `#rrggbb` 形式へ正規化する（不正値はフォールバックを返す）
 */
export function normalizeHexColor(
  color: string | undefined,
  fallback = DEFAULT_PRIMARY_COLOR,
): string {
  const trimmed = color?.trim() ?? "";
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1] ?? "0";
    const g = trimmed[2] ?? "0";
    const b = trimmed[3] ?? "0";
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback.toLowerCase();
}

/** `#rrggbb` を RGB 数値へ分解する */
function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHexColor(hex).slice(1);
  return {
    r: Number.parseInt(clean.slice(0, 2), 16),
    g: Number.parseInt(clean.slice(2, 4), 16),
    b: Number.parseInt(clean.slice(4, 6), 16),
  };
}

/** RGB 数値を `#rrggbb` へ変換する */
function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.min(255, Math.max(0, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("")}`;
}

/** 2 色を指定比率で線形補間する */
function mixHex(baseHex: string, targetHex: string, ratio: number): string {
  const a = hexToRgb(baseHex);
  const b = hexToRgb(targetHex);
  return rgbToHex(
    a.r + (b.r - a.r) * ratio,
    a.g + (b.g - a.g) * ratio,
    a.b + (b.b - a.b) * ratio,
  );
}

/** WCAG 相対輝度を計算する */
function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** 背景色に対して高コントラストな文字色（白または黒系）を返す */
function pickContrastColor(backgroundHex: string): string {
  return relativeLuminance(backgroundHex) > 0.42 ? "#1c1b1f" : "#ffffff";
}

/**
 * アクセントカラーと解決済みカラーモードから BeerCSS 5 互換の全 M3 テーマ変数マップを算出する
 */
export function deriveThemePalette(
  primaryColor: string | undefined,
  resolvedMode: "light" | "dark",
  secondaryColor?: string,
): Record<string, string> {
  const seed = normalizeHexColor(primaryColor, DEFAULT_PRIMARY_COLOR);
  const secondarySeed = normalizeHexColor(
    secondaryColor,
    DEFAULT_SECONDARY_COLOR,
  );

  if (resolvedMode === "dark") {
    const primary = mixHex(seed, "#ffffff", 0.35);
    const primaryContainer = mixHex(seed, "#121212", 0.45);
    const secondary = mixHex(secondarySeed, "#ffffff", 0.32);
    const secondaryContainer = mixHex(secondarySeed, "#121212", 0.42);
    const tertiary = mixHex(seed, "#efb8c8", 0.55);
    const tertiaryContainer = mixHex(seed, "#4a2532", 0.55);
    return {
      "--primary": primary,
      "--on-primary": pickContrastColor(primary),
      "--primary-container": primaryContainer,
      "--on-primary-container": pickContrastColor(primaryContainer),
      "--secondary": secondary,
      "--on-secondary": pickContrastColor(secondary),
      "--secondary-container": secondaryContainer,
      "--on-secondary-container": pickContrastColor(secondaryContainer),
      "--tertiary": tertiary,
      "--on-tertiary": pickContrastColor(tertiary),
      "--tertiary-container": tertiaryContainer,
      "--on-tertiary-container": pickContrastColor(tertiaryContainer),
      "--error": "#ffb4ab",
      "--on-error": "#690005",
      "--error-container": "#93000a",
      "--on-error-container": "#ffb4ab",
      "--background": "#1c1b1e",
      "--on-background": "#e6e1e6",
      "--surface": "#141316",
      "--on-surface": "#e6e1e6",
      "--surface-variant": "#49454e",
      "--on-surface-variant": "#cac4cf",
      "--outline": "#948f99",
      "--outline-variant": "#49454e",
      "--inverse-surface": "#e6e1e6",
      "--inverse-on-surface": "#313033",
      "--inverse-primary": seed,
      "--surface-dim": "#141316",
      "--surface-bright": "#3a383c",
      "--surface-container-lowest": "#0f0e11",
      "--surface-container-low": "#1c1b1e",
      "--surface-container": "#201f22",
      "--surface-container-high": "#2b292d",
      "--surface-container-highest": "#363438",
      "--we-blog-primary": primary,
      "--we-blog-secondary": secondary,
    };
  }

  const primary = seed;
  const primaryContainer = mixHex(seed, "#ffffff", 0.78);
  const secondary = secondarySeed;
  const secondaryContainer = mixHex(secondarySeed, "#ffffff", 0.78);
  const tertiary = mixHex(seed, "#7e5260", 0.5);
  const tertiaryContainer = mixHex(seed, "#ffd9e3", 0.7);
  return {
    "--primary": primary,
    "--on-primary": pickContrastColor(primary),
    "--primary-container": primaryContainer,
    "--on-primary-container": pickContrastColor(primaryContainer),
    "--secondary": secondary,
    "--on-secondary": pickContrastColor(secondary),
    "--secondary-container": secondaryContainer,
    "--on-secondary-container": pickContrastColor(secondaryContainer),
    "--tertiary": tertiary,
    "--on-tertiary": pickContrastColor(tertiary),
    "--tertiary-container": tertiaryContainer,
    "--on-tertiary-container": pickContrastColor(tertiaryContainer),
    "--error": "#ba1a1a",
    "--on-error": "#ffffff",
    "--error-container": "#ffdad6",
    "--on-error-container": "#410002",
    "--background": "#fffbff",
    "--on-background": "#1c1b1e",
    "--surface": "#fdf8fd",
    "--on-surface": "#1c1b1e",
    "--surface-variant": "#e7e0eb",
    "--on-surface-variant": "#49454e",
    "--outline": "#7a757f",
    "--outline-variant": "#cac4cf",
    "--inverse-surface": "#313033",
    "--inverse-on-surface": "#f4eff4",
    "--inverse-primary": mixHex(seed, "#ffffff", 0.45),
    "--surface-dim": "#ddd8dd",
    "--surface-bright": "#fdf8fd",
    "--surface-container-lowest": "#ffffff",
    "--surface-container-low": "#f7f2f7",
    "--surface-container": "#f2ecf1",
    "--surface-container-high": "#ece7eb",
    "--surface-container-highest": "#e6e1e6",
    "--we-blog-primary": primary,
    "--we-blog-secondary": secondary,
  };
}

/**
 * パレット変数マップを対象要素用 `<style>` テキストへ構築する
 */
function buildScopedPaletteCss(
  scopeAttrName: string,
  scopeValue: string,
  palette: Record<string, string>,
): string {
  const declarations = Object.entries(palette)
    .map(([key, value]) => `${key}: ${value};`)
    .join(" ");
  return `[${scopeAttrName}="${scopeValue}"] { ${declarations} }`;
}

/**
 * 指定要素へ管理画面カラーモードクラス・BeerCSS 5 全変数・安全なカスタム CSS を適用する
 * （`customCss` による CSS 変数上書きを可能にするため、パレット `<style>` の直後に `customCss` `<style>` を配置する）
 */
export function applyThemeToElement(
  element: HTMLElement,
  config: WeBlogCmsThemeConfig,
  options?: {
    prefersDark?: boolean;
    doc?: Document;
    styleElementId?: string;
    syncBody?: boolean;
  },
): "light" | "dark" {
  const prefersDark =
    options?.prefersDark ??
    (typeof globalThis.matchMedia === "function"
      ? globalThis.matchMedia("(prefers-color-scheme: dark)").matches
      : false);

  const resolvedMode = resolveThemeMode(config.mode, prefersDark);
  const styleId = options?.styleElementId ?? DEFAULT_CUSTOM_CSS_ELEMENT_ID;
  const scopeId = `${styleId}-scope`;

  element.classList.toggle("dark", resolvedMode === "dark");
  element.classList.toggle("light", resolvedMode === "light");
  element.dataset.themePreset = config.preset;
  element.dataset.themeMode = resolvedMode;
  element.setAttribute("data-we-blog-theme-scope", scopeId);

  const doc =
    options?.doc ??
    (typeof globalThis.document !== "undefined"
      ? globalThis.document
      : undefined);

  if (doc && options?.syncBody !== false) {
    if (doc.body) {
      doc.body.classList.toggle("dark", resolvedMode === "dark");
      doc.body.classList.toggle("light", resolvedMode === "light");
    }
    if (doc.documentElement) {
      doc.documentElement.classList.toggle("dark", resolvedMode === "dark");
      doc.documentElement.classList.toggle("light", resolvedMode === "light");
    }
  }

  const palette = deriveThemePalette(config.primaryColor, resolvedMode);

  if (doc) {
    // 以前のインライン変数が残っていると customCss の変数上書きを阻害するため除去し、専用 <style> へ出力する
    for (const key of Object.keys(palette)) {
      element.style.removeProperty(key);
    }
    const varsStyleId = `${styleId}-vars`;
    const varsCss = buildScopedPaletteCss(
      "data-we-blog-theme-scope",
      scopeId,
      palette,
    );
    upsertStyleElement(doc, varsStyleId, varsCss);
    // customCss 用 <style> を必ず varsStyle の後ろへ配置して上書き優先度を保証する
    injectSanitizedCustomCss(doc, styleId, config.customCss);
  } else {
    for (const [key, value] of Object.entries(palette)) {
      element.style.setProperty(key, value);
    }
  }

  return resolvedMode;
}

/**
 * `<head>` 内に指定 ID の `<style>` 要素を作成または末尾へ再配置・更新する
 */
function upsertStyleElement(
  doc: Document,
  styleId: string,
  cssText: string,
): void {
  const existing = doc.getElementById(styleId);
  if (cssText) {
    const styleEl =
      existing ??
      (() => {
        const el = doc.createElement("style");
        el.id = styleId;
        return el;
      })();
    styleEl.textContent = cssText;
    doc.head.appendChild(styleEl);
  } else if (existing) {
    existing.remove();
  }
}

/**
 * サニタイズ済みカスタム CSS を `<head>` 内 `<style>` 要素へ注入・更新する
 */
function injectSanitizedCustomCss(
  docOverride: Document | undefined,
  styleId: string,
  rawCss: string | undefined,
): void {
  const doc =
    docOverride ??
    (typeof globalThis.document !== "undefined"
      ? globalThis.document
      : undefined);
  if (!doc) return;

  const sanitized = sanitizeCustomCss(rawCss);
  upsertStyleElement(doc, styleId, sanitized);
}

function resolvePrefersDarkOption(prefersDark?: boolean): boolean {
  if (prefersDark !== undefined) {
    return prefersDark;
  }
  return typeof globalThis.matchMedia === "function"
    ? globalThis.matchMedia("(prefers-color-scheme: dark)").matches
    : false;
}

function resolveDocumentOption(docOverride?: Document): Document | undefined {
  if (docOverride !== undefined) {
    return docOverride;
  }
  return typeof globalThis.document !== "undefined"
    ? globalThis.document
    : undefined;
}

function syncDocumentRootColorClasses(
  doc: Document | undefined,
  syncBody: boolean | undefined,
  resolvedMode: "light" | "dark",
  effectiveModeAttr?: WeBlogThemeMode,
): void {
  if (!doc || syncBody === false) return;
  for (const target of [doc.body, doc.documentElement]) {
    if (!target) continue;
    target.classList.toggle("dark", resolvedMode === "dark");
    target.classList.toggle("light", resolvedMode === "light");
    if (effectiveModeAttr !== undefined) {
      target.dataset.weBlogThemeMode = effectiveModeAttr;
    }
  }
}

/**
 * 公開サイト要素へカラーモード・解決済み BeerCSS 5 全変数・安全な公開サイト用カスタム CSS を適用する
 */
export function applySiteThemeToElement(
  element: HTMLElement,
  config: Partial<WeBlogSiteThemeConfig>,
  options?: {
    prefersDark?: boolean;
    modeOverride?: WeBlogThemeMode;
    tokens?:
      | Record<string, string | undefined>
      | Partial<Record<`--${string}`, string | undefined>>;
    doc?: Document;
    styleElementId?: string;
    syncBody?: boolean;
  },
): "light" | "dark" {
  const normalized = normalizeSiteThemeConfig(config);
  const prefersDark = resolvePrefersDarkOption(options?.prefersDark);
  const effectiveMode = options?.modeOverride ?? normalized.mode;
  const resolvedMode = resolveThemeMode(effectiveMode, prefersDark);
  const styleId = options?.styleElementId ?? DEFAULT_SITE_CUSTOM_CSS_ELEMENT_ID;

  element.classList.toggle("dark", resolvedMode === "dark");
  element.classList.toggle("light", resolvedMode === "light");
  element.dataset.weBlogTheme = normalized.activeThemeId;
  element.dataset.weBlogThemeMode = effectiveMode;

  const doc = resolveDocumentOption(options?.doc);
  syncDocumentRootColorClasses(
    doc,
    options?.syncBody,
    resolvedMode,
    effectiveMode,
  );

  const palette = deriveThemePalette(
    normalized.primaryColor,
    resolvedMode,
    normalized.secondaryColor,
  );
  for (const [key, value] of Object.entries(palette)) {
    element.style.setProperty(key, value);
  }

  if (options?.tokens) {
    for (const [key, value] of Object.entries(options.tokens)) {
      if (!isValidCssTokenName(key)) continue;
      const safeVal = sanitizeCssTokenValue(value);
      if (safeVal) {
        element.style.setProperty(key, safeVal);
      }
    }
  }

  injectSanitizedCustomCss(doc, styleId, normalized.customCss);

  return resolvedMode;
}

/**
 * Astro 等の `<head>` に直接埋め込める FOUC 防止用テーマ初期化インラインスクリプトを生成する
 * （`</script>` 脱出防止のため `<` / `>` / `&` / `\u2028` / `\u2029` を安全にエスケープし、`<html>` と `<body>` の両方へ BeerCSS クラスを同期する）
 */
export function buildReaderThemeInitScript(options?: {
  defaultMode?: WeBlogThemeMode;
  storageKey?: string;
}): string {
  const defaultMode: WeBlogThemeMode =
    options?.defaultMode === "light" || options?.defaultMode === "dark"
      ? options.defaultMode
      : "auto";
  const storageKey = serializeJsonForHtmlScript(
    options?.storageKey?.trim() || DEFAULT_READER_THEME_STORAGE_KEY,
  );
  const fallbackMode = serializeJsonForHtmlScript(defaultMode);

  return `(function(){try{var k=${storageKey};var m=localStorage.getItem(k)||${fallbackMode};if(m!=="light"&&m!=="dark"&&m!=="auto"){m=${fallbackMode};}var d=m==="dark"||(m==="auto"&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);var a=function(el){if(!el)return;el.classList.toggle("dark",d);el.classList.toggle("light",!d);el.dataset.weBlogThemeMode=m;};a(document.documentElement);if(document.body){a(document.body);}else{document.addEventListener("DOMContentLoaded",function(){a(document.body);},{once:true});}}catch(_){}})();`;
}

/**
 * OS の `prefers-color-scheme` 変化を購読し、解除関数を返す
 */
export function subscribeSystemColorScheme(
  onChange: (prefersDark: boolean) => void,
): () => void {
  if (typeof globalThis.matchMedia !== "function") {
    return () => {};
  }
  const mediaQuery = globalThis.matchMedia("(prefers-color-scheme: dark)");
  onChange(mediaQuery.matches);

  const handler = (event: MediaQueryListEvent) => {
    onChange(event.matches);
  };
  mediaQuery.addEventListener("change", handler);
  return () => {
    mediaQuery.removeEventListener("change", handler);
  };
}
