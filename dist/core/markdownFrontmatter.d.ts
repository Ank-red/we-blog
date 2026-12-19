/**
 * YAML frontmatter の非破壊パーサおよび Markdown 記事入出力ユーティリティ
 */
import {
  buildArticleMarkdown,
  escapeYamlString,
  WE_BLOG_STANDARD_FRONTMATTER_KEYS,
} from "./markdownFrontmatterSerialize.js";
import type { WeBlogArticleData, WeBlogParsedArticle } from "./types.js";
export {
  buildArticleMarkdown,
  escapeYamlString,
  WE_BLOG_STANDARD_FRONTMATTER_KEYS,
};
/**
 * 記事データから標準スキーマ外の未知 frontmatter フィールドを抽出する
 */
export declare function extractExtraFrontmatter(
  data: WeBlogArticleData,
): Record<string, unknown>;
/**
 * YAML ダブルクォート内のエスケープシーケンスを復元する
 */
export declare function unescapeYamlString(value: string): string;
/**
 * frontmatter 付き Markdown 記事文字列をパースし、メタデータと本文に分離する
 */
export declare function parseArticleMarkdown(raw: string): WeBlogParsedArticle;
/**
 * 先頭ブロックが正当な YAML フロントマターの場合のみ剥離した本文を返す
 * （既にフロントマター除去済みの本文が水平線 `---` で始まる場合の二重剥離を防止する）
 */
export declare function stripLeadingFrontmatterIfValid(
  markdown: string,
): string;
