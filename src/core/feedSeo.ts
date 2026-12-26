/**
 * RSS XML / サイトマップ / SEO メタタグ・JSON-LD・FOUC 防止スクリプト生成
 */
import { filterAndSortArticles, toArticleTimestamp } from "./blogArticle.ts";
import { extractExcerpt } from "./markdown.ts";
import {
  buildReaderThemeInitScript,
  normalizeSiteThemeConfig,
  serializeJsonForHtmlScript,
} from "./themeEngine.ts";
import type {
  WeBlogArticleEntry,
  WeBlogSeoMeta,
  WeBlogSiteMeta,
  WeBlogSiteThemeConfig,
} from "./types.ts";

/** XML 1.0 で禁止されている制御文字・非文字（TAB/LF/CR は維持） */
const XML_INVALID_CONTROL_PATTERN =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

/**
 * XML 1.0 禁止制御文字を除去し、XML 特殊文字を実体参照へエスケープする
 */
export function escapeXml(value: string): string {
  return value
    .replace(XML_INVALID_CONTROL_PATTERN, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * JSON-LD オブジェクトを `<script type="application/ld+json">` へ安全に埋め込める文字列へシリアライズする
 * （`</script>` 脱出防止のため `<` / `>` / `&` / `\u2028` / `\u2029` をエスケープ）
 */
export function serializeJsonLd(jsonLd: Record<string, unknown>): string {
  return serializeJsonForHtmlScript(jsonLd);
}

/**
 * サイト基準 URL を厳格検証（`http:` / `https:` のみ許可）し末尾スラッシュを除去して正規化する
 */
function normalizeSiteUrl(siteUrl: string): string {
  const trimmed = siteUrl.trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return "";
    }
    return parsed.href.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

/**
 * 相対または絶対パスをサイト基準の安全な絶対 URL（`http:` / `https:`）へ解決する
 * （`javascript:` / `vbscript:` / `data:` / `mailto:` / プロトコル相対 `//` / 制御文字は空文字で拒否）
 */
export function resolveSiteUrl(siteUrl: string, pathOrUrl: string): string {
  const base = normalizeSiteUrl(siteUrl);
  const trimmed = pathOrUrl.trim();
  if (!trimmed) return base;
  if (/[\u0000-\u001f\u007f<>"]/.test(trimmed)) return "";

  const normalizedNoWs = trimmed.replace(/\s+/g, "");
  if (
    normalizedNoWs.startsWith("//") ||
    normalizedNoWs.startsWith("/\\") ||
    normalizedNoWs.startsWith("\\")
  ) {
    return "";
  }

  if (/^https?:\/\//i.test(normalizedNoWs)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return trimmed;
      }
      return "";
    } catch {
      return "";
    }
  }

  // `http:` / `https:` 以外の明示的スキーム（`javascript:`, `data:`, `vbscript:`, `mailto:` 等）を拒否
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(normalizedNoWs)) {
    return "";
  }

  if (!base) return "";
  const cleanPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${base}${cleanPath}`;
}

/**
 * 記事スラグから正規化された絶対記事 URL を組み立てる
 */
export function resolveArticleUrl(
  siteMeta: WeBlogSiteMeta,
  slug: string,
): string {
  const base = normalizeSiteUrl(siteMeta.siteUrl);
  const basePath = (siteMeta.articleBasePath ?? "/article")
    .trim()
    .replace(/^\/+|\/+$/g, "");
  const encodedSlug = slug
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .split("/")
    .filter((segment) => segment.length > 0)
    .map((segment) => encodeURIComponent(segment))
    .join("/");

  const segments = [basePath, encodedSlug].filter((s) => s.length > 0);
  return segments.length > 0 ? `${base}/${segments.join("/")}` : `${base}/`;
}

/**
 * 日付値を ISO 8601 文字列へ変換する（不正時は undefined）
 */
function toIsoDateString(value: string | Date | undefined): string | undefined {
  const ms = toArticleTimestamp(value);
  if (ms <= 0) return undefined;
  return new Date(ms).toISOString();
}

/**
 * XML エスケープ済みの RSS 2.0 フィード XML 文字列を生成する
 */
export function generateRssXml(
  siteMeta: WeBlogSiteMeta,
  articles: readonly WeBlogArticleEntry[],
  options?: {
    limit?: number;
    feedPath?: string;
    includeDrafts?: boolean;
  },
): string {
  const limit = Math.max(1, Math.floor(options?.limit ?? 20));
  const feedPath = options?.feedPath ?? "/rss.xml";
  const sorted = filterAndSortArticles(articles, {
    includeDrafts: options?.includeDrafts ?? false,
  }).slice(0, limit);

  const siteUrl = normalizeSiteUrl(siteMeta.siteUrl);
  const feedUrl =
    resolveSiteUrl(siteUrl, feedPath) || resolveSiteUrl(siteUrl, "/rss.xml");
  const language = siteMeta.language?.trim() || "ja";

  const latestMs =
    sorted.length > 0 ? toArticleTimestamp(sorted[0]?.data.date) : 0;
  const lastBuildDate =
    latestMs > 0 ? new Date(latestMs).toUTCString() : new Date().toUTCString();

  const itemXmlList = sorted.map((entry) => {
    const title =
      typeof entry.data.title === "string" && entry.data.title.trim()
        ? entry.data.title.trim()
        : entry.id;
    const link = resolveArticleUrl(siteMeta, entry.id);
    const description =
      (typeof entry.data.description === "string" &&
        entry.data.description.trim()) ||
      extractExcerpt(entry.body ?? "", 200);
    const pubMs = toArticleTimestamp(entry.data.date);
    const pubDate = pubMs > 0 ? new Date(pubMs).toUTCString() : "";

    const categories: string[] = [];
    if (typeof entry.data.category === "string" && entry.data.category.trim()) {
      categories.push(entry.data.category.trim());
    }
    if (Array.isArray(entry.data.tags)) {
      for (const tag of entry.data.tags) {
        const cleaned = String(tag).trim();
        if (cleaned && !categories.includes(cleaned)) {
          categories.push(cleaned);
        }
      }
    }

    const lines = [
      "    <item>",
      `      <title>${escapeXml(title)}</title>`,
      `      <link>${escapeXml(link)}</link>`,
      `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
      `      <description>${escapeXml(description)}</description>`,
    ];
    if (pubDate) {
      lines.push(`      <pubDate>${escapeXml(pubDate)}</pubDate>`);
    }
    for (const cat of categories) {
      lines.push(`      <category>${escapeXml(cat)}</category>`);
    }
    lines.push("    </item>");
    return lines.join("\n");
  });

  const channelLines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${escapeXml(siteMeta.title)}</title>`,
    `    <link>${escapeXml(`${siteUrl}/`)}</link>`,
    `    <description>${escapeXml(siteMeta.description)}</description>`,
    `    <language>${escapeXml(language)}</language>`,
    `    <lastBuildDate>${escapeXml(lastBuildDate)}</lastBuildDate>`,
    `    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />`,
    ...itemXmlList,
    "  </channel>",
    "</rss>",
  ];

  return `${channelLines.join("\n")}\n`;
}

function buildWebsiteSeoMeta(
  siteMeta: WeBlogSiteMeta,
  siteUrl: string,
  twitterCard: "summary" | "summary_large_image",
  defaultImage: string | undefined,
): WeBlogSeoMeta {
  const canonicalUrl = siteUrl ? `${siteUrl}/` : "";
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: siteMeta.title,
    description: siteMeta.description,
    url: canonicalUrl,
    inLanguage: siteMeta.language?.trim() || "ja",
  };

  return {
    title: siteMeta.title,
    description: siteMeta.description,
    canonicalUrl,
    ogType: "website",
    ogTitle: siteMeta.title,
    ogDescription: siteMeta.description,
    ogUrl: canonicalUrl,
    ogSiteName: siteMeta.title,
    ogImage: defaultImage,
    twitterCard,
    twitterTitle: siteMeta.title,
    twitterDescription: siteMeta.description,
    twitterImage: defaultImage,
    twitterSite: siteMeta.twitterSite,
    jsonLd,
    jsonLdJson: serializeJsonLd(jsonLd),
  };
}

function buildBlogPostingJsonLd(params: {
  articleTitle: string;
  description: string;
  canonicalUrl: string;
  inLanguage: string;
  publishedTime?: string;
  modifiedTime?: string;
  resolvedImage?: string;
  authorName?: string;
  tags: readonly string[];
}): Record<string, unknown> {
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: params.articleTitle,
    description: params.description,
    url: params.canonicalUrl,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": params.canonicalUrl,
    },
    inLanguage: params.inLanguage,
  };
  if (params.publishedTime) jsonLd.datePublished = params.publishedTime;
  if (params.modifiedTime) jsonLd.dateModified = params.modifiedTime;
  if (params.resolvedImage) jsonLd.image = [params.resolvedImage];
  if (params.authorName) {
    jsonLd.author = { "@type": "Person", name: params.authorName };
  }
  if (params.tags.length > 0) jsonLd.keywords = params.tags.join(", ");
  return jsonLd;
}

function resolveArticleSeoFields(
  article: WeBlogArticleEntry,
  siteMeta: WeBlogSiteMeta,
  siteUrl: string,
  defaultImage: string | undefined,
): {
  articleTitle: string;
  description: string;
  resolvedImage?: string;
  authorName?: string;
  tags: string[];
} {
  const articleTitle =
    typeof article.data.title === "string" && article.data.title.trim()
      ? article.data.title.trim()
      : article.id;
  const description =
    (typeof article.data.description === "string" &&
      article.data.description.trim()) ||
    extractExcerpt(article.body ?? "", 160) ||
    siteMeta.description;
  const rawCover =
    typeof article.data.cover === "string" ? article.data.cover.trim() : "";
  const resolvedCover = rawCover
    ? resolveSiteUrl(siteUrl, rawCover) || undefined
    : undefined;
  const authorName =
    (typeof article.data.author === "string" && article.data.author.trim()) ||
    siteMeta.author?.trim();
  const tags = Array.isArray(article.data.tags)
    ? article.data.tags
        .map((tag) => String(tag).trim())
        .filter((tag) => tag.length > 0)
    : [];
  return {
    articleTitle,
    description,
    resolvedImage: resolvedCover ?? defaultImage,
    authorName,
    tags,
  };
}

/**
 * サイトまたは記事ページ向けの OGP / Twitter Card / Canonical / JSON-LD メタデータを生成する
 */
export function buildSeoMeta(
  siteMeta: WeBlogSiteMeta,
  article?: WeBlogArticleEntry,
): WeBlogSeoMeta {
  const siteUrl = normalizeSiteUrl(siteMeta.siteUrl);
  const twitterCard = siteMeta.twitterCard ?? "summary_large_image";
  const defaultImage = siteMeta.defaultImage
    ? resolveSiteUrl(siteUrl, siteMeta.defaultImage) || undefined
    : undefined;

  if (!article) {
    return buildWebsiteSeoMeta(siteMeta, siteUrl, twitterCard, defaultImage);
  }

  const { articleTitle, description, resolvedImage, authorName, tags } =
    resolveArticleSeoFields(article, siteMeta, siteUrl, defaultImage);
  const pageTitle = `${articleTitle} | ${siteMeta.title}`;
  const canonicalUrl = resolveArticleUrl(siteMeta, article.id);
  const publishedTime = toIsoDateString(article.data.date);
  const modifiedTime = toIsoDateString(article.data.updatedAt) ?? publishedTime;

  const jsonLd = buildBlogPostingJsonLd({
    articleTitle,
    description,
    canonicalUrl,
    inLanguage: siteMeta.language?.trim() || "ja",
    publishedTime,
    modifiedTime,
    resolvedImage,
    authorName,
    tags,
  });

  return {
    title: pageTitle,
    description,
    canonicalUrl,
    ogType: "article",
    ogTitle: articleTitle,
    ogDescription: description,
    ogUrl: canonicalUrl,
    ogSiteName: siteMeta.title,
    ogImage: resolvedImage,
    twitterCard,
    twitterTitle: articleTitle,
    twitterDescription: description,
    twitterImage: resolvedImage,
    twitterSite: siteMeta.twitterSite,
    publishedTime,
    modifiedTime,
    tags: tags.length > 0 ? tags : undefined,
    jsonLd,
    jsonLdJson: serializeJsonLd(jsonLd),
  };
}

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
export function resolvePageHeadContext(options: {
  siteMeta: WeBlogSiteMeta;
  siteTheme?: Partial<WeBlogSiteThemeConfig>;
  title?: string;
  article?: WeBlogArticleEntry;
}): WeBlogPageHeadContext {
  const seo = buildSeoMeta(options.siteMeta, options.article);
  const pageTitle =
    options.title && !options.article
      ? `${options.title} | ${options.siteMeta.title}`
      : seo.title;
  const siteTheme = normalizeSiteThemeConfig(options.siteTheme);
  const readerThemeInitScript = buildReaderThemeInitScript({
    defaultMode: siteTheme.mode,
  });
  return {
    pageTitle,
    seo,
    siteTheme,
    readerThemeInitScript,
  };
}
