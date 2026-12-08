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

/** カスタム CSS の最大許容文字数 */
export const MAX_CUSTOM_CSS_LENGTH = 65_536;

/** CSS カスタムプロパティ（トークン）名の最大許容長を含む厳格パターン */
const CSS_TOKEN_NAME_PATTERN = /^--[a-zA-Z0-9_-]{1,64}$/;

/** CSS トークン値の最大許容文字数 */
const MAX_CSS_TOKEN_VALUE_LENGTH = 256;

const CSS_ESCAPE_TOKEN_PATTERN =
  /\\(?:\r\n|\r|\n|\f)|\\([0-9a-fA-F]{1,6})(?:\r\n|[ \t\r\n\f])?|\\([^\r\n\f0-9a-fA-F])/g;

const DANGEROUS_CSS_RULES: ReadonlyArray<{
  pattern: RegExp;
  replacement: string;
}> = [
  {
    pattern: /<\/?\s*(?:style|script|link|meta|iframe|object|embed)\b[^>]*>?/gi,
    replacement: "",
  },
  {
    pattern: /(?:javascript|vbscript)\s*:/gi,
    replacement: "blocked:",
  },
  {
    pattern:
      /(?<![a-zA-Z0-9_-])data\s*:(?!image\/(?:png|jpeg|jpg|webp|gif|avif);base64,[a-z0-9+/=]+)/gi,
    replacement: "blocked:",
  },
];

