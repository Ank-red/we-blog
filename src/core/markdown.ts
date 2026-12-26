/**
 * Markdown 抜粋生成・読了時間推定・カーソル挿入ヘルパーおよび関連モジュール窓口
 */
import {
  buildArticleMarkdown,
  escapeYamlString,
  extractExtraFrontmatter,
  parseArticleMarkdown,
  stripLeadingFrontmatterIfValid,
  unescapeYamlString,
  WE_BLOG_STANDARD_FRONTMATTER_KEYS,
} from "./markdownFrontmatter.ts";
import {
  renderSafeMarkdownPreview,
  sanitizeArticleHtml,
  sanitizeHrefUrl,
  sanitizeImageUrl,
  sanitizePreviewUrl,
} from "./markdownHtml.ts";
import type { RenderPreviewOptions } from "./markdownHtml.ts";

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
 * Markdown 記法を除去したプレーンテキストへ変換する
 */
function stripMarkdownSyntax(markdown: string): string {
  const body = stripLeadingFrontmatterIfValid(markdown);
  return body
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/~~~[\s\S]*?~~~/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/^\s*(?:---+|\*\*\*+|___+)\s*$/gm, " ")
    .replace(/(\*\*|__|~~|\*|_)/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Markdown 本文から装飾を除去した自動抜粋を生成する
 */
export function extractExcerpt(markdown: string, maxLength = 140): string {
  if (maxLength <= 0) return "";
  const plain = stripMarkdownSyntax(markdown);
  if (!plain) return "";

  const chars = Array.from(plain);
  if (chars.length <= maxLength) {
    return plain;
  }
  return `${chars.slice(0, maxLength).join("").trimEnd()}…`;
}

/**
 * 日本語文字数（500字/分）と英単語数（200語/分）から読了目安時間（分）を算出する
 */
export function estimateReadingTimeMinutes(markdown: string): number {
  const plain = stripMarkdownSyntax(markdown);
  if (!plain) return 0;

  const japaneseMatches = plain.match(
    /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g,
  );
  const japaneseChars = japaneseMatches?.length ?? 0;

  const nonJapanese = plain.replace(
    /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g,
    " ",
  );
  const englishWords =
    nonJapanese.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g)?.length ?? 0;

  const totalMinutes = japaneseChars / 500 + englishWords / 200;
  if (totalMinutes <= 0) {
    return plain.length > 0 ? 1 : 0;
  }
  return Math.max(1, Math.ceil(totalMinutes));
}

function resolveBoundaryNewlines(
  text: string,
  hasDoubleBreak: boolean,
  hasSingleBreak: boolean,
): string {
  if (text.length === 0 || hasDoubleBreak) {
    return "";
  }
  return hasSingleBreak ? "\n" : "\n\n";
}

/**
 * Markdown 本文の指定カーソル位置（省略時は末尾）へスニペットを挿入し、更新後テキストと新カーソル位置を返す
 */
export function insertMarkdownAtCursor(
  body: string,
  snippet: string,
  options?: {
    selectionStart?: number;
    selectionEnd?: number;
    ensureNewlines?: boolean;
  },
): { body: string; cursor: number } {
  const selectionStart = options?.selectionStart;
  const selectionEnd = options?.selectionEnd;
  const start =
    typeof selectionStart === "number" && Number.isFinite(selectionStart)
      ? Math.min(Math.max(0, Math.floor(selectionStart)), body.length)
      : body.length;
  const end =
    typeof selectionEnd === "number" && Number.isFinite(selectionEnd)
      ? Math.min(Math.max(start, Math.floor(selectionEnd)), body.length)
      : start;

  const before = body.slice(0, start);
  const after = body.slice(end);
  let insertText = snippet;

  if (options?.ensureNewlines) {
    const needLeading = resolveBoundaryNewlines(
      before,
      before.endsWith("\n\n"),
      before.endsWith("\n"),
    );
    const needTrailing = resolveBoundaryNewlines(
      after,
      after.startsWith("\n\n"),
      after.startsWith("\n"),
    );
    insertText = `${needLeading}${snippet}${needTrailing}`;
  }

  const nextBody = `${before}${insertText}${after}`;
  const cursor = before.length + insertText.length;
  return { body: nextBody, cursor };
}
