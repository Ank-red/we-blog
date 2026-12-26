import {
  buildArticleMarkdown,
  escapeYamlString,
  extractExtraFrontmatter,
  parseArticleMarkdown,
  stripLeadingFrontmatterIfValid,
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
};
function stripMarkdownSyntax(markdown) {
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
export function extractExcerpt(markdown, maxLength = 140) {
  if (maxLength <= 0) return "";
  const plain = stripMarkdownSyntax(markdown);
  if (!plain) return "";
  const chars = Array.from(plain);
  if (chars.length <= maxLength) {
    return plain;
  }
  return `${chars.slice(0, maxLength).join("").trimEnd()}…`;
}
export function estimateReadingTimeMinutes(markdown) {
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
function resolveBoundaryNewlines(text, hasDoubleBreak, hasSingleBreak) {
  if (text.length === 0 || hasDoubleBreak) {
    return "";
  }
  return hasSingleBreak
    ? `
`
    : `

`;
}
export function insertMarkdownAtCursor(body, snippet, options) {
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
      before.endsWith(`

`),
      before.endsWith(`
`),
    );
    const needTrailing = resolveBoundaryNewlines(
      after,
      after.startsWith(`

`),
      after.startsWith(`
`),
    );
    insertText = `${needLeading}${snippet}${needTrailing}`;
  }
  const nextBody = `${before}${insertText}${after}`;
  const cursor = before.length + insertText.length;
  return { body: nextBody, cursor };
}
