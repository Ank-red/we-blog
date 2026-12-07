import type {
  WeBlogArticleData,
  WeBlogParsedArticle,
  WeBlogPublishInput,
} from "./types.ts";

/**
 * YAML ダブルクォート文字列として安全にエスケープする
 */
export function escapeYamlString(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n")
    .replace(/\t/g, "\\t");
}

/**
 * YAML ダブルクォート内のエスケープシーケンスを復元する
 */
export function unescapeYamlString(value: string): string {
  let result = "";
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (ch !== "\\" || i + 1 >= value.length) {
      result += ch ?? "";
      continue;
    }
    const next = value[i + 1];
    i += 1;
    switch (next) {
      case "\\":
        result += "\\";
        break;
      case '"':
        result += '"';
        break;
      case "n":
        result += "\n";
        break;
      case "r":
        result += "\r";
        break;
      case "t":
        result += "\t";
        break;
      default:
        result += next ?? "";
        break;
    }
  }
  return result;
}

/**
 * タグ配列から空白・重複を除去して正規化する
 */
function normalizeTags(tags: readonly string[] | undefined): string[] {
  if (!tags || tags.length === 0) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const cleaned = raw.trim();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
  }
  return result;
}

/**
 * YAML の単一スカラー値をパースする
 */
function parseYamlScalar(raw: string): string | boolean {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return unescapeYamlString(trimmed.slice(1, -1));
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  return trimmed;
}

/**
 * YAML のフロースタイル配列（例: `["a", "b, c"]`）を文字列配列へパースする
 */
function parseFlowArray(raw: string): string[] {
  const inner = raw.trim().slice(1, -1).trim();
  if (!inner) return [];

  const items: string[] = [];
  let current = "";
  let quote: '"' | "'" | null = null;
  let escaped = false;

  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i] ?? "";
    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }
    if (quote === '"' && ch === "\\") {
      current += ch;
      escaped = true;
      continue;
    }
    if (quote) {
      current += ch;
      if (ch === quote) {
        if (quote === "'" && inner[i + 1] === "'") {
          current += "'";
          i += 1;
        } else {
          quote = null;
        }
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === ",") {
      const value = String(parseYamlScalar(current)).trim();
      if (value) items.push(value);
      current = "";
      continue;
    }
    current += ch;
  }

  const tail = String(parseYamlScalar(current)).trim();
  if (tail) items.push(tail);
  return items;
}

/**
 * frontmatter 付き Markdown 記事文字列をパースし、メタデータと本文に分離する
 */
export function parseArticleMarkdown(raw: string): WeBlogParsedArticle {
  const normalized = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");

  if (!normalized.startsWith("---\n") && normalized !== "---") {
    return { data: {}, body: normalized };
  }

  const lines = normalized.split("\n");
  let closingIndex = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i]?.trim() === "---") {
      closingIndex = i;
      break;
    }
  }

  if (closingIndex === -1) {
    return { data: {}, body: normalized };
  }

  const frontmatterLines = lines.slice(1, closingIndex);
  const bodyLines = lines.slice(closingIndex + 1);
  const data: WeBlogArticleData = {};

  let currentArrayKey: string | null = null;

  for (const line of frontmatterLines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    if (currentArrayKey && /^\s*-\s+/.test(line)) {
      const itemRaw = line.replace(/^\s*-\s+/, "");
      const value = String(parseYamlScalar(itemRaw)).trim();
      const existing = data[currentArrayKey];
      const list = Array.isArray(existing) ? existing : [];
      if (value) {
        list.push(value);
      }
      data[currentArrayKey] = list;
      continue;
    }

    currentArrayKey = null;
    const colonIndex = line.indexOf(":");
    if (colonIndex <= 0) continue;

    const key = line.slice(0, colonIndex).trim();
    const rawValue = line.slice(colonIndex + 1).trim();
    if (!key) continue;

    if (rawValue === "") {
      currentArrayKey = key;
      data[key] = [];
      continue;
    }

    if (rawValue.startsWith("[") && rawValue.endsWith("]")) {
      data[key] = parseFlowArray(rawValue);
      continue;
    }

    const parsed = parseYamlScalar(rawValue);
    if (key === "draft") {
      data.draft =
        typeof parsed === "boolean" ? parsed : parsed.toLowerCase() === "true";
    } else if (key === "tags") {
      const tagStr = String(parsed).trim();
      data.tags = tagStr ? [tagStr] : [];
    } else {
      data[key] = parsed;
    }
  }

  if (Array.isArray(data.tags)) {
    data.tags = normalizeTags(data.tags.map((item) => String(item)));
  }

  const body = bodyLines.join("\n").replace(/^\n+/, "");
  return { data, body };
}

