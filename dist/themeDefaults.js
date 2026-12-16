import ArticleCard from "./components/CardArticle.svelte";
import BarSiteFooter from "./components/BarSiteFooter.svelte";
import BarSiteHeader from "./components/BarSiteHeader.svelte";
import BarSiteShell from "./components/BarSiteShell.svelte";
import ChipTagList from "./components/ChipTagList.svelte";
import FieldSearchBox from "./components/FieldSearchBox.svelte";
import FieldThemeToggle from "./components/FieldThemeToggle.svelte";
import NavPagination from "./components/NavPagination.svelte";
import { DEFAULT_SITE_THEME_ID } from "./core/themeEngine.js";
import {
  DEFAULT_BEERCSS_THEME_TOKENS,
  WeBlogThemeRegistry,
} from "./core/themeRegistry.js";
import ArticleDetailView from "./views/ArticleDetail.svelte";
import ArticleListView from "./views/ArticleList.svelte";
const PaginationNav = NavPagination;
const ReaderThemeToggle = FieldThemeToggle;
const SearchBox = FieldSearchBox;
const SiteFooter = BarSiteFooter;
const SiteHeader = BarSiteHeader;
const SiteShell = BarSiteShell;
const TagList = ChipTagList;
export const DEFAULT_THEME_ID = DEFAULT_SITE_THEME_ID;
export const defaultBeerCssSlots = {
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
export const defaultBeerCssTheme = {
  id: DEFAULT_THEME_ID,
  name: "BeerCSS Default",
  version: "1.0.0",
  description:
    "BeerCSS と Microformats2 に準拠した @ankred/we-blog 標準の閲覧側デフォルトテーマ",
  sourceFormat: "we-blog",
  tokens: DEFAULT_BEERCSS_THEME_TOKENS,
  components: defaultBeerCssSlots,
};
export function createDefaultThemeRegistry() {
  return new WeBlogThemeRegistry(defaultBeerCssTheme);
}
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
