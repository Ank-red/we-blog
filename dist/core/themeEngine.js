export const DEFAULT_CUSTOM_CSS_ELEMENT_ID = "we-blog-cms-custom-css";
export const DEFAULT_SITE_CUSTOM_CSS_ELEMENT_ID = "we-blog-site-custom-css";
export const DEFAULT_READER_THEME_STORAGE_KEY = "we_blog_reader_theme_mode";
export const DEFAULT_SITE_THEME_ID = "beercss-default";
export const DEFAULT_PRIMARY_COLOR = "#6750a4";
export const DEFAULT_SECONDARY_COLOR = "#625b71";
export const MAX_CUSTOM_CSS_LENGTH = 65536;
const CSS_TOKEN_NAME_PATTERN = /^--[a-zA-Z0-9_-]{1,64}$/;
const MAX_CSS_TOKEN_VALUE_LENGTH = 256;
const CSS_ESCAPE_TOKEN_PATTERN =
  /\\(?:\r\n|\r|\n|\f)|\\([0-9a-fA-F]{1,6})(?:\r\n|[ \t\r\n\f])?|\\([^\r\n\f0-9a-fA-F])/g;
const DANGEROUS_CSS_RULES = [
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
export function serializeJsonForHtmlScript(value) {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) return "null";
  return serialized
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
export function isValidCssTokenName(name) {
  return CSS_TOKEN_NAME_PATTERN.test(name);
}
export function sanitizeCssTokenValue(rawValue) {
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
  let quote = null;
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
function stripCssComments(input) {
  let current = input;
  for (let pass = 0; pass < 8; pass += 1) {
    const next = current.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, "");
    if (next === current) break;
    current = next;
  }
  return current;
}
function decodeCssEscapesForProbe(input) {
  return input.replace(CSS_ESCAPE_TOKEN_PATTERN, (_full, hex, single) => {
    if (hex !== undefined) {
      const codePoint = Number.parseInt(hex, 16);
      if (
        !Number.isFinite(codePoint) ||
        codePoint <= 0 ||
        codePoint > 1114111 ||
        (codePoint >= 55296 && codePoint <= 57343)
      ) {
        return "";
      }
      return String.fromCodePoint(codePoint);
    }
    if (single !== undefined) {
      return single;
    }
    return "";
  });
}
function stripDangerousAtRules(input) {
  const pattern = /@(?:import|charset|namespace)\b/gi;
  let result = "";
  let cursor = 0;
  let match = pattern.exec(input);
  while (match !== null) {
    result += input.slice(cursor, match.index);
    let idx = pattern.lastIndex;
    let quote = null;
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
function stripDangerousDeclarations(input) {
  const pattern = /(?<![a-zA-Z0-9_-])(?:-moz-binding|behavior)\s*:/gi;
  let result = "";
  let cursor = 0;
  let match = pattern.exec(input);
  while (match !== null) {
    result += input.slice(cursor, match.index);
    let idx = pattern.lastIndex;
    let quote = null;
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
function stripFunctionCalls(input, pattern, replacement) {
  pattern.lastIndex = 0;
  let result = "";
  let cursor = 0;
  let match = pattern.exec(input);
  while (match !== null) {
    result += input.slice(cursor, match.index);
    let depth = 1;
    let quote = null;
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
function sanitizeCssUrlCalls(input) {
  const pattern = /(?<![a-zA-Z0-9_-])url\s*\(/gi;
  let result = "";
  let cursor = 0;
  let match = pattern.exec(input);
  while (match !== null) {
    result += input.slice(cursor, match.index);
    const innerStart = pattern.lastIndex;
    let idx = innerStart;
    let depth = 1;
    let quote = null;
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
export function createDefaultSiteThemeConfig() {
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
export function normalizeSiteThemeConfig(raw) {
  const defaults = createDefaultSiteThemeConfig();
  if (!raw || typeof raw !== "object") {
    return defaults;
  }
  const activeThemeId =
    typeof raw.activeThemeId === "string" && raw.activeThemeId.trim()
      ? raw.activeThemeId.trim()
      : defaults.activeThemeId;
  const mode =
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
  const legacy =
    "urara" in raw && raw.urara && typeof raw.urara === "object"
      ? raw.urara
      : undefined;
  const enableMicroformats =
    typeof raw.enableMicroformats === "boolean"
      ? raw.enableMicroformats
      : typeof legacy?.enableMicroformats === "boolean"
        ? legacy.enableMicroformats
        : defaults.enableMicroformats;
  return {
    activeThemeId,
    mode,
    allowReaderToggle,
    primaryColor,
    secondaryColor,
    customCss,
    layout,
    enableMicroformats,
  };
}
export function resolveThemeMode(mode, prefersDark) {
  if (mode === "dark") return "dark";
  if (mode === "light") return "light";
  return prefersDark ? "dark" : "light";
}
export function normalizeHexColor(color, fallback = DEFAULT_PRIMARY_COLOR) {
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
function hexToRgb(hex) {
  const clean = normalizeHexColor(hex).slice(1);
  return {
    r: Number.parseInt(clean.slice(0, 2), 16),
    g: Number.parseInt(clean.slice(2, 4), 16),
    b: Number.parseInt(clean.slice(4, 6), 16),
  };
}
function rgbToHex(r, g, b) {
  const clamp = (n) => Math.min(255, Math.max(0, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}
function mixHex(baseHex, targetHex, ratio) {
  const a = hexToRgb(baseHex);
  const b = hexToRgb(targetHex);
  return rgbToHex(
    a.r + (b.r - a.r) * ratio,
    a.g + (b.g - a.g) * ratio,
    a.b + (b.b - a.b) * ratio,
  );
}
function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}
function pickContrastColor(backgroundHex) {
  return relativeLuminance(backgroundHex) > 0.42 ? "#1c1b1f" : "#ffffff";
}
export function deriveThemePalette(primaryColor, resolvedMode, secondaryColor) {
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
export function sanitizeCustomCss(rawCss) {
  if (!rawCss || typeof rawCss !== "string") return "";
  let working = rawCss.replace(/\0/g, "");
  if (working.length > MAX_CUSTOM_CSS_LENGTH) {
    working = working.slice(0, MAX_CUSTOM_CSS_LENGTH);
  }
  for (let pass = 0; pass < 8; pass += 1) {
    const before = working;
    working = stripCssComments(working);
    if (working.includes("\\")) {
      const decodedProbe = stripCssComments(decodeCssEscapesForProbe(working));
      if (DANGEROUS_DECODED_PROBE_PATTERN.test(decodedProbe)) {
        working = decodedProbe;
      }
    }
    if (working.includes("<") || working.includes("-->")) {
      working = working.replace(/<!--|-->/g, "");
    }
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
    working = sanitizeCssUrlCalls(working);
    for (const rule of DANGEROUS_CSS_RULES) {
      working = working.replace(rule.pattern, rule.replacement);
    }
    if (working.includes("<")) {
      working = working.replace(/</g, "");
    }
    if (working === before) {
      break;
    }
  }
  return working.trim();
}
function buildScopedPaletteCss(scopeAttrName, scopeValue, palette) {
  const declarations = Object.entries(palette)
    .map(([key, value]) => `${key}: ${value};`)
    .join(" ");
  return `[${scopeAttrName}="${scopeValue}"] { ${declarations} }`;
}
export function applyThemeToElement(element, config, options) {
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
    injectSanitizedCustomCss(doc, styleId, config.customCss);
  } else {
    for (const [key, value] of Object.entries(palette)) {
      element.style.setProperty(key, value);
    }
  }
  return resolvedMode;
}
function upsertStyleElement(doc, styleId, cssText) {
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
function injectSanitizedCustomCss(docOverride, styleId, rawCss) {
  const doc =
    docOverride ??
    (typeof globalThis.document !== "undefined"
      ? globalThis.document
      : undefined);
  if (!doc) return;
  const sanitized = sanitizeCustomCss(rawCss);
  upsertStyleElement(doc, styleId, sanitized);
}
export function applySiteThemeToElement(element, config, options) {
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
export function buildReaderThemeInitScript(options) {
  const defaultMode =
    options?.defaultMode === "light" || options?.defaultMode === "dark"
      ? options.defaultMode
      : "auto";
  const storageKey = serializeJsonForHtmlScript(
    options?.storageKey?.trim() || DEFAULT_READER_THEME_STORAGE_KEY,
  );
  const fallbackMode = serializeJsonForHtmlScript(defaultMode);
  return `(function(){try{var k=${storageKey};var m=localStorage.getItem(k)||${fallbackMode};if(m!=="light"&&m!=="dark"&&m!=="auto"){m=${fallbackMode};}var d=m==="dark"||(m==="auto"&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);var a=function(el){if(!el)return;el.classList.toggle("dark",d);el.classList.toggle("light",!d);el.dataset.weBlogThemeMode=m;};a(document.documentElement);if(document.body){a(document.body);}else{document.addEventListener("DOMContentLoaded",function(){a(document.body);},{once:true});}}catch(_){}})();`;
}
export function subscribeSystemColorScheme(onChange) {
  if (typeof globalThis.matchMedia !== "function") {
    return () => {};
  }
  const mediaQuery = globalThis.matchMedia("(prefers-color-scheme: dark)");
  onChange(mediaQuery.matches);
  const handler = (event) => {
    onChange(event.matches);
  };
  mediaQuery.addEventListener("change", handler);
  return () => {
    mediaQuery.removeEventListener("change", handler);
  };
}