const DANGEROUS_DECODED_PROBE_PATTERN =
  /(?:javascript|vbscript|data)\s*:|@(?:import|charset|namespace)\b|(?<![a-zA-Z0-9_-])(?:expression|url|(?:-webkit-)?image-set|src)\s*\(|(?<![a-zA-Z0-9_-])(?:-moz-binding|behavior)\s*:|<\/?\s*(?:style|script|link|meta|iframe|object|embed)\b|<!--|-->/i;

/**
 * HTML `<script>` 要素内へ埋め込む JSON 文字列の `<` / `>` / `&` / `\u2028` / `\u2029` を安全にエスケープする
 */
export function serializeJsonForHtmlScript(value: unknown): string {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) return "null";
  return serialized
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * CSS カスタムプロパティ名が安全な形式（`--[a-zA-Z0-9_-]{1,64}`）か検証する
 */
export function isValidCssTokenName(name: string): boolean {
  return CSS_TOKEN_NAME_PATTERN.test(name);
}

/**
 * CSS 変数トークン値から CSS インジェクション（`;` / `{` / `}` / `url(` / 制御文字等）を遮断して検証する
 */
export function sanitizeCssTokenValue(
  rawValue: string | undefined,
): string | null {
  if (typeof rawValue !== "string") return null;
  const trimmed = rawValue.trim();
  if (!trimmed || trimmed.length > MAX_CSS_TOKEN_VALUE_LENGTH) return null;

  if (/[\u0000-\u001f\u007f;{}<>\\!]/.test(trimmed)) {
    return null;
  }
  if (
    trimmed.includes("/*") ||
    trimmed.includes("*/") ||
    trimmed.includes("//")
  ) {
    return null;
  }
  if (
    /(?:(?<![a-zA-Z0-9_-])(?:url|image-set|-webkit-image-set|expression|src)\s*\(|(?:javascript|vbscript|data)\s*:|@(?:import|charset|namespace)\b|(?<![a-zA-Z0-9_-])(?:-moz-binding|behavior)\s*:)/i.test(
      trimmed,
    )
  ) {
    return null;
  }
  if (!/^[a-zA-Z0-9\s#.,()%+\-/*_'"\u00a0-\uffff-]+$/.test(trimmed)) {
    return null;
  }

  let quote: '"' | "'" | null = null;
  let parenDepth = 0;
  for (const ch of trimmed) {
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === "(") {
      parenDepth += 1;
    } else if (ch === ")") {
      parenDepth -= 1;
      if (parenDepth < 0) return null;
    }
  }
  if (quote !== null || parenDepth !== 0) {
    return null;
  }

  return trimmed;
}

/** CSS コメント（未閉じコメント含む）を反復除去する */
function stripCssComments(input: string): string {
  let current = input;
  for (let pass = 0; pass < 8; pass += 1) {
    const next = current.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, "");
    if (next === current) break;
    current = next;
  }
  return current;
}

/** CSS の行継続・16 進エスケープ（CRLF 終端含む）・非 16 進単文字エスケープを単一パスで復号する */
function decodeCssEscapesForProbe(input: string): string {
  return input.replace(
    CSS_ESCAPE_TOKEN_PATTERN,
    (_full, hex: string | undefined, single: string | undefined) => {
      if (hex !== undefined) {
        const codePoint = Number.parseInt(hex, 16);
        if (
          !Number.isFinite(codePoint) ||
          codePoint <= 0 ||
          codePoint > 0x10ffff ||
          (codePoint >= 0xd800 && codePoint <= 0xdfff)
        ) {
          return "";
        }
        return String.fromCodePoint(codePoint);
      }
      if (single !== undefined) {
        return single;
      }
      return "";
    },
  );
}

/** 複数行・文字列リテラル内セミコロン・括弧ネストを考慮して危険な `@import` / `@charset` / `@namespace` を除去する */
function stripDangerousAtRules(input: string): string {
  const pattern = /@(?:import|charset|namespace)\b/gi;
  let result = "";
  let cursor = 0;
  let match = pattern.exec(input);

  while (match !== null) {
    result += input.slice(cursor, match.index);
    let idx = pattern.lastIndex;
    let quote: '"' | "'" | null = null;
    let parenDepth = 0;
    let braceDepth = 0;

    while (idx < input.length) {
      const ch = input[idx];
      if (quote) {
        if (ch === "\\" && idx + 1 < input.length) {
          idx += 2;
          continue;
        }
        if (ch === quote) {
          quote = null;
        }
        idx += 1;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        idx += 1;
        continue;
      }
      if (ch === "(") {
        parenDepth += 1;
      } else if (ch === ")" && parenDepth > 0) {
        parenDepth -= 1;
      } else if (ch === "{") {
        braceDepth += 1;
      } else if (ch === "}") {
        if (braceDepth > 0) {
          braceDepth -= 1;
          if (braceDepth === 0 && parenDepth === 0) {
            idx += 1;
            break;
          }
        } else {
          break;
        }
      } else if (ch === ";" && parenDepth === 0 && braceDepth === 0) {
        idx += 1;
        break;
      }
      idx += 1;
    }

    cursor = idx;
    pattern.lastIndex = idx;
    match = pattern.exec(input);
  }

  result += input.slice(cursor);
  return result;
}

/** 複数行にまたがる `-moz-binding:` / `behavior:` 宣言を安全に除去する */
function stripDangerousDeclarations(input: string): string {
  const pattern = /(?<![a-zA-Z0-9_-])(?:-moz-binding|behavior)\s*:/gi;
  let result = "";
  let cursor = 0;
  let match = pattern.exec(input);

  while (match !== null) {
    result += input.slice(cursor, match.index);
    let idx = pattern.lastIndex;
    let quote: '"' | "'" | null = null;
    let parenDepth = 0;

    while (idx < input.length) {
      const ch = input[idx];
      if (quote) {
        if (ch === "\\" && idx + 1 < input.length) {
          idx += 2;
          continue;
        }
        if (ch === quote) {
          quote = null;
        }
        idx += 1;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        idx += 1;
        continue;
      }
      if (ch === "(") {
        parenDepth += 1;
      } else if (ch === ")" && parenDepth > 0) {
        parenDepth -= 1;
      } else if (ch === ";" && parenDepth === 0) {
        idx += 1;
        break;
      } else if (ch === "}" && parenDepth === 0) {
        break;
      }
      idx += 1;
    }

    cursor = idx;
    pattern.lastIndex = idx;
    match = pattern.exec(input);
  }

  result += input.slice(cursor);
  return result;
}

/** クォートとネスト括弧を考慮して危険な CSS 関数呼び出し（`expression` / `image-set` / `-webkit-image-set` / `src`）を無害化する */
function stripFunctionCalls(
  input: string,
  pattern: RegExp,
  replacement: string,
): string {
  pattern.lastIndex = 0;
  let result = "";
  let cursor = 0;
  let match = pattern.exec(input);

  while (match !== null) {
    result += input.slice(cursor, match.index);

    let depth = 1;
    let quote: '"' | "'" | null = null;
    let idx = pattern.lastIndex;
    while (idx < input.length && depth > 0) {
      const ch = input[idx];
      if (quote) {
        if (ch === "\\" && idx + 1 < input.length) {
          idx += 2;
          continue;
        }
        if (ch === quote) {
          quote = null;
        }
        idx += 1;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === "(") {
        depth += 1;
      } else if (ch === ")") {
        depth -= 1;
      } else if ((ch === ";" || ch === "}") && depth === 1) {
        break;
      }
      idx += 1;
    }

    result += replacement;
    cursor = idx;
    pattern.lastIndex = idx;
    match = pattern.exec(input);
  }

  result += input.slice(cursor);
  return result;
}

/** `url(...)` 呼び出しをクォート・括弧ネスト対応で検査し、`#fragment` と安全なラスタ base64 data URI 以外を `none` へ置換除去する */
function sanitizeCssUrlCalls(input: string): string {
  const pattern = /(?<![a-zA-Z0-9_-])url\s*\(/gi;
  let result = "";
  let cursor = 0;
  let match = pattern.exec(input);

  while (match !== null) {
    result += input.slice(cursor, match.index);

    const innerStart = pattern.lastIndex;
    let idx = innerStart;
    let depth = 1;
    let quote: '"' | "'" | null = null;
    let closed = false;

    while (idx < input.length) {
      const ch = input[idx];
      if (quote) {
        if (ch === "\\" && idx + 1 < input.length) {
          idx += 2;
          continue;
        }
        if (ch === quote) {
          quote = null;
        }
        idx += 1;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        idx += 1;
        continue;
      }
      if (ch === "(") {
        depth += 1;
      } else if (ch === ")") {
        depth -= 1;
        if (depth === 0) {
          closed = true;
          idx += 1;
          break;
        }
      } else if (ch === "}" && depth === 1) {
        break;
      } else if (
        ch === ";" &&
        depth === 1 &&
        !/^;base64,[a-z0-9+/=]+\s*\)/i.test(input.slice(idx))
      ) {
        break;
      }
      idx += 1;
    }

    const full = input.slice(match.index, idx);
    const rawInner = closed
      ? input.slice(innerStart, idx - 1)
      : input.slice(innerStart, idx);

    if (!closed || rawInner.includes("\\")) {
      result += "none";
    } else {
      const cleaned = rawInner.replace(/["'\s]/g, "").toLowerCase();
      const isFragmentOnly = /^#[a-z0-9_-]+$/i.test(cleaned);
      const isSafeRasterDataUri =
        /^data:image\/(?:png|jpeg|jpg|webp|gif|avif);base64,[a-z0-9+/=]+$/i.test(
          cleaned,
        );

      if (!cleaned || isFragmentOnly || isSafeRasterDataUri) {
        result += full;
      } else {
        result += "none";
      }
    }

    cursor = idx;
    pattern.lastIndex = idx;
    match = pattern.exec(input);
  }

  result += input.slice(cursor);
  return result;
}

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
 * カスタム CSS（管理画面・公開サイト共通）から危険な構文（外部読み込み・style タグ脱出・スクリプト実行）を除去する
 */
export function sanitizeCustomCss(rawCss: string | undefined): string {
  if (!rawCss || typeof rawCss !== "string") return "";

  let working = rawCss.replace(/\0/g, "");
  if (working.length > MAX_CUSTOM_CSS_LENGTH) {
    working = working.slice(0, MAX_CUSTOM_CSS_LENGTH);
  }

  // コメント除去・エスケープ復号検査・危険構文除去を固定点まで反復する
  for (let pass = 0; pass < 8; pass += 1) {
    const before = working;

    // 1. CSS コメント除去（未閉じコメント含む）
    working = stripCssComments(working);

    // 2. バックスラッシュエスケープ（行継続・16進・単文字）復号後に危険構文があれば無条件に復号版へ切替
    if (working.includes("\\")) {
      const decodedProbe = stripCssComments(decodeCssEscapesForProbe(working));
      if (DANGEROUS_DECODED_PROBE_PATTERN.test(decodedProbe)) {
        working = decodedProbe;
      }
    }

    // 3. HTML コメント除去
    if (working.includes("<") || working.includes("-->")) {
      working = working.replace(/<!--|-->/g, "");
    }

    // 4. 複数行対応の危険ディレクティブ・宣言・関数除去
    working = stripDangerousAtRules(working);
    working = stripDangerousDeclarations(working);
    working = stripFunctionCalls(
      working,
      /(?<![a-zA-Z0-9_-])expression\s*\(/gi,
      "none",
    );
    working = stripFunctionCalls(
      working,
      /(?<![a-zA-Z0-9_-])(?:-webkit-)?image-set\s*\(/gi,
      "none",
    );
    working = stripFunctionCalls(
      working,
      /(?<![a-zA-Z0-9_-])src\s*\(/gi,
      "none",
    );

    // 5. url(...) の厳格サニタイズ
    working = sanitizeCssUrlCalls(working);

    // 6. 危険タグおよび javascript:/vbscript:/危険 data: スキーム除去
    for (const rule of DANGEROUS_CSS_RULES) {
      working = working.replace(rule.pattern, rule.replacement);
    }

    // 7. 残存 `<` 除去（`<style>` 脱出の最終防衛線）
    if (working.includes("<")) {
      working = working.replace(/</g, "");
    }

    if (working === before) {
      break;
    }
  }

  return working.trim();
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
  const prefersDark =
    options?.prefersDark ??
    (typeof globalThis.matchMedia === "function"
      ? globalThis.matchMedia("(prefers-color-scheme: dark)").matches
      : false);

  const effectiveMode = options?.modeOverride ?? normalized.mode;
  const resolvedMode = resolveThemeMode(effectiveMode, prefersDark);
  const styleId = options?.styleElementId ?? DEFAULT_SITE_CUSTOM_CSS_ELEMENT_ID;

  element.classList.toggle("dark", resolvedMode === "dark");
  element.classList.toggle("light", resolvedMode === "light");
  element.dataset.weBlogTheme = normalized.activeThemeId;
  element.dataset.weBlogThemeMode = effectiveMode;

  const doc =
    options?.doc ??
    (typeof globalThis.document !== "undefined"
      ? globalThis.document
      : undefined);

  if (doc && options?.syncBody !== false) {
    if (doc.body) {
      doc.body.classList.toggle("dark", resolvedMode === "dark");
      doc.body.classList.toggle("light", resolvedMode === "light");
      doc.body.dataset.weBlogThemeMode = effectiveMode;
    }
    if (doc.documentElement) {
      doc.documentElement.classList.toggle("dark", resolvedMode === "dark");
      doc.documentElement.classList.toggle("light", resolvedMode === "light");
      doc.documentElement.dataset.weBlogThemeMode = effectiveMode;
    }
  }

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
