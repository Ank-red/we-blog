/**
 * 公開サイトテーマ登録レジストリと 3 層オーバーライド解決（template > theme > default）
 */
import type { Component, Snippet } from "svelte";
import type {
  WeBlogAdjacentArticles,
  WeBlogArticleEntry,
  WeBlogNavLink,
  WeBlogSearchIndexItem,
  WeBlogSiteMeta,
  WeBlogSiteThemeConfig,
  WeBlogTagCount,
  WeBlogThemeMode,
} from "./types.js";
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
export declare const WE_BLOG_THEME_SLOT_NAMES: readonly WeBlogThemeSlotName[];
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
export declare const DEFAULT_BEERCSS_THEME_TOKENS: WeBlogThemeTokens;
/**
 * テーマトークンオブジェクトを `style` 属性用の安全な CSS 宣言文字列へ変換する
 * （不正なカスタムプロパティ名・CSS インジェクション文字列はすべて除外）
 */
export declare function themeTokensToStyleString(
  tokens: WeBlogThemeTokens | undefined,
): string;
/**
 * WordPress 子テーマ／テンプレート階層方式で最終的なコンポーネントとトークンを解決する純粋関数
 *
 * 優先順位:
 * 1. 最優先 (`"template"`): `templateOverrides`
 * 2. 第 2 優先 (`"theme"`): `activeTheme`（および `siteThemeConfig` のカラー設定）
 * 3. フォールバック (`"default"`): `defaultTheme`
 */
export declare function resolveTheme(
  options: ResolveThemeOptions,
): WeBlogResolvedTheme;
/**
 * 閲覧側テーマパッケージを登録・一覧取得・優先階層解決するレジストリクラス
 */
export declare class WeBlogThemeRegistry {
  readonly defaultTheme: WeBlogCompleteThemePackage;
  private readonly themes;
  constructor(defaultTheme: WeBlogCompleteThemePackage);
  /** テーマパッケージを登録（または同 ID を上書き）する */
  register(theme: WeBlogThemePackage): this;
  /** 登録済みテーマパッケージを削除する（内蔵デフォルトテーマは削除不可） */
  unregister(themeId: string): boolean;
  /** 指定 ID のテーマパッケージを取得する */
  get(themeId: string): WeBlogThemePackage | undefined;
  /** 登録されている全テーマパッケージを返す */
  list(): WeBlogThemePackage[];
  /**
   * 選択テーマ ID / `siteThemeConfig` / `templateOverrides` から最終テーマを解決する
   */
  resolve(options?: {
    activeThemeId?: string;
    siteThemeConfig?: Partial<WeBlogSiteThemeConfig> | null;
    templateOverrides?: WeBlogTemplateOverrides | null;
  }): WeBlogResolvedTheme;
}
