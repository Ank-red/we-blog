/**
 * 公開サイトテーマ登録レジストリと 3 層オーバーライド解決（template > theme > default）
 */
import type { Component, Snippet } from "svelte";
import {
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SECONDARY_COLOR,
  DEFAULT_SITE_THEME_ID,
  isValidCssTokenName,
  normalizeHexColor,
  sanitizeCssTokenValue,
} from "./themeEngine.ts";
import type {
  WeBlogAdjacentArticles,
  WeBlogArticleEntry,
  WeBlogNavLink,
  WeBlogSearchIndexItem,
  WeBlogSiteMeta,
  WeBlogSiteThemeConfig,
  WeBlogTagCount,
  WeBlogThemeMode,
} from "./types.ts";

/** 閲覧側テーマが提供する 10 標準スロット名 */
export type WeBlogThemeSlotName =
  | "SiteShell"
  | "SiteHeader"
  | "SiteFooter"
  | "ArticleCard"
  | "ArticleListView"
  | "ArticleDetailView"
  | "PaginationNav"
  | "TagList"
  | "SearchBox"
  | "ReaderThemeToggle";

/** 全標準スロット名の一覧 */
export const WE_BLOG_THEME_SLOT_NAMES: readonly WeBlogThemeSlotName[] = [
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
] as const;

/** テーマパッケージの出典形式 */
export type WeBlogThemeSourceFormat = "we-blog";

/** WordPress 式階層解決の解決元レイヤー */
export type WeBlogThemeLayer = "template" | "theme" | "default";

/** 閲覧側テーマの CSS 変数トークンマップ */
export interface WeBlogThemeTokens {
  "--we-blog-primary"?: string;
  "--we-blog-on-primary"?: string;
  "--we-blog-secondary"?: string;
  "--we-blog-accent"?: string;
  "--we-blog-surface"?: string;
  "--we-blog-surface-variant"?: string;
  "--we-blog-on-surface"?: string;
  "--we-blog-outline"?: string;
  "--we-blog-radius-card"?: string;
  "--we-blog-radius-button"?: string;
  "--we-blog-font-sans"?: string;
  "--we-blog-font-mono"?: string;
  [customVar: `--${string}`]: string | undefined;
}

/** `ReaderThemeToggle` スロットの Props */
export interface WeBlogReaderThemeToggleProps {
  defaultMode?: WeBlogThemeMode;
  storageKey?: string;
  targetSelector?: string;
  onChange?: (mode: WeBlogThemeMode, resolved: "light" | "dark") => void;
}

/** `SiteHeader` スロットの Props */
export interface WeBlogSiteHeaderProps {
  siteTitle: string;
  siteDescription?: string;
  homeHref?: string;
  navLinks?: readonly WeBlogNavLink[];
  currentPath?: string;
  allowReaderToggle?: boolean;
  defaultMode?: WeBlogThemeMode;
  onThemeModeChange?: (
    mode: WeBlogThemeMode,
    resolved: "light" | "dark",
  ) => void;
  readerThemeToggleSlot?: Component<WeBlogReaderThemeToggleProps>;
}

/** `SiteFooter` スロットの Props */
export interface WeBlogSiteFooterProps {
  siteTitle?: string;
  copyright?: string;
  rssHref?: string;
  links?: readonly WeBlogNavLink[];
}

/** `SiteShell` スロットの Props */
export interface WeBlogSiteShellProps {
  siteMeta?: Partial<WeBlogSiteMeta>;
  siteTheme?: Partial<WeBlogSiteThemeConfig>;
  tokens?: WeBlogThemeTokens;
  navLinks?: readonly WeBlogNavLink[];
  rssHref?: string;
  copyright?: string;
  currentPath?: string;
  headerSlot?: Component<WeBlogSiteHeaderProps>;
  footerSlot?: Component<WeBlogSiteFooterProps>;
  readerThemeToggleSlot?: Component<WeBlogReaderThemeToggleProps>;
  children?: Snippet;
}

/** `TagList` スロットの Props */
export interface WeBlogTagListProps {
  tags: readonly (string | WeBlogTagCount)[];
  activeTag?: string;
  basePath?: string;
  onSelect?: (tag: string) => void;
  label?: string;
  enableMicroformats?: boolean;
}

/** `ArticleCard` スロットの Props */
export interface WeBlogArticleCardProps {
  article: WeBlogArticleEntry;
  href?: string;
  tagBasePath?: string;
  categoryBasePath?: string;
  showReadingTime?: boolean;
  showExcerpt?: boolean;
  excerptMaxLength?: number;
  enableMicroformats?: boolean;
}

