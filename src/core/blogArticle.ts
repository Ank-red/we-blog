/**
 * 記事の公開判定・一覧絞り込み・ページネーション・検索インデックス生成ロジック
 */
import { estimateReadingTimeMinutes, extractExcerpt } from "./markdown.ts";
import type {
  WeBlogAdjacentArticles,
  WeBlogArticleEntry,
  WeBlogArticleListOptions,
  WeBlogCategoryCount,
  WeBlogPaginatedResult,
  WeBlogSearchIndexItem,
  WeBlogTagCount,
} from "./types.ts";

/**
 * 記事の日付値を Unix ミリ秒へ変換する（不正・未設定時は 0）
 */
export function toArticleTimestamp(value: string | Date | undefined): number {
  if (!value) return 0;
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * 記事の日付値を YYYY-MM-DD 形式の文字列へ正規化する
 */
export function formatArticleDate(value: string | Date | undefined): string {
  if (!value) return "";
  if (value instanceof Date) {
    return Number.isFinite(value.getTime())
      ? value.toISOString().slice(0, 10)
      : "";
  }
  return value.trim();
}

/**
 * 記事配列からタグ一覧を正規化して取得する
 */
function extractNormalizedTags(entry: WeBlogArticleEntry): string[] {
  const rawTags = entry.data.tags;
  if (!Array.isArray(rawTags)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const tag of rawTags) {
    const cleaned = String(tag).trim();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
  }
  return result;
}

/** frontmatter の `flags` で非公開・下書きとして扱う値の一覧 */
const UNPUBLISHED_FLAGS = new Set(["unlisted", "draft", "hidden"]);

/**
 * 記事が下書き（公開ビルド除外対象）かを判定する
 */
export function isDraftArticle(entry: WeBlogArticleEntry): boolean {
  const rawDraft: unknown = entry.data.draft;
  if (rawDraft === true) return true;
  if (
    typeof rawDraft === "string" &&
    rawDraft.trim().toLowerCase() === "true"
  ) {
    return true;
  }
  if (rawDraft !== false && Array.isArray(entry.data.flags)) {
    return entry.data.flags.some((flag) =>
      UNPUBLISHED_FLAGS.has(String(flag).trim().toLowerCase()),
    );
  }
  return false;
}

/**
 * 下書き除外と公開日降順ソートを適用した記事一覧を返す
 */
export function filterAndSortArticles(
  articles: readonly WeBlogArticleEntry[],
  options?: WeBlogArticleListOptions,
): WeBlogArticleEntry[] {
  const includeDrafts = options?.includeDrafts ?? false;
  const filtered = includeDrafts
    ? [...articles]
    : articles.filter((entry) => !isDraftArticle(entry));

  return filtered.sort((a, b) => {
    const diff =
      toArticleTimestamp(b.data.date) - toArticleTimestamp(a.data.date);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id, "ja");
  });
}

/**
 * 記事一覧から全タグと記事件数を集計し、件数降順・タグ名昇順で返す
 */
export function getAllTags(
  articles: readonly WeBlogArticleEntry[],
  options?: WeBlogArticleListOptions,
): WeBlogTagCount[] {
  const target = filterAndSortArticles(articles, options);
  const counts = new Map<string, number>();

  for (const entry of target) {
    for (const tag of extractNormalizedTags(entry)) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.tag.localeCompare(b.tag, "ja");
    });
}

/**
 * 指定タグを持つ記事を日付降順で抽出する
 */
export function getArticlesByTag(
  articles: readonly WeBlogArticleEntry[],
  tag: string,
  options?: WeBlogArticleListOptions,
): WeBlogArticleEntry[] {
  const normalized = tag.trim();
  if (!normalized) return [];
  const target = filterAndSortArticles(articles, options);
  return target.filter((entry) =>
    extractNormalizedTags(entry).includes(normalized),
  );
}

/**
 * 記事一覧から全カテゴリと記事件数を集計し、件数降順・カテゴリ名昇順で返す
 */
export function getAllCategories(
  articles: readonly WeBlogArticleEntry[],
  options?: WeBlogArticleListOptions,
): WeBlogCategoryCount[] {
  const target = filterAndSortArticles(articles, options);
  const counts = new Map<string, number>();

  for (const entry of target) {
    const category =
      typeof entry.data.category === "string" ? entry.data.category.trim() : "";
    if (!category) continue;
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.category.localeCompare(b.category, "ja");
    });
}

