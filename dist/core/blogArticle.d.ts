import type {
  WeBlogAdjacentArticles,
  WeBlogArticleEntry,
  WeBlogArticleListOptions,
  WeBlogCategoryCount,
  WeBlogPaginatedResult,
  WeBlogSearchIndexItem,
  WeBlogTagCount,
} from "./types.js";
/**
 * 記事の日付値を Unix ミリ秒へ変換する（不正・未設定時は 0）
 */
export declare function toArticleTimestamp(
  value: string | Date | undefined,
): number;
/**
 * 記事の日付値を YYYY-MM-DD 形式の文字列へ正規化する
 */
export declare function formatArticleDate(
  value: string | Date | undefined,
): string;
/**
 * 記事が下書き（公開ビルド除外対象）かを判定する
 */
export declare function isDraftArticle(entry: WeBlogArticleEntry): boolean;
/**
 * 下書き除外と公開日降順ソートを適用した記事一覧を返す
 */
export declare function filterAndSortArticles(
  articles: readonly WeBlogArticleEntry[],
  options?: WeBlogArticleListOptions,
): WeBlogArticleEntry[];
/**
 * 記事一覧から全タグと記事件数を集計し、件数降順・タグ名昇順で返す
 */
export declare function getAllTags(
  articles: readonly WeBlogArticleEntry[],
  options?: WeBlogArticleListOptions,
): WeBlogTagCount[];
/**
 * 指定タグを持つ記事を日付降順で抽出する
 */
export declare function getArticlesByTag(
  articles: readonly WeBlogArticleEntry[],
  tag: string,
  options?: WeBlogArticleListOptions,
): WeBlogArticleEntry[];
/**
 * 記事一覧から全カテゴリと記事件数を集計し、件数降順・カテゴリ名昇順で返す
 */
export declare function getAllCategories(
  articles: readonly WeBlogArticleEntry[],
  options?: WeBlogArticleListOptions,
): WeBlogCategoryCount[];
/**
 * 指定カテゴリに属する記事を日付降順で抽出する
 */
export declare function getArticlesByCategory(
  articles: readonly WeBlogArticleEntry[],
  category: string,
  options?: WeBlogArticleListOptions,
): WeBlogArticleEntry[];
/**
 * 配列を指定件数・ページ番号でページネーション分割する
 */
export declare function paginateArticles<T = WeBlogArticleEntry>(
  articles: readonly T[],
  pageSize: number,
  page: number,
): WeBlogPaginatedResult<T>;
/** ページネーション描画用アイテム（ページ番号または省略記号） */
export type WeBlogPaginationItem =
  | {
      type: "page";
      page: number;
    }
  | {
      type: "ellipsis";
      id: "left" | "right";
    };
/**
 * 大量ページ時に先頭・末尾・現在ページ周辺を残し、2 ページ以上の区間を省略記号（`...`）へ集約する
 */
export declare function buildPaginationItems(
  currentPage: number,
  totalPages: number,
  siblingCount?: number,
): WeBlogPaginationItem[];
/**
 * 指定スラグの前後記事を取得する
 * （`prev` は 1 つ古い記事、`next` は 1 つ新しい記事、既定で `draft: true` 除外済み）
 */
export declare function getAdjacentArticles(
  articles: readonly WeBlogArticleEntry[],
  slug: string,
  options?: WeBlogArticleListOptions,
): WeBlogAdjacentArticles;
/**
 * 指定スラグの前後記事を取得する（`getAdjacentArticles` の別名）
 */
export declare function getAdjacentPosts(
  articles: readonly WeBlogArticleEntry[],
  slug: string,
  options?: WeBlogArticleListOptions,
): WeBlogAdjacentArticles;
/**
 * タグとカテゴリの類似度に基づいて関連記事を抽出する
 */
export declare function getRelatedArticles(
  articles: readonly WeBlogArticleEntry[],
  targetSlug: string,
  limit?: number,
  options?: WeBlogArticleListOptions,
): WeBlogArticleEntry[];
/**
 * 記事配列からクライアント側軽量検索用のインデックスを構築する
 */
export declare function buildSearchIndex(
  articles: readonly WeBlogArticleEntry[],
  options?: WeBlogArticleListOptions,
): WeBlogSearchIndexItem[];
/**
 * 検索インデックスからクエリ（空白区切り AND 検索）および任意タグで記事を絞り込む
 */
export declare function searchArticles(
  index: readonly WeBlogSearchIndexItem[],
  query: string,
  tag?: string,
): WeBlogSearchIndexItem[];
