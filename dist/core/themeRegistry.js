import {
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SECONDARY_COLOR,
  DEFAULT_SITE_THEME_ID,
  isValidCssTokenName,
  normalizeHexColor,
  sanitizeCssTokenValue,
} from "./themeEngine.js";
/** 全標準スロット名の一覧 */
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
/** 内蔵デフォルトテーマ用の基準 CSS トークン */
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
/**
 * テーマトークンオブジェクトを `style` 属性用の安全な CSS 宣言文字列へ変換する
 * （不正なカスタムプロパティ名・CSS インジェクション文字列はすべて除外）
 */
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
/**
 * WordPress 子テーマ／テンプレート階層方式で最終的なコンポーネントとトークンを解決する純粋関数
 *
 * 優先順位:
 * 1. 最優先 (`"template"`): `templateOverrides`
 * 2. 第 2 優先 (`"theme"`): `activeTheme`（および `siteThemeConfig` のカラー設定）
 * 3. フォールバック (`"default"`): `defaultTheme`
 */
export function resolveTheme(options) {
  const { defaultTheme, activeTheme, siteThemeConfig, templateOverrides } =
    options;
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
  // 第 3 層: デフォルトテーマ
  applyTokens(defaultTheme.tokens, "default");
  // 第 2 層: 選択テーマパッケージ
  if (hasDistinctActiveTheme && activeTheme?.tokens) {
    applyTokens(activeTheme.tokens, "theme");
  }
  // 第 2 層: 公開サイト設定で明示指定されたプライマリ/セカンダリカラー（厳格な HEX 検証のみ受理）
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
  // 第 1 層（最優先）: テンプレート側オーバーライド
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
/** スロットごとの型安全な代入補助 */
function assignSlot(target, slot, component) {
  target[slot] = component;
}
/**
 * 閲覧側テーマパッケージを登録・一覧取得・優先階層解決するレジストリクラス
 */
export class WeBlogThemeRegistry {
  defaultTheme;
  themes = new Map();
  constructor(defaultTheme) {
    this.defaultTheme = defaultTheme;
    this.themes.set(defaultTheme.id, defaultTheme);
  }
  /** テーマパッケージを登録（または同 ID を上書き）する */
  register(theme) {
    const id = theme.id.trim();
    if (!id) {
      throw new Error("テーマパッケージの id が空です");
    }
    this.themes.set(id, { ...theme, id });
    return this;
  }
  /** 登録済みテーマパッケージを削除する（内蔵デフォルトテーマは削除不可） */
  unregister(themeId) {
    const id = themeId.trim();
    if (!id || id === this.defaultTheme.id) {
      return false;
    }
    return this.themes.delete(id);
  }
  /** 指定 ID のテーマパッケージを取得する */
  get(themeId) {
    const id = themeId.trim();
    if (!id) return undefined;
    return this.themes.get(id);
  }
  /** 登録されている全テーマパッケージを返す */
  list() {
    return Array.from(this.themes.values());
  }
  /**
   * 選択テーマ ID / `siteThemeConfig` / `templateOverrides` から最終テーマを解決する
   */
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
