import { getCollection } from "astro:content";
import {
  filterAndSortArticles,
  getAllTags,
  getArticlesByTag,
} from "./core/blogHelpers.ts";
import type {
  WeBlogArticleEntry,
  WeBlogArticleListOptions,
} from "./core/types.ts";

export { default as Dashboard } from "./cms/Dashboard.svelte";
export {
  buildSearchIndex,
  filterAndSortArticles,
  formatArticleDate,
  getAdjacentArticles,
  getAllCategories,
  getAllTags,
  getArticlesByCategory,
  getArticlesByTag,
  getRelatedArticles,
  paginateArticles,
  searchArticles,
  toArticleTimestamp,
} from "./core/blogHelpers.ts";
export {
  buildSeoMeta,
  escapeXml,
  generateRssXml,
  resolveArticleUrl,
  resolveSiteUrl,
} from "./core/feedSeo.ts";
export {
  buildArticleFilePath,
  buildAssetFilePath,
  DEFAULT_PAT_STORAGE_KEY,
  DEFAULT_REPO_STORAGE_KEY,
  DEFAULT_SITE_THEME_PATH,
  DEFAULT_STORAGE_MODE_KEY,
  DEFAULT_THEME_STORAGE_KEY,
  decodeBase64ToUtf8,
  encodeBytesToBase64,
  encodeGitHubPath,
  encodeUtf8ToBase64,
  WeBlogGithubClient,
  type FetchLike,
  type KeyValueStorage,
} from "./core/githubClient.ts";
export {
  buildArticleMarkdown,
  escapeYamlString,
  estimateReadingTimeMinutes,
  extractExcerpt,
  parseArticleMarkdown,
  renderSafeMarkdownPreview,
  unescapeYamlString,
} from "./core/markdown.ts";
export {
  applySiteThemeToElement,
  applyThemeToElement,
  buildReaderThemeInitScript,
  createDefaultSiteThemeConfig,
  DEFAULT_CUSTOM_CSS_ELEMENT_ID,
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_READER_THEME_STORAGE_KEY,
  DEFAULT_SECONDARY_COLOR,
  DEFAULT_SITE_CUSTOM_CSS_ELEMENT_ID,
  DEFAULT_SITE_THEME_ID,
  deriveThemePalette,
  normalizeHexColor,
  normalizeSiteThemeConfig,
  resolveThemeMode,
  sanitizeCustomCss,
  subscribeSystemColorScheme,
} from "./core/themeEngine.ts";
export {
  DEFAULT_BEERCSS_THEME_TOKENS,
  resolveTheme,
  themeTokensToStyleString,
  WE_BLOG_THEME_SLOT_NAMES,
  WeBlogThemeRegistry,
  type ResolveThemeOptions,
  type WeBlogArticleCardProps,
  type WeBlogArticleDetailViewProps,
  type WeBlogArticleListViewProps,
  type WeBlogCompleteThemePackage,
  type WeBlogPaginationNavProps,
  type WeBlogReaderThemeToggleProps,
  type WeBlogResolvedTheme,
  type WeBlogSearchBoxProps,
  type WeBlogSiteFooterProps,
  type WeBlogSiteHeaderProps,
  type WeBlogSiteShellProps,
  type WeBlogTagListProps,
  type WeBlogTemplateOverrides,
  type WeBlogThemeLayer,
  type WeBlogThemePackage,
  type WeBlogThemeSlotName,
  type WeBlogThemeSlotPropsMap,
  type WeBlogThemeSlots,
  type WeBlogThemeSourceFormat,
  type WeBlogThemeTokens,
} from "./core/themeRegistry.ts";
export type {
  WeBlogAdjacentArticles,
  WeBlogArticleData,
  WeBlogArticleEntry,
  WeBlogArticleListOptions,
  WeBlogCategoryCount,
  WeBlogCmsArticleDetail,
  WeBlogCmsArticleSummary,
  WeBlogCmsThemeConfig,
  WeBlogConnectionResult,
  WeBlogDeleteResult,
  WeBlogGetArticleResult,
  WeBlogGetSiteThemeResult,
  WeBlogListArticlesResult,
  WeBlogNavLink,
  WeBlogPaginatedResult,
  WeBlogParsedArticle,
  WeBlogPublishInput,
  WeBlogPublishResult,
  WeBlogRepoConfig,
  WeBlogSaveSiteThemeOptions,
  WeBlogSaveSiteThemeResult,
  WeBlogSearchIndexItem,
  WeBlogSeoMeta,
  WeBlogSiteMeta,
  WeBlogSiteThemeConfig,
  WeBlogSiteThemeLayoutConfig,
  WeBlogStorageMode,
  WeBlogTagCount,
  WeBlogThemeConfig,
  WeBlogThemeMode,
  WeBlogThemePreset,
  WeBlogUploadImageResult,
  WeBlogUraraThemeOptions,
} from "./core/types.ts";
export {
  convertUraraThemeTokens,
  createUraraCompatTheme,
  fromUraraFrontmatter,
  normalizeArticleWithUrara,
  toUraraFrontmatter,
  type UraraDaisyUiTokens,
  type UraraFrontmatter,
  type UraraThemeManifest,
} from "./core/uraraCompat.ts";
export {
  ArticleCard,
  ArticleDetailView,
  ArticleListView,
  createDefaultThemeRegistry,
  DEFAULT_THEME_ID,
  defaultBeerCssSlots,
  defaultBeerCssTheme,
  defaultThemeRegistry,
  PaginationNav,
  ReaderThemeToggle,
  SearchBox,
  SiteFooter,
  SiteHeader,
  SiteShell,
  TagList,
} from "./themes/index.ts";

/**
 * `article` コレクションの記事一覧を日付降順で取得する（既定で下書きを除外）
 */
export async function getArticleList(
  options?: WeBlogArticleListOptions,
): Promise<WeBlogArticleEntry[]> {
  const articles = (await getCollection("article")) as WeBlogArticleEntry[];
  return filterAndSortArticles(articles, options);
}

/**
 * 個別記事ページの `getStaticPaths()` 用パラメータ配列を生成する
 */
export async function getArticlePaths(
  options?: WeBlogArticleListOptions,
): Promise<
  Array<{ params: { article: string }; props: { article: WeBlogArticleEntry } }>
> {
  const articles = await getArticleList(options);
  return articles.map((article) => ({
    params: { article: article.id },
    props: { article },
  }));
}

/**
 * タグ別記事一覧ページの `getStaticPaths()` 用パラメータ配列を生成する
 */
export async function getTagPaths(options?: WeBlogArticleListOptions): Promise<
  Array<{
    params: { tag: string };
    props: { tag: string; articles: WeBlogArticleEntry[] };
  }>
> {
  const articles = await getArticleList(options);
  const tags = getAllTags(articles, { includeDrafts: true });
  return tags.map(({ tag }) => ({
    params: { tag },
    props: {
      tag,
      articles: getArticlesByTag(articles, tag, { includeDrafts: true }),
    },
  }));
}
