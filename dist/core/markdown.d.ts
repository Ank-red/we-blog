/**
 * Markdown 抜粋生成・読了時間推定・カーソル挿入ヘルパーおよび関連モジュール窓口
 */
import {
  buildArticleMarkdown,
  escapeYamlString,
  extractExtraFrontmatter,
  parseArticleMarkdown,
  unescapeYamlString,
  WE_BLOG_STANDARD_FRONTMATTER_KEYS,
} from "./markdownFrontmatter.js";
import {
  renderSafeMarkdownPreview,
  sanitizeArticleHtml,
  sanitizeHrefUrl,
  sanitizeImageUrl,
  sanitizePreviewUrl,
} from "./markdownHtml.js";
import type { RenderPreviewOptions } from "./markdownHtml.js";
export {
  buildArticleMarkdown,
  escapeYamlString,
  extractExtraFrontmatter,
  parseArticleMarkdown,
  renderSafeMarkdownPreview,
  sanitizeArticleHtml,
  sanitizeHrefUrl,
  sanitizeImageUrl,
  sanitizePreviewUrl,
  unescapeYamlString,
  WE_BLOG_STANDARD_FRONTMATTER_KEYS,
  type RenderPreviewOptions,
};
/**
 * Markdown 本文から装飾を除去した自動抜粋を生成する
 */
export declare function extractExcerpt(
  markdown: string,
  maxLength?: number,
): string;
/**
 * 日本語文字数（500字/分）と英単語数（200語/分）から読了目安時間（分）を算出する
 */
export declare function estimateReadingTimeMinutes(markdown: string): number;
/**
 * Markdown 本文の指定カーソル位置（省略時は末尾）へスニペットを挿入し、更新後テキストと新カーソル位置を返す
 */
export declare function insertMarkdownAtCursor(
  body: string,
  snippet: string,
  options?: {
    selectionStart?: number;
    selectionEnd?: number;
    ensureNewlines?: boolean;
  },
): {
  body: string;
  cursor: number;
};
