import type {
  WeBlogArticleEntry,
  WeBlogSeoMeta,
  WeBlogSiteMeta,
  WeBlogSiteThemeConfig,
} from "./types.js";
/**
 * XML 1.0 禁止制御文字を除去し、XML 特殊文字を実体参照へエスケープする
 */
export declare function escapeXml(value: string): string;
/**
 * JSON-LD オブジェクトを `<script type="application/ld+json">` へ安全に埋め込める文字列へシリアライズする
 * （`</script>` 脱出防止のため `<` / `>` / `&` / `\u2028` / `\u2029` をエスケープ）
 */
export declare function serializeJsonLd(
  jsonLd: Record<string, unknown>,
): string;
/**
 * 相対または絶対パスをサイト基準の安全な絶対 URL（`http:` / `https:`）へ解決する
 * （`javascript:` / `vbscript:` / `data:` / `mailto:` / プロトコル相対 `//` / 制御文字は空文字で拒否）
 */
export declare function resolveSiteUrl(
  siteUrl: string,
  pathOrUrl: string,
): string;
/**
 * 記事スラグから正規化された絶対記事 URL を組み立てる
 */
export declare function resolveArticleUrl(
  siteMeta: WeBlogSiteMeta,
  slug: string,
): string;
/**
 * XML エスケープ済みの RSS 2.0 フィード XML 文字列を生成する
 */
export declare function generateRssXml(
  siteMeta: WeBlogSiteMeta,
  articles: readonly WeBlogArticleEntry[],
  options?: {
    limit?: number;
    feedPath?: string;
    includeDrafts?: boolean;
  },
): string;
/**
 * サイトまたは記事ページ向けの OGP / Twitter Card / Canonical / JSON-LD メタデータを生成する
 */
export declare function buildSeoMeta(
  siteMeta: WeBlogSiteMeta,
  article?: WeBlogArticleEntry,
): WeBlogSeoMeta;
/** 公開ページ共通 `<head>` 生成に必要な計算済みコンテキスト */
export interface WeBlogPageHeadContext {
  pageTitle: string;
  seo: WeBlogSeoMeta;
  siteTheme: WeBlogSiteThemeConfig;
  readerThemeInitScript: string;
}
/**
 * サイトメタ・任意の記事・公開サイトテーマ設定から Astro レイアウト共通の `<head>` 情報を組み立てる
 */
export declare function resolvePageHeadContext(options: {
  siteMeta: WeBlogSiteMeta;
  siteTheme?: Partial<WeBlogSiteThemeConfig>;
  title?: string;
  article?: WeBlogArticleEntry;
}): WeBlogPageHeadContext;
