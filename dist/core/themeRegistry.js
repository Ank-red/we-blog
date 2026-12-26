import {
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SECONDARY_COLOR,
  DEFAULT_SITE_THEME_ID,
  isValidCssTokenName,
  normalizeHexColor,
  sanitizeCssTokenValue,
} from "./themeEngine.js";
export const WE_BLOG_THEME_SLOT_NAMES = [
  "SiteShell",
  "SiteHeader",
  "SiteFooter",
  "ArticleCard",
  "ArticleListView",
  "ArticleDetailView",
  "PaginationNav",
  "TagList",
  "SearchBox",
  "ReaderThemeToggle",
];
export const DEFAULT_BEERCSS_THEME_TOKENS = {
  "--we-blog-primary": DEFAULT_PRIMARY_COLOR,
  "--we-blog-on-primary": "#ffffff",
  "--we-blog-secondary": DEFAULT_SECONDARY_COLOR,
  "--we-blog-surface": "var(--surface, #fffbfe)",
  "--we-blog-surface-variant": "var(--surface-container, #f3edf7)",
  "--we-blog-on-surface": "var(--on-surface, #1c1b1f)",
  "--we-blog-outline": "var(--outline-variant, rgba(128, 128, 128, 0.35))",
  "--we-blog-radius-card": "0.75rem",
  "--we-blog-radius-button": "9999px",
};
export function themeTokensToStyleString(tokens) {
  if (!tokens) return "";
  const entries = [];
  for (const [key, value] of Object.entries(tokens)) {
    if (!isValidCssTokenName(key)) continue;
    const safeVal = sanitizeCssTokenValue(value);
    if (!safeVal) continue;
    entries.push(`${key}: ${safeVal}`);
  }
  return entries.join("; ");
}
function resolveThemeSlotComponents(options) {
  const { defaultTheme, activeTheme, templateOverrides } = options;
  const hasDistinctActiveTheme =
    Boolean(activeTheme) && activeTheme !== defaultTheme;
  const resolvedComponents = {};
  const resolvedSources = {};
  for (const slot of WE_BLOG_THEME_SLOT_NAMES) {
    const templateComponent = templateOverrides?.components?.[slot];
    if (templateComponent) {
      assignSlot(resolvedComponents, slot, templateComponent);
      resolvedSources[slot] = "template";
      continue;
    }
    const themeComponent = hasDistinctActiveTheme
      ? activeTheme?.components[slot]
      : undefined;
    if (themeComponent) {
      assignSlot(resolvedComponents, slot, themeComponent);
      resolvedSources[slot] = "theme";
      continue;
    }
    assignSlot(resolvedComponents, slot, defaultTheme.components[slot]);
    resolvedSources[slot] = "default";
  }
  return { resolvedComponents, resolvedSources, hasDistinctActiveTheme };
}
export function resolveTheme(options) {
  const { defaultTheme, activeTheme, siteThemeConfig, templateOverrides } =
    options;
  const { resolvedComponents, resolvedSources, hasDistinctActiveTheme } =
    resolveThemeSlotComponents(options);
  const resolvedTokens = {};
  const resolvedTokenSources = {};
  const applyTokens = (source, layer) => {
    if (!source) return;
    for (const [key, value] of Object.entries(source)) {
      if (!isValidCssTokenName(key)) continue;
      const safeVal = sanitizeCssTokenValue(value);
      if (!safeVal) continue;
      resolvedTokens[key] = safeVal;
      resolvedTokenSources[key] = layer;
    }
  };
  applyTokens(defaultTheme.tokens, "default");
  if (hasDistinctActiveTheme && activeTheme?.tokens) {
    applyTokens(activeTheme.tokens, "theme");
  }
  const rawPrimary = siteThemeConfig?.primaryColor?.trim() ?? "";
  if (/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(rawPrimary)) {
    resolvedTokens["--we-blog-primary"] = normalizeHexColor(
      rawPrimary,
      DEFAULT_PRIMARY_COLOR,
    );
    resolvedTokenSources["--we-blog-primary"] = "theme";
  }
  const rawSecondary = siteThemeConfig?.secondaryColor?.trim() ?? "";
  if (/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(rawSecondary)) {
    resolvedTokens["--we-blog-secondary"] = normalizeHexColor(
      rawSecondary,
      DEFAULT_SECONDARY_COLOR,
    );
    resolvedTokenSources["--we-blog-secondary"] = "theme";
  }
  applyTokens(templateOverrides?.tokens, "template");
  const effectiveTheme = activeTheme ?? defaultTheme;
  return {
    activeThemeId: effectiveTheme.id || DEFAULT_SITE_THEME_ID,
    themeName: effectiveTheme.name,
    sourceFormat: effectiveTheme.sourceFormat,
    components: resolvedComponents,
    tokens: resolvedTokens,
    resolvedSources,
    resolvedTokenSources,
  };
}
function assignSlot(target, slot, component) {
  target[slot] = component;
}

export class WeBlogThemeRegistry {
  defaultTheme;
  themes = new Map();
  constructor(defaultTheme) {
    this.defaultTheme = defaultTheme;
    this.themes.set(defaultTheme.id, defaultTheme);
  }
  register(theme) {
    const id = theme.id.trim();
    if (!id) {
      throw new Error("テーマパッケージの id が空です");
    }
    this.themes.set(id, { ...theme, id });
    return this;
  }
  unregister(themeId) {
    const id = themeId.trim();
    if (!id || id === this.defaultTheme.id) {
      return false;
    }
    return this.themes.delete(id);
  }
  get(themeId) {
    const id = themeId.trim();
    if (!id) return;
    return this.themes.get(id);
  }
  list() {
    return Array.from(this.themes.values());
  }
  resolve(options) {
    const requestedId =
      options?.activeThemeId?.trim() ||
      options?.siteThemeConfig?.activeThemeId?.trim() ||
      this.defaultTheme.id;
    const activeTheme = this.get(requestedId) ?? this.defaultTheme;
    return resolveTheme({
      defaultTheme: this.defaultTheme,
      activeTheme,
      siteThemeConfig: options?.siteThemeConfig,
      templateOverrides: options?.templateOverrides,
    });
  }
}
