/**
 * 内蔵デフォルト閲覧テーマ（BeerCSS Default）のコンポーネント束と登録ヘルパー
 */
import ArticleCard from "./components/CardArticle.svelte";
import BarSiteFooter from "./components/BarSiteFooter.svelte";
import BarSiteHeader from "./components/BarSiteHeader.svelte";
import BarSiteShell from "./components/BarSiteShell.svelte";
import ChipTagList from "./components/ChipTagList.svelte";
import FieldSearchBox from "./components/FieldSearchBox.svelte";
import FieldThemeToggle from "./components/FieldThemeToggle.svelte";
import NavPagination from "./components/NavPagination.svelte";
import { DEFAULT_SITE_THEME_ID } from "./core/themeEngine.ts";
import {
  DEFAULT_BEERCSS_THEME_TOKENS,
  WeBlogThemeRegistry,
} from "./core/themeRegistry.ts";
import type {
  WeBlogCompleteThemePackage,
  WeBlogThemeSlots,
} from "./core/themeRegistry.ts";
import ArticleDetailView from "./views/ArticleDetail.svelte";
import ArticleListView from "./views/ArticleList.svelte";

const PaginationNav = NavPagination;
const ReaderThemeToggle = FieldThemeToggle;
const SearchBox = FieldSearchBox;
const SiteFooter = BarSiteFooter;
const SiteHeader = BarSiteHeader;
const SiteShell = BarSiteShell;
const TagList = ChipTagList;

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
