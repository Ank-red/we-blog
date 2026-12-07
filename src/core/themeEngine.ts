import type {
  WeBlogCmsThemeConfig,
  WeBlogSiteThemeConfig,
  WeBlogThemeMode,
} from "./types.ts";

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
    urara: {
      enableMicroformats: true,
    },
  };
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

  const allowReaderToggle =
    typeof raw.allowReaderToggle === "boolean"
      ? raw.allowReaderToggle
      : defaults.allowReaderToggle;

  const primaryColor =
    typeof raw.primaryColor === "string" && raw.primaryColor.trim()
      ? normalizeHexColor(raw.primaryColor, DEFAULT_PRIMARY_COLOR)
      : defaults.primaryColor;

  const secondaryColor =
    typeof raw.secondaryColor === "string" && raw.secondaryColor.trim()
      ? normalizeHexColor(raw.secondaryColor, DEFAULT_SECONDARY_COLOR)
      : defaults.secondaryColor;

  const customCss =
    typeof raw.customCss === "string" ? raw.customCss : defaults.customCss;

  const rawLayout =
    raw.layout && typeof raw.layout === "object" ? raw.layout : {};
  const postsPerPageRaw = rawLayout.postsPerPage;
  const postsPerPage =
    typeof postsPerPageRaw === "number" && Number.isFinite(postsPerPageRaw)
      ? Math.min(100, Math.max(1, Math.floor(postsPerPageRaw)))
      : defaults.layout.postsPerPage;

  const layout = {
    showReadingTime:
      typeof rawLayout.showReadingTime === "boolean"
        ? rawLayout.showReadingTime
        : defaults.layout.showReadingTime,
    showToc:
      typeof rawLayout.showToc === "boolean"
        ? rawLayout.showToc
        : defaults.layout.showToc,
    showAuthorCard:
      typeof rawLayout.showAuthorCard === "boolean"
        ? rawLayout.showAuthorCard
        : defaults.layout.showAuthorCard,
    showRelatedArticles:
      typeof rawLayout.showRelatedArticles === "boolean"
        ? rawLayout.showRelatedArticles
        : defaults.layout.showRelatedArticles,
    postsPerPage,
  };

  const rawUrara =
    raw.urara && typeof raw.urara === "object" ? raw.urara : undefined;
  const urara = rawUrara
    ? {
        ...rawUrara,
        themeName:
          typeof rawUrara.themeName === "string" && rawUrara.themeName.trim()
            ? rawUrara.themeName.trim()
            : undefined,
        enableMicroformats:
          typeof rawUrara.enableMicroformats === "boolean"
            ? rawUrara.enableMicroformats
            : true,
        enableWebmention:
          typeof rawUrara.enableWebmention === "boolean"
            ? rawUrara.enableWebmention
            : undefined,
      }
    : defaults.urara;

  return {
    activeThemeId,
    mode,
    allowReaderToggle,
    primaryColor,
    secondaryColor,
    customCss,
    layout,
    urara,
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
 * アクセントカラーと解決済みカラーモードから BeerCSS 互換の `--primary` 系変数マップを算出する
 */
export function deriveThemePalette(
  primaryColor: string | undefined,
  resolvedMode: "light" | "dark",
): Record<string, string> {
  const seed = normalizeHexColor(primaryColor);

  if (resolvedMode === "dark") {
    const primary = mixHex(seed, "#ffffff", 0.35);
    const primaryContainer = mixHex(seed, "#121212", 0.45);
    return {
      "--primary": primary,
      "--on-primary": pickContrastColor(primary),
      "--primary-container": primaryContainer,
      "--on-primary-container": pickContrastColor(primaryContainer),
      "--we-blog-primary": primary,
    };
  }

  const primary = seed;
  const primaryContainer = mixHex(seed, "#ffffff", 0.78);
  return {
    "--primary": primary,
    "--on-primary": pickContrastColor(primary),
    "--primary-container": primaryContainer,
    "--on-primary-container": pickContrastColor(primaryContainer),
    "--we-blog-primary": primary,
  };
}

/**
 * 管理画面カスタム CSS から危険な構文（外部読み込み・style タグ脱出・スクリプト実行）を除去する
 */
export function sanitizeCustomCss(rawCss: string | undefined): string {
  if (!rawCss) return "";
  return rawCss
    .replace(/<\/?style[^>]*>/gi, "")
    .replace(/@import\b[^;\n]*(?:;|$)/gi, "")
    .replace(/expression\s*\(/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/behavior\s*:/gi, "")
    .replace(/-moz-binding\s*:/gi, "")
    .trim();
}

/**
 * 指定要素へ管理画面カラーモードクラス・BeerCSS `--primary` 系変数・安全なカスタム CSS を適用する
 */
export function applyThemeToElement(
  element: HTMLElement,
  config: WeBlogCmsThemeConfig,
  options?: {
    prefersDark?: boolean;
    doc?: Document;
    styleElementId?: string;
  },
): "light" | "dark" {
  const prefersDark =
    options?.prefersDark ??
    (typeof globalThis.matchMedia === "function"
      ? globalThis.matchMedia("(prefers-color-scheme: dark)").matches
      : false);

  const resolvedMode = resolveThemeMode(config.mode, prefersDark);
  element.classList.toggle("dark", resolvedMode === "dark");
  element.classList.toggle("light", resolvedMode === "light");
  element.dataset.themePreset = config.preset;

  const palette = deriveThemePalette(config.primaryColor, resolvedMode);
  for (const [key, value] of Object.entries(palette)) {
    element.style.setProperty(key, value);
  }

  injectSanitizedCustomCss(
    options?.doc,
    options?.styleElementId ?? DEFAULT_CUSTOM_CSS_ELEMENT_ID,
    config.customCss,
  );

  return resolvedMode;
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
  const existing = doc.getElementById(styleId);

  if (sanitized) {
    const styleEl =
      existing ??
      (() => {
        const el = doc.createElement("style");
        el.id = styleId;
        doc.head.appendChild(el);
        return el;
      })();
    styleEl.textContent = sanitized;
  } else if (existing) {
    existing.remove();
  }
}

/**
 * 公開サイト要素へカラーモード・解決済み CSS 変数・安全な公開サイト用カスタム CSS を適用する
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
  },
): "light" | "dark" {
  const normalized = normalizeSiteThemeConfig(config);
  const prefersDark =
    options?.prefersDark ??
    (typeof globalThis.matchMedia === "function"
      ? globalThis.matchMedia("(prefers-color-scheme: dark)").matches
      : false);

  const effectiveMode = options?.modeOverride ?? normalized.mode;
  const resolvedMode = resolveThemeMode(effectiveMode, prefersDark);
  element.classList.toggle("dark", resolvedMode === "dark");
  element.classList.toggle("light", resolvedMode === "light");
  element.dataset.weBlogTheme = normalized.activeThemeId;
  element.dataset.weBlogThemeMode = effectiveMode;

  const palette = deriveThemePalette(normalized.primaryColor, resolvedMode);
  for (const [key, value] of Object.entries(palette)) {
    element.style.setProperty(key, value);
  }
  if (normalized.secondaryColor) {
    element.style.setProperty(
      "--we-blog-secondary",
      normalizeHexColor(normalized.secondaryColor, DEFAULT_SECONDARY_COLOR),
    );
  }

  if (options?.tokens) {
    for (const [key, value] of Object.entries(options.tokens)) {
      if (typeof value === "string" && value.trim()) {
        element.style.setProperty(key, value.trim());
      }
    }
  }

  injectSanitizedCustomCss(
    options?.doc,
    options?.styleElementId ?? DEFAULT_SITE_CUSTOM_CSS_ELEMENT_ID,
    normalized.customCss,
  );

  return resolvedMode;
}

/**
 * Astro 等の `<head>` に直接埋め込める FOUC 防止用テーマ初期化インラインスクリプトを生成する
 */
export function buildReaderThemeInitScript(options?: {
  defaultMode?: WeBlogThemeMode;
  storageKey?: string;
}): string {
  const defaultMode: WeBlogThemeMode =
    options?.defaultMode === "light" || options?.defaultMode === "dark"
      ? options.defaultMode
      : "auto";
  const storageKey = JSON.stringify(
    options?.storageKey?.trim() || DEFAULT_READER_THEME_STORAGE_KEY,
  );
  const fallbackMode = JSON.stringify(defaultMode);

  return `(function(){try{var k=${storageKey};var m=localStorage.getItem(k)||${fallbackMode};if(m!=="light"&&m!=="dark"&&m!=="auto"){m=${fallbackMode};}var d=m==="dark"||(m==="auto"&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.classList.toggle("dark",d);r.classList.toggle("light",!d);r.dataset.weBlogThemeMode=m;}catch(_){}})();`;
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