/**
 * 指定カテゴリに属する記事を日付降順で抽出する
 */
export function getArticlesByCategory(
  articles: readonly WeBlogArticleEntry[],
  category: string,
  options?: WeBlogArticleListOptions,
): WeBlogArticleEntry[] {
  const normalized = category.trim();
  if (!normalized) return [];
  const target = filterAndSortArticles(articles, options);
  return target.filter((entry) => {
    const entryCategory =
      typeof entry.data.category === "string" ? entry.data.category.trim() : "";
    return entryCategory === normalized;
  });
}

/**
 * 配列を指定件数・ページ番号でページネーション分割する
 */
export function paginateArticles<T = WeBlogArticleEntry>(
  articles: readonly T[],
  pageSize: number,
  page: number,
): WeBlogPaginatedResult<T> {
  const safePageSize = Number.isFinite(pageSize)
    ? Math.max(1, Math.floor(pageSize))
    : 10;
  const totalItems = articles.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const rawPage = Number.isFinite(page) ? Math.floor(page) : 1;
  const currentPage = Math.min(Math.max(1, rawPage), totalPages);

  const start = (currentPage - 1) * safePageSize;
  const items = articles.slice(start, start + safePageSize);

  return {
    items,
    page: currentPage,
    pageSize: safePageSize,
    totalItems,
    totalPages,
    hasPrev: currentPage > 1,
    hasNext: currentPage < totalPages,
  };
}

/** ページネーション描画用アイテム（ページ番号または省略記号） */
export type WeBlogPaginationItem =
  { type: "page"; page: number } | { type: "ellipsis"; id: "left" | "right" };

/**
 * 大量ページ時に先頭・末尾・現在ページ周辺を残し、2 ページ以上の区間を省略記号（`...`）へ集約する
 */
export function buildPaginationItems(
  currentPage: number,
  totalPages: number,
  siblingCount = 1,
): WeBlogPaginationItem[] {
  const safeTotal = Number.isFinite(totalPages)
    ? Math.max(1, Math.floor(totalPages))
    : 1;
  const safeCurrent = Number.isFinite(currentPage)
    ? Math.min(Math.max(1, Math.floor(currentPage)), safeTotal)
    : 1;
  const safeSiblings = Number.isFinite(siblingCount)
    ? Math.max(0, Math.floor(siblingCount))
    : 1;

  // 全件表示が十分にコンパクトな場合はそのまま展開
  const maxFullPages = safeSiblings * 2 + 5;
  if (safeTotal <= maxFullPages) {
    return Array.from({ length: safeTotal }, (_, idx) => ({
      type: "page",
      page: idx + 1,
    }));
  }

  const leftSibling = Math.max(safeCurrent - safeSiblings, 1);
  const rightSibling = Math.min(safeCurrent + safeSiblings, safeTotal);

  const showLeftEllipsis = leftSibling > 3;
  const showRightEllipsis = rightSibling < safeTotal - 2;

  const items: WeBlogPaginationItem[] = [];
  const pushRange = (start: number, end: number) => {
    for (let p = start; p <= end; p += 1) {
      items.push({ type: "page", page: p });
    }
  };

  if (!showLeftEllipsis && showRightEllipsis) {
    const leftRangeEnd = Math.max(3 + safeSiblings * 2, rightSibling);
    pushRange(1, leftRangeEnd);
    items.push({ type: "ellipsis", id: "right" });
    items.push({ type: "page", page: safeTotal });
    return items;
  }

  if (showLeftEllipsis && !showRightEllipsis) {
    const rightRangeStart = Math.min(
      safeTotal - (2 + safeSiblings * 2),
      leftSibling,
    );
    items.push({ type: "page", page: 1 });
    items.push({ type: "ellipsis", id: "left" });
    pushRange(rightRangeStart, safeTotal);
    return items;
  }

  items.push({ type: "page", page: 1 });
  items.push({ type: "ellipsis", id: "left" });
  pushRange(leftSibling, rightSibling);
  items.push({ type: "ellipsis", id: "right" });
  items.push({ type: "page", page: safeTotal });
  return items;
}

/**
 * 指定スラグの前後記事を取得する
 * （`prev` は 1 つ古い記事、`next` は 1 つ新しい記事、既定で `draft: true` 除外済み）
 */
