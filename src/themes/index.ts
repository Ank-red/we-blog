import { DEFAULT_SITE_THEME_ID } from "../core/themeEngine.ts";
import {
  DEFAULT_BEERCSS_THEME_TOKENS,
  type WeBlogCompleteThemePackage,
  WeBlogThemeRegistry,
  type WeBlogThemeSlots,
} from "../core/themeRegistry.ts";
import ArticleCard from "./default/ArticleCard.svelte";
import ArticleDetailView from "./default/ArticleDetailView.svelte";
import ArticleListView from "./default/ArticleListView.svelte";
import PaginationNav from "./default/PaginationNav.svelte";
import ReaderThemeToggle from "./default/ReaderThemeToggle.svelte";
import SearchBox from "./default/SearchBox.svelte";
import SiteFooter from "./default/SiteFooter.svelte";
import SiteHeader from "./default/SiteHeader.svelte";
import SiteShell from "./default/SiteShell.svelte";
import TagList from "./default/TagList.svelte";

/** 内蔵デフォルトテーマの識別子 */
export const DEFAULT_THEME_ID = DEFAULT_SITE_THEME_ID;

/** 内蔵デフォルトテーマ（BeerCSS ベース）の全 10 UI スロット */
export const defaultBeerCssSlots: WeBlogThemeSlots = {
  SiteShell,
  SiteHeader,
  SiteFooter,
  ArticleCard,
  ArticleListView,
  ArticleDetailView,
  PaginationNav,
  TagList,
  SearchBox,
  ReaderThemeToggle,
};

/** `@ankred/we-blog` 内蔵デフォルトテーマパッケージ（親テーマ） */
export const defaultBeerCssTheme: WeBlogCompleteThemePackage = {
  id: DEFAULT_THEME_ID,
  name: "BeerCSS Default",
  version: "1.0.0",
  description:
    "BeerCSS と Microformats2 に準拠した @ankred/we-blog 標準の閲覧側デフォルトテーマ",
  sourceFormat: "we-blog",
  tokens: DEFAULT_BEERCSS_THEME_TOKENS,
  components: defaultBeerCssSlots,
};

/**
 * 内蔵デフォルトテーマ（`beercss-default`）を登録済みの新規テーマレジストリを生成する
 */
export function createDefaultThemeRegistry(): WeBlogThemeRegistry {
  return new WeBlogThemeRegistry(defaultBeerCssTheme);
}

/** 既定の共有テーマレジストリ */
export const defaultThemeRegistry = createDefaultThemeRegistry();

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
