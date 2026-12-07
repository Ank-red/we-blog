import type { WeBlogThemeConfig, WeBlogThemeMode } from "./types.ts";

/** カスタム CSS 注入用の既定 `<style>` 要素 ID */
export const DEFAULT_CUSTOM_CSS_ELEMENT_ID = "we-blog-cms-custom-css";

/** 既定のアクセントカラー */
export const DEFAULT_PRIMARY_COLOR = "#6750a4";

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
 * 指定要素へカラーモードクラス・BeerCSS `--primary` 系変数・安全なカスタム CSS を適用する
 */
export function applyThemeToElement(
  element: HTMLElement,
  config: WeBlogThemeConfig,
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

  const doc =
    options?.doc ??
    (typeof globalThis.document !== "undefined"
      ? globalThis.document
      : undefined);
  if (doc) {
    const styleId = options?.styleElementId ?? DEFAULT_CUSTOM_CSS_ELEMENT_ID;
    const sanitized = sanitizeCustomCss(config.customCss);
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

  return resolvedMode;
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