/**
 * frontmatter 付きの Markdown 記事文字列を組み立てる
 */
export function buildArticleMarkdown(input: WeBlogPublishInput): string {
  const lines: string[] = [
    "---",
    `title: "${escapeYamlString(input.title.trim())}"`,
    `date: "${escapeYamlString(input.date.trim())}"`,
  ];

  const description = input.description?.trim();
  if (description) {
    lines.push(`description: "${escapeYamlString(description)}"`);
  }

  const updatedAt = input.updatedAt?.trim();
  if (updatedAt) {
    lines.push(`updatedAt: "${escapeYamlString(updatedAt)}"`);
  }

  const category = input.category?.trim();
  if (category) {
    lines.push(`category: "${escapeYamlString(category)}"`);
  }

  const tags = normalizeTags(input.tags);
  if (tags.length > 0) {
    lines.push("tags:");
    for (const tag of tags) {
      lines.push(`  - "${escapeYamlString(tag)}"`);
    }
  }

  if (typeof input.draft === "boolean") {
    lines.push(`draft: ${input.draft ? "true" : "false"}`);
  }

  const cover = input.cover?.trim();
  if (cover) {
    lines.push(`cover: "${escapeYamlString(cover)}"`);
  }

  const author = input.author?.trim();
  if (author) {
    lines.push(`author: "${escapeYamlString(author)}"`);
  }

  lines.push("---");

  const body = input.body.replace(/\r\n?/g, "\n").trimEnd();
  return `${lines.join("\n")}\n\n${body}\n`;
}

/**
 * Markdown 記法を除去したプレーンテキストへ変換する
 */
function stripMarkdownSyntax(markdown: string): string {
  const { body } = parseArticleMarkdown(markdown);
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

/**
 * HTML 特殊文字をエスケープする
 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * XSS 防止のため安全な URL スキームのみを許可する
 */
function sanitizePreviewUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // 制御文字・空白を除去してスキームを検証
  const normalized = trimmed.replace(/[\u0000-\u001f\u007f\s]+/g, "");
  if (
    normalized.startsWith("/") ||
    normalized.startsWith("./") ||
    normalized.startsWith("../") ||
    normalized.startsWith("#")
  ) {
    return trimmed;
  }

  const lower = normalized.toLowerCase();
  if (
    lower.startsWith("https://") ||
    lower.startsWith("http://") ||
    lower.startsWith("mailto:")
  ) {
    return trimmed;
  }
  return null;
}

/**
 * 1 行分のインライン Markdown を XSS 安全な HTML へ変換する
 */