/** `ArticleListView` スロットの Props */
export interface WeBlogArticleListViewProps {
  articles: readonly WeBlogArticleEntry[];
  articleBasePath?: string;
  tagBasePath?: string;
  categoryBasePath?: string;
  showReadingTime?: boolean;
  emptyMessage?: string;
  enableMicroformats?: boolean;
  articleCardSlot?: Component<WeBlogArticleCardProps>;
}

/** `ArticleDetailView` スロットの Props */
export interface WeBlogArticleDetailViewProps {
  article: WeBlogArticleEntry;
  bodyHtml?: string;
  children?: Snippet;
  adjacent?: WeBlogAdjacentArticles;
  relatedArticles?: readonly WeBlogArticleEntry[];
  articleBasePath?: string;
  tagBasePath?: string;
  categoryBasePath?: string;
  showReadingTime?: boolean;
  showAuthorCard?: boolean;
  showRelatedArticles?: boolean;
  enableMicroformats?: boolean;
  tagListSlot?: Component<WeBlogTagListProps>;
  articleCardSlot?: Component<WeBlogArticleCardProps>;
}

/** `PaginationNav` スロットの Props */
export interface WeBlogPaginationNavProps {
  page: number;
  totalPages: number;
  hasPrev?: boolean;
  hasNext?: boolean;
  buildPageHref?: (page: number) => string;
  onPageChange?: (page: number) => void;
  ariaLabel?: string;
}

/** `SearchBox` スロットの Props */
export interface WeBlogSearchBoxProps {
  index: readonly WeBlogSearchIndexItem[];
  initialQuery?: string;
  initialTag?: string;
  placeholder?: string;
  articleBasePath?: string;
  maxResults?: number;
  onResultsChange?: (results: WeBlogSearchIndexItem[], query: string) => void;
}

/** スロット名と Props 型の対応マップ */
export interface WeBlogThemeSlotPropsMap {
  SiteShell: WeBlogSiteShellProps;
  SiteHeader: WeBlogSiteHeaderProps;
  SiteFooter: WeBlogSiteFooterProps;
  ArticleCard: WeBlogArticleCardProps;
  ArticleListView: WeBlogArticleListViewProps;
  ArticleDetailView: WeBlogArticleDetailViewProps;
  PaginationNav: WeBlogPaginationNavProps;
  TagList: WeBlogTagListProps;
  SearchBox: WeBlogSearchBoxProps;
  ReaderThemeToggle: WeBlogReaderThemeToggleProps;
}

/** 閲覧側 UI の全 10 スロットコンポーネントマップ */
export type WeBlogThemeSlots = {
  [K in WeBlogThemeSlotName]: Component<WeBlogThemeSlotPropsMap[K]>;
};

/** 閲覧側テーマパッケージ定義（部分オーバーライド可能） */
export interface WeBlogThemePackage {
  id: string;
  name: string;
  version: string;
  description?: string;
  sourceFormat: WeBlogThemeSourceFormat;
  tokens?: WeBlogThemeTokens;
  components: Partial<WeBlogThemeSlots>;
}

/** 全 10 スロットを完備した親テーマ（既定テーマ）パッケージ型 */
export interface WeBlogCompleteThemePackage extends WeBlogThemePackage {
  components: WeBlogThemeSlots;
}

/** 利用側テンプレートから渡す最優先オーバーライド設定 */
export interface WeBlogTemplateOverrides {
  components?: Partial<WeBlogThemeSlots>;
  tokens?: WeBlogThemeTokens;
}

/** `resolveTheme` が返却する最終解決済みテーマと診断メタデータ */
export interface WeBlogResolvedTheme {
  activeThemeId: string;
  themeName: string;
  sourceFormat: WeBlogThemeSourceFormat;
  components: WeBlogThemeSlots;
  tokens: WeBlogThemeTokens;
  /** 各 UI スロットがどのレイヤーから解決されたかの診断マップ */
  resolvedSources: Record<WeBlogThemeSlotName, WeBlogThemeLayer>;
  /** 各 CSS トークンがどのレイヤーから解決されたかの診断マップ */
  resolvedTokenSources: Record<string, WeBlogThemeLayer>;
}

/** `resolveTheme` 関数への入力オプション */
export interface ResolveThemeOptions {
  /** フォールバック親テーマ（既定: `@ankred/we-blog` 内蔵デフォルトテーマ） */
  defaultTheme: WeBlogCompleteThemePackage;
  /** `siteThemeConfig.activeThemeId` で選択されたテーマパッケージ（任意） */
  activeTheme?: WeBlogThemePackage | null;
  /** リポジトリ内 `site-theme.json` 等から読み込んだ公開サイトテーマ設定（任意） */
  siteThemeConfig?: Partial<WeBlogSiteThemeConfig> | null;
  /** 利用側テンプレートが指定した最優先オーバーライド（任意） */
  templateOverrides?: WeBlogTemplateOverrides | null;
}

