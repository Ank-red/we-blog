/**
 * 内蔵デフォルト閲覧テーマ（BeerCSS Default）のコンポーネント束と登録ヘルパー
 */
import ArticleCard from "./components/CardArticle.svelte";
import { WeBlogThemeRegistry } from "./core/themeRegistry.js";
import type {
  WeBlogCompleteThemePackage,
  WeBlogThemeSlots,
} from "./core/themeRegistry.js";
import ArticleDetailView from "./views/ArticleDetail.svelte";
import ArticleListView from "./views/ArticleList.svelte";
declare const PaginationNav: import("svelte").Component<
  import("./core/themeRegistry.js").WeBlogPaginationNavProps,
  {},
  string
>;
declare const ReaderThemeToggle: import("svelte").Component<
  import("./core/themeRegistry.js").WeBlogReaderThemeToggleProps,
  {},
  string
>;
declare const SearchBox: import("svelte").Component<
  import("./core/themeRegistry.js").WeBlogSearchBoxProps,
  {},
  string
>;
declare const SiteFooter: import("svelte").Component<
  import("./core/themeRegistry.js").WeBlogSiteFooterProps,
  {},
  string
>;
declare const SiteHeader: import("svelte").Component<
  import("./core/themeRegistry.js").WeBlogSiteHeaderProps,
  {},
  string
>;
declare const SiteShell: import("svelte").Component<
  import("./core/themeRegistry.js").WeBlogSiteShellProps,
  {},
  string
>;
declare const TagList: import("svelte").Component<
  import("./core/themeRegistry.js").WeBlogTagListProps,
  {},
  string
>;
/** 内蔵デフォルトテーマの識別子 */
export declare const DEFAULT_THEME_ID = "beercss-default";
/** 内蔵デフォルトテーマ（BeerCSS ベース）の全 10 UI スロット */
export declare const defaultBeerCssSlots: WeBlogThemeSlots;
/** `@ankred/we-blog` 内蔵デフォルトテーマパッケージ（親テーマ） */
export declare const defaultBeerCssTheme: WeBlogCompleteThemePackage;
/**
 * 内蔵デフォルトテーマ（`beercss-default`）を登録済みの新規テーマレジストリを生成する
 */
export declare function createDefaultThemeRegistry(): WeBlogThemeRegistry;
/** 既定の共有テーマレジストリ */
export declare const defaultThemeRegistry: WeBlogThemeRegistry;
export {
  ArticleCard,
  ArticleDetailView,
  ArticleListView,
  PaginationNav,
  ReaderThemeToggle,
  SearchBox,
  SiteFooter,
  SiteHeader,
  SiteShell,
  TagList,
};