export function getAdjacentArticles(
  articles: readonly WeBlogArticleEntry[],
  slug: string,
  options?: WeBlogArticleListOptions,
): WeBlogAdjacentArticles {
  const sorted = filterAndSortArticles(articles, options);
  const index = sorted.findIndex((entry) => entry.id === slug);
  if (index === -1) {
    return { prev: null, next: null };
  }
  return {
    next: index > 0 ? (sorted[index - 1] ?? null) : null,
    prev: index + 1 < sorted.length ? (sorted[index + 1] ?? null) : null,
  };
}

/**
 * 指定スラグの前後記事を取得する（`getAdjacentArticles` の別名）
 */
export function getAdjacentPosts(
  articles: readonly WeBlogArticleEntry[],
  slug: string,
  options?: WeBlogArticleListOptions,
): WeBlogAdjacentArticles {
  return getAdjacentArticles(articles, slug, options);
}

/**
 * タグとカテゴリの類似度に基づいて関連記事を抽出する
 */
export function getRelatedArticles(
  articles: readonly WeBlogArticleEntry[],
  targetSlug: string,
  limit = 4,
  options?: WeBlogArticleListOptions,
): WeBlogArticleEntry[] {
  if (limit <= 0) return [];
  const sorted = filterAndSortArticles(articles, options);
  const target = sorted.find((entry) => entry.id === targetSlug);
  if (!target) return [];

  const targetTags = new Set(extractNormalizedTags(target));
  const targetCategory =
    typeof target.data.category === "string" ? target.data.category.trim() : "";

  const scored: Array<{ entry: WeBlogArticleEntry; score: number }> = [];

  for (const candidate of sorted) {
    if (candidate.id === target.id) continue;
    let score = 0;

    const candidateCategory =
      typeof candidate.data.category === "string"
        ? candidate.data.category.trim()
        : "";
    if (targetCategory && candidateCategory === targetCategory) {
      score += 3;
    }

    for (const tag of extractNormalizedTags(candidate)) {
      if (targetTags.has(tag)) {
        score += 2;
      }
    }

    if (score > 0) {
      scored.push({ entry: candidate, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const dateDiff =
      toArticleTimestamp(b.entry.data.date) -
      toArticleTimestamp(a.entry.data.date);
    if (dateDiff !== 0) return dateDiff;
    return a.entry.id.localeCompare(b.entry.id, "ja");
  });

  return scored.slice(0, limit).map((item) => item.entry);
}

/**
 * 記事配列からクライアント側軽量検索用のインデックスを構築する
 */
export function buildSearchIndex(
  articles: readonly WeBlogArticleEntry[],
  options?: WeBlogArticleListOptions,
): WeBlogSearchIndexItem[] {
  const sorted = filterAndSortArticles(articles, options);

  return sorted.map((entry) => {
    const title = typeof entry.data.title === "string" ? entry.data.title : "";
    const description =
      typeof entry.data.description === "string" ? entry.data.description : "";
    const category =
      typeof entry.data.category === "string" ? entry.data.category.trim() : "";
    const tags = extractNormalizedTags(entry);
    const body = entry.body ?? "";
    const excerpt = description || extractExcerpt(body, 140);
    const readingTimeMinutes = estimateReadingTimeMinutes(body);

    const searchText = [
      entry.id,
      title,
      description,
      category,
      tags.join(" "),
      extractExcerpt(body, 2000),
    ]
      .join(" ")
      .toLowerCase();

    return {
      id: entry.id,
      title,
      description,
      date: formatArticleDate(entry.data.date),
      tags,
      category,
      excerpt,
      readingTimeMinutes,
      searchText,
    };
  });
}

/**
 * 検索インデックスからクエリ（空白区切り AND 検索）および任意タグで記事を絞り込む
 */
export function searchArticles(
  index: readonly WeBlogSearchIndexItem[],
  query: string,
  tag?: string,
): WeBlogSearchIndexItem[] {
  const normalizedTag = tag?.trim() ?? "";
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/[\s\u3000]+/)
    .filter((token) => token.length > 0);

  return index.filter((item) => {
    if (normalizedTag && !item.tags.includes(normalizedTag)) {
      return false;
    }
    if (tokens.length === 0) {
      return true;
    }
    return tokens.every((token) => item.searchText.includes(token));
  });
}