/** 内蔵デフォルトテーマ用の基準 CSS トークン */
export const DEFAULT_BEERCSS_THEME_TOKENS: WeBlogThemeTokens = {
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
export function themeTokensToStyleString(
  tokens: WeBlogThemeTokens | undefined,
): string {
  if (!tokens) return "";
  const entries: string[] = [];
  for (const [key, value] of Object.entries(tokens)) {
    if (!isValidCssTokenName(key)) continue;
    const safeVal = sanitizeCssTokenValue(value);
    if (!safeVal) continue;
    entries.push(`${key}: ${safeVal}`);
  }
  return entries.join("; ");
}

function resolveThemeSlotComponents(options: ResolveThemeOptions): {
  resolvedComponents: WeBlogThemeSlots;
  resolvedSources: Record<WeBlogThemeSlotName, WeBlogThemeLayer>;
  hasDistinctActiveTheme: boolean;
} {
  const { defaultTheme, activeTheme, templateOverrides } = options;
  const hasDistinctActiveTheme =
    Boolean(activeTheme) && activeTheme !== defaultTheme;

  const resolvedComponents = {} as WeBlogThemeSlots;
  const resolvedSources = {} as Record<WeBlogThemeSlotName, WeBlogThemeLayer>;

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

/**
 * WordPress 子テーマ／テンプレート階層方式で最終的なコンポーネントとトークンを解決する純粋関数
 *
 * 優先順位:
 * 1. 最優先 (`"template"`): `templateOverrides`
 * 2. 第 2 優先 (`"theme"`): `activeTheme`（および `siteThemeConfig` のカラー設定）
 * 3. フォールバック (`"default"`): `defaultTheme`
 */
export function resolveTheme(
  options: ResolveThemeOptions,
): WeBlogResolvedTheme {
  const { defaultTheme, activeTheme, siteThemeConfig, templateOverrides } =
    options;
  const { resolvedComponents, resolvedSources, hasDistinctActiveTheme } =
    resolveThemeSlotComponents(options);

  const resolvedTokens: WeBlogThemeTokens = {};
  const resolvedTokenSources: Record<string, WeBlogThemeLayer> = {};

  const applyTokens = (
    source: WeBlogThemeTokens | undefined,
    layer: WeBlogThemeLayer,
  ) => {
    if (!source) return;
    for (const [key, value] of Object.entries(source)) {
      if (!isValidCssTokenName(key)) continue;
      const safeVal = sanitizeCssTokenValue(value);
      if (!safeVal) continue;
      resolvedTokens[key as `--${string}`] = safeVal;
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
function assignSlot<K extends WeBlogThemeSlotName>(
  target: WeBlogThemeSlots,
  slot: K,
  component: WeBlogThemeSlots[K],
): void {
  target[slot] = component;
}

/**
 * 閲覧側テーマパッケージを登録・一覧取得・優先階層解決するレジストリクラス
 */
export class WeBlogThemeRegistry {
  readonly defaultTheme: WeBlogCompleteThemePackage;
  private readonly themes = new Map<string, WeBlogThemePackage>();

  constructor(defaultTheme: WeBlogCompleteThemePackage) {
    this.defaultTheme = defaultTheme;
    this.themes.set(defaultTheme.id, defaultTheme);
  }

  /** テーマパッケージを登録（または同 ID を上書き）する */
  register(theme: WeBlogThemePackage): this {
    const id = theme.id.trim();
    if (!id) {
      throw new Error("テーマパッケージの id が空です");
    }
    this.themes.set(id, { ...theme, id });
    return this;
  }

  /** 登録済みテーマパッケージを削除する（内蔵デフォルトテーマは削除不可） */
  unregister(themeId: string): boolean {
    const id = themeId.trim();
    if (!id || id === this.defaultTheme.id) {
      return false;
    }
    return this.themes.delete(id);
  }

  /** 指定 ID のテーマパッケージを取得する */
  get(themeId: string): WeBlogThemePackage | undefined {
    const id = themeId.trim();
    if (!id) return undefined;
    return this.themes.get(id);
  }

  /** 登録されている全テーマパッケージを返す */
  list(): WeBlogThemePackage[] {
    return Array.from(this.themes.values());
  }

  /**
   * 選択テーマ ID / `siteThemeConfig` / `templateOverrides` から最終テーマを解決する
   */
  resolve(options?: {
    activeThemeId?: string;
    siteThemeConfig?: Partial<WeBlogSiteThemeConfig> | null;
    templateOverrides?: WeBlogTemplateOverrides | null;
  }): WeBlogResolvedTheme {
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
