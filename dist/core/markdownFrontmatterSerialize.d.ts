/**
 * YAML frontmatter シリアライザおよび Markdown 記事文字列ビルダー
 */
import type { WeBlogPublishInput } from "./types.js";
/** We-Blog 標準 frontmatter スキーマキー一覧 */
export declare const WE_BLOG_STANDARD_FRONTMATTER_KEYS: readonly string[];
/** 標準 frontmatter スキーマキー集合 */
export declare const STANDARD_FRONTMATTER_KEY_SET: Set<string>;
/**
 * YAML ダブルクォート文字列として安全にエスケープする
 */
export declare function escapeYamlString(value: string): string;
/**
 * タグ配列から空白・重複を除去して正規化する
 */
export declare function normalizeTags(
  tags: readonly string[] | undefined,
): string[];
/**
 * frontmatter 付きの Markdown 記事文字列を組み立てる
 * （`extraFrontmatter` に含まれる未知プロパティも非破壊で出力する）
 */
export declare function buildArticleMarkdown(input: WeBlogPublishInput): string;