function renderInlineMarkdown(raw: string): string {
  const codeSlots: string[] = [];
  const withCodePlaceholders = raw.replace(
    /`([^`]+)`/g,
    (_match, code: string) => {
      const index = codeSlots.length;
      codeSlots.push(`<code>${escapeHtml(code)}</code>`);
      return `\uE000CODE${index}\uE001`;
    },
  );

  let escaped = escapeHtml(withCodePlaceholders);

  // 画像 ![alt](url)（URL 内の 1 段ネスト括弧にも対応）
  escaped = escaped.replace(
    /!\[([^\]]*)\]\(((?:[^()\s]|\([^()]*\))+)\)/g,
    (_match, alt: string, rawUrl: string) => {
      const unescapedUrl = rawUrl.replace(/&amp;/g, "&");
      const safeUrl = sanitizePreviewUrl(unescapedUrl);
      if (!safeUrl) {
        return alt;
      }
      return `<img src="${escapeHtml(safeUrl)}" alt="${alt}" loading="lazy">`;
    },
  );

  // リンク [label](url)（URL 内の 1 段ネスト括弧にも対応）
  escaped = escaped.replace(
    /\[([^\]]+)\]\(((?:[^()\s]|\([^()]*\))+)\)/g,
    (_match, label: string, rawUrl: string) => {
      const unescapedUrl = rawUrl.replace(/&amp;/g, "&");
      const safeUrl = sanitizePreviewUrl(unescapedUrl);
      if (!safeUrl) {
        return label;
      }
      return `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    },
  );

  // 打ち消し線・太字・斜体
  escaped = escaped.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  escaped = escaped.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  escaped = escaped.replace(/__([^_]+)__/g, "<strong>$1</strong>");
  escaped = escaped.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, "$1<em>$2</em>");

  return escaped.replace(/\uE000CODE(\d+)\uE001/g, (_match, idx: string) => {
    return codeSlots[Number(idx)] ?? "";
  });
}

/**
 * CMS プレビュー用の軽量かつ XSS 安全な Markdown → HTML 変換を行う
 * （生 HTML はエスケープし、許可タグのみを構築する）
 */
export function renderSafeMarkdownPreview(markdown: string): string {
  const normalized = markdown.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return "";

  const lines = normalized.split("\n");
  const blocks: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // フェンスコードブロック
    if (trimmed.startsWith("```")) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i]?.trim().startsWith("```")) {
        codeLines.push(lines[i] ?? "");
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push(
        `<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`,
      );
      continue;
    }

    // 見出し
    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1]?.length ?? 1;
      const content = headingMatch[2] ?? "";
      blocks.push(`<h${level}>${renderInlineMarkdown(content)}</h${level}>`);
      i += 1;
      continue;
    }

    // 水平線
    if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
      blocks.push("<hr>");
      i += 1;
      continue;
    }

    // 引用ブロック
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test((lines[i] ?? "").trim())) {
        quoteLines.push((lines[i] ?? "").trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push(
        `<blockquote><p>${quoteLines.map(renderInlineMarkdown).join("<br>")}</p></blockquote>`,
      );
      continue;
    }

    // 箇条書きリスト
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test((lines[i] ?? "").trim())) {
        items.push((lines[i] ?? "").trim().replace(/^[-*+]\s+/, ""));
        i += 1;
      }
      blocks.push(
        `<ul>${items.map((item) => `<li>${renderInlineMarkdown(item)}</li>`).join("")}</ul>`,
      );
      continue;
    }

    // 番号付きリスト
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? "").trim())) {
        items.push((lines[i] ?? "").trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push(
        `<ol>${items.map((item) => `<li>${renderInlineMarkdown(item)}</li>`).join("")}</ol>`,
      );
      continue;
    }

    // 通常段落
    const paragraphLines: string[] = [];
    while (i < lines.length) {
      const current = lines[i] ?? "";
      const currentTrimmed = current.trim();
      if (
        !currentTrimmed ||
        currentTrimmed.startsWith("```") ||
        /^(#{1,6})\s+/.test(currentTrimmed) ||
        /^(?:---+|\*\*\*+|___+)$/.test(currentTrimmed) ||
        /^>\s?/.test(currentTrimmed) ||
        /^[-*+]\s+/.test(currentTrimmed) ||
        /^\d+\.\s+/.test(currentTrimmed)
      ) {
        break;
      }
      paragraphLines.push(currentTrimmed);
      i += 1;
    }
    blocks.push(
      `<p>${paragraphLines.map(renderInlineMarkdown).join("<br>")}</p>`,
    );
  }

  return blocks.join("\n");
}
