/**
 * URL / HTML サニタイザおよび XSS 安全な Markdown プレビューレンダラ
 */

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

/** 安全なローカル下書き画像プレビュー用 URL かを判定する（SVG は XSS 防止のため除外） */
function isSafeLocalPreviewAssetUrl(url: string): boolean {
  if (url.startsWith("blob:")) {
    return true;
  }
  return /^data:image\/(?:png|jpeg|jpg|gif|webp|avif);base64,[A-Za-z0-9+/=]+$/i.test(
    url,
  );
}

/**
 * XSS 防止のため安全なリンク URL スキームのみを許可する
 * （プロトコル相対 URL `//evil.com`・バックスラッシュ・`javascript:`・`vbscript:`・`data:` はすべて遮断）
 */
export function sanitizeHrefUrl(
  rawUrl: string | undefined,
  options?: { allowMailto?: boolean },
): string | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/[\u0000-\u001f\u007f<>"]/.test(trimmed)) return null;

  const normalized = trimmed.replace(/\s+/g, "");
  if (
    normalized.startsWith("//") ||
    normalized.startsWith("/\\") ||
    normalized.startsWith("\\")
  ) {
    return null;
  }

  if (
    normalized.startsWith("/") ||
    normalized.startsWith("./") ||
    normalized.startsWith("../") ||
    normalized.startsWith("#")
  ) {
    return trimmed;
  }

  const lower = normalized.toLowerCase();
  if (lower.startsWith("https://") || lower.startsWith("http://")) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return trimmed;
      }
      return null;
    } catch {
      return null;
    }
  }

  if (options?.allowMailto && lower.startsWith("mailto:")) {
    return lower.length > "mailto:".length ? trimmed : null;
  }

  return null;
}

/**
 * XSS 防止のため安全な画像 URL（相対パスまたは `http:` / `https:`）のみを許可する
 * （`mailto:`・`#fragment`・`//`・`javascript:`・`vbscript:`・`data:` をすべて遮断）
 */
export function sanitizeImageUrl(rawUrl: string | undefined): string | null {
  const safe = sanitizeHrefUrl(rawUrl, { allowMailto: false });
  if (!safe || safe.startsWith("#")) {
    return null;
  }
  return safe;
}

/**
 * XSS 防止のため安全な URL スキームのみを許可する
 * （プロトコル相対 URL `//evil.com`、`javascript:`、`vbscript:`、`data:` はすべて遮断）
 */
export function sanitizePreviewUrl(rawUrl: string): string | null {
  return sanitizeHrefUrl(rawUrl, { allowMailto: true });
}

/** URL スキーム検査用に HTML 文字参照をデコードする */
function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&#x([0-9a-fA-F]+);?/gi, (_m, hex: string) => {
      const cp = Number.parseInt(hex, 16);
      if (!Number.isFinite(cp) || cp <= 0 || cp > 0x10ffff) return "";
      if (cp >= 0xd800 && cp <= 0xdfff) return "";
      return String.fromCodePoint(cp);
    })
    .replace(/&#([0-9]+);?/g, (_m, dec: string) => {
      const cp = Number.parseInt(dec, 10);
      if (!Number.isFinite(cp) || cp <= 0 || cp > 0x10ffff) return "";
      if (cp >= 0xd800 && cp <= 0xdfff) return "";
      return String.fromCodePoint(cp);
    })
    .replace(
      /&(?:amp|lt|gt|quot|apos|colon|tab|newline|sol|bsol);/gi,
      (ent) => {
        switch (ent.toLowerCase()) {
          case "&amp;":
            return "&";
          case "&lt;":
            return "<";
          case "&gt;":
            return ">";
          case "&quot;":
            return '"';
          case "&apos;":
            return "'";
          case "&colon;":
            return ":";
          case "&tab;":
            return "\t";
          case "&newline;":
            return "\n";
          case "&sol;":
            return "/";
          case "&bsol;":
            return "\\";
          default:
            return ent;
        }
      },
    );
}

const STRIP_CONTENT_HTML_TAGS = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "applet",
  "noscript",
  "template",
  "svg",
  "math",
  "form",
  "textarea",
  "select",
  "button",
  "title",
  "head",
  "frameset",
]);

const ALLOWED_ARTICLE_HTML_TAGS = new Set([
  "p",
  "br",
  "hr",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "blockquote",
  "pre",
  "code",
  "ul",
  "ol",
  "li",
  "dl",
  "dt",
  "dd",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "del",
  "ins",
  "mark",
  "small",
  "sub",
  "sup",
  "kbd",
  "samp",
  "var",
  "abbr",
  "cite",
  "q",
  "time",
  "span",
  "div",
  "section",
  "article",
  "aside",
  "details",
  "summary",
  "figure",
  "figcaption",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "caption",
  "colgroup",
  "col",
  "a",
  "img",
  "picture",
  "source",
]);

const VOID_HTML_TAGS = new Set(["br", "hr", "img", "col", "source"]);

const GLOBAL_ALLOWED_ATTRS = new Set([
  "id",
  "class",
  "title",
  "lang",
  "dir",
  "role",
  "aria-label",
  "aria-hidden",
  "aria-describedby",
]);

const TAG_ALLOWED_ATTRS: Readonly<Record<string, ReadonlySet<string>>> = {
  a: new Set(["href", "target", "rel", "hreflang"]),
  img: new Set([
    "src",
    "srcset",
    "sizes",
    "alt",
    "width",
    "height",
    "loading",
    "decoding",
  ]),
  source: new Set(["src", "srcset", "sizes", "type", "media"]),
  time: new Set(["datetime"]),
  th: new Set(["colspan", "rowspan", "scope", "headers"]),
  td: new Set(["colspan", "rowspan", "headers"]),
  ol: new Set(["start", "reversed", "type"]),
  details: new Set(["open"]),
  col: new Set(["span"]),
  colgroup: new Set(["span"]),
};

/** `srcset` 属性の各候補 URL を検証して安全な候補のみ返す */
function sanitizeSrcsetValue(raw: string): string | null {
  const parts = raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const safeParts: string[] = [];
  for (const part of parts) {
    const tokens = part.split(/\s+/);
    const urlPart = tokens[0] ?? "";
    const safeUrl = sanitizeImageUrl(urlPart);
    if (!safeUrl) continue;
    const descriptor = tokens.slice(1).join(" ");
    if (descriptor && !/^(?:\d+(?:\.\d+)?[wx])$/i.test(descriptor)) {
      continue;
    }
    safeParts.push(descriptor ? `${safeUrl} ${descriptor}` : safeUrl);
  }
  return safeParts.length > 0 ? safeParts.join(", ") : null;
}

function findTagEndIndex(
  input: string,
  startIdx: number,
): { nextIndex: number; selfClosing: boolean } {
  let idx = startIdx;
  let quote: '"' | "'" | null = null;
  while (idx < input.length) {
    const ch = input[idx];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ">") {
      return { nextIndex: idx + 1, selfClosing: input[idx - 1] === "/" };
    }
    idx += 1;
  }
  return { nextIndex: idx, selfClosing: false };
}

/** 危険なブロック要素（`<script>`, `<style>`, `<iframe>`, `<svg>` 等）を中身ごと除去する */
function stripDangerousHtmlBlocks(input: string): string {
  let current = input;
  const openPattern =
    /<(script|style|iframe|object|embed|applet|noscript|template|svg|math|form|textarea|select|button|title|head|frameset)\b/gi;

  for (let pass = 0; pass < 8; pass += 1) {
    const before = current;
    let result = "";
    let cursor = 0;
    openPattern.lastIndex = 0;
    let match = openPattern.exec(current);

    while (match !== null) {
      result += current.slice(cursor, match.index);
      const tagName = (match[1] ?? "").toLowerCase();
      const closeTagIdx = findTagEndIndex(current, openPattern.lastIndex);
      const selfClosing = closeTagIdx.selfClosing;
      let idx = closeTagIdx.nextIndex;

      if (!selfClosing && STRIP_CONTENT_HTML_TAGS.has(tagName)) {
        const closePattern = new RegExp(`</${tagName}\\s*>`, "gi");
        closePattern.lastIndex = idx;
        const closeMatch = closePattern.exec(current);
        idx = closeMatch
          ? closeMatch.index + closeMatch[0].length
          : current.length;
      }

      cursor = idx;
      openPattern.lastIndex = idx;
      match = openPattern.exec(current);
    }

    result += current.slice(cursor);
    current = result;
    if (current === before) break;
  }

  return current;
}

const FORBIDDEN_RAW_ATTR_NAMES = new Set([
  "style",
  "srcdoc",
  "formaction",
  "xmlns",
]);

function applySanitizedAttribute(
  tagName: string,
  rawName: string,
  decodedVal: string,
  attrMap: Map<string, string>,
): "ok" | "drop-tag" {
  if (tagName === "a" && rawName === "href") {
    const safeHref = sanitizeHrefUrl(decodedVal, { allowMailto: true });
    if (safeHref) attrMap.set("href", safeHref);
    return "ok";
  }
  if (tagName === "a" && rawName === "target") {
    const lowerTarget = decodedVal.trim().toLowerCase();
    if (lowerTarget === "_blank" || lowerTarget === "_self") {
      attrMap.set("target", lowerTarget);
    }
    return "ok";
  }
  if ((tagName === "img" || tagName === "source") && rawName === "src") {
    const safeSrc = sanitizeImageUrl(decodedVal);
    if (safeSrc) attrMap.set("src", safeSrc);
    else if (tagName === "img") return "drop-tag";
    return "ok";
  }
  if ((tagName === "img" || tagName === "source") && rawName === "srcset") {
    const safeSrcset = sanitizeSrcsetValue(decodedVal);
    if (safeSrcset) attrMap.set("srcset", safeSrcset);
    return "ok";
  }
  if (rawName === "open" || rawName === "reversed") {
    attrMap.set(rawName, "");
    return "ok";
  }
  attrMap.set(rawName, decodedVal);
  return "ok";
}

function ensureBlankTargetSafeRel(attrMap: Map<string, string>): void {
  const tokens = new Set(
    (attrMap.get("rel") ?? "")
      .split(/\s+/)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean),
  );
  tokens.add("noopener");
  tokens.add("noreferrer");
  attrMap.set("rel", Array.from(tokens).join(" "));
}

function serializeSanitizedAttributes(attrMap: Map<string, string>): string {
  const serialized: string[] = [];
  for (const [name, val] of attrMap.entries()) {
    if ((name === "open" || name === "reversed") && val === "") {
      serialized.push(name);
    } else {
      serialized.push(`${name}="${escapeHtml(val)}"`);
    }
  }
  return serialized.length > 0 ? ` ${serialized.join(" ")}` : "";
}

/** HTML 開始タグの属性文字列を解析して安全な属性のみ再構築する */
function sanitizeHtmlTagAttributes(
  tagName: string,
  rawAttrs: string,
): { attrs: string; dropTag?: boolean } {
  const allowedForTag = TAG_ALLOWED_ATTRS[tagName];
  const attrMap = new Map<string, string>();
  const attrPattern =
    /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

  let match = attrPattern.exec(rawAttrs);
  while (match !== null) {
    const rawName = (match[1] ?? "").toLowerCase();
    const rawVal = match[2] ?? match[3] ?? match[4] ?? "";
    match = attrPattern.exec(rawAttrs);

    if (
      !rawName ||
      rawName.startsWith("on") ||
      FORBIDDEN_RAW_ATTR_NAMES.has(rawName) ||
      rawName.startsWith("xlink:")
    ) {
      continue;
    }

    const isAllowed =
      GLOBAL_ALLOWED_ATTRS.has(rawName) || Boolean(allowedForTag?.has(rawName));
    if (!isAllowed) continue;

    const decodedVal = decodeHtmlEntities(rawVal).replace(
      /[\u0000-\u001f\u007f]/g,
      "",
    );
    if (
      applySanitizedAttribute(tagName, rawName, decodedVal, attrMap) ===
      "drop-tag"
    ) {
      return { attrs: "", dropTag: true };
    }
  }

  if (tagName === "img" && !attrMap.has("src") && !attrMap.has("srcset")) {
    return { attrs: "", dropTag: true };
  }

  if (tagName === "a" && attrMap.get("target") === "_blank") {
    ensureBlankTargetSafeRel(attrMap);
  }

  return {
    attrs: serializeSanitizedAttributes(attrMap),
  };
}

function findHtmlTagCloseIndex(working: string, startAfterLt: number): number {
  let gt = startAfterLt;
  let quote: '"' | "'" | null = null;
  while (gt < working.length) {
    const ch = working[gt];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ">") {
      return gt;
    }
    gt += 1;
  }
  return -1;
}

/**
 * 外部から渡された記事本文 HTML（`bodyHtml` 等）から危険タグ・イベント属性・危険スキームを完全除去する
 */
export function sanitizeArticleHtml(rawHtml: string | undefined): string {
  if (!rawHtml || typeof rawHtml !== "string") return "";

  let working = rawHtml.replace(/\0/g, "");
  working = working.replace(/<!--[\s\S]*?(?:-->|$)/g, "");
  working = stripDangerousHtmlBlocks(working);

  let output = "";
  let i = 0;
  while (i < working.length) {
    const lt = working.indexOf("<", i);
    if (lt === -1) {
      output += working.slice(i);
      break;
    }
    output += working.slice(i, lt);

    const gt = findHtmlTagCloseIndex(working, lt + 1);
    if (gt === -1) {
      output += "&lt;";
      i = lt + 1;
      continue;
    }

    const token = working.slice(lt + 1, gt).trim();
    i = gt + 1;

    if (!token) continue;
    const isClosing = token.startsWith("/");
    const body = isClosing ? token.slice(1).trim() : token;
    const nameMatch = /^([a-zA-Z][a-zA-Z0-9-]*)/.exec(body);
    if (!nameMatch?.[1]) {
      continue;
    }
    const tagName = nameMatch[1].toLowerCase();
    if (!ALLOWED_ARTICLE_HTML_TAGS.has(tagName)) {
      continue;
    }

    if (isClosing) {
      if (!VOID_HTML_TAGS.has(tagName)) {
        output += `</${tagName}>`;
      }
      continue;
    }

    let rawAttrs = body.slice(nameMatch[1].length).trim();
    if (rawAttrs.endsWith("/")) {
      rawAttrs = rawAttrs.slice(0, -1).trim();
    }
    const { attrs, dropTag } = sanitizeHtmlTagAttributes(tagName, rawAttrs);
    if (!dropTag) {
      output += `<${tagName}${attrs}>`;
    }
  }

  return output;
}

/** プレビューレンダリング時の追加オプション */
export interface RenderPreviewOptions {
  /** ローカル下書き画像の仮パスから安全データ URL への置換マップ */
  localAssetUrls?: Readonly<Record<string, string>>;
}

/** テキストへインライン強調（打ち消し線・太字・斜体）を適用する */
function applyInlineEmphasis(text: string): string {
  let formatted = text;
  formatted = formatted.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  formatted = formatted.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  formatted = formatted.replace(/__([^_]+)__/g, "<strong>$1</strong>");
  formatted = formatted.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, "$1<em>$2</em>");
  formatted = formatted.replace(
    /(?<![A-Za-z0-9_])_([^_\s][^_]*?[^_\s]|[^_\s])_(?![A-Za-z0-9_])/g,
    "<em>$1</em>",
  );
  return formatted;
}

/**
 * 1 行分のインライン Markdown を XSS 安全な HTML へ変換する
 */
function renderInlineMarkdown(
  raw: string,
  options?: RenderPreviewOptions,
): string {
  const sanitizedRaw = raw.replace(/[\uE000\uE001]/g, "");

  const codeSlots: string[] = [];
  const withCodePlaceholders = sanitizedRaw.replace(
    /`([^`]+)`/g,
    (_match, code: string) => {
      const index = codeSlots.length;
      codeSlots.push(`<code>${escapeHtml(code)}</code>`);
      return `\uE000CODE${index}\uE001`;
    },
  );

  let escaped = escapeHtml(withCodePlaceholders);
  const tagSlots: string[] = [];

  escaped = escaped.replace(
    /!\[([^\]]*)\]\(((?:[^()\s]|\([^()]*\))+)\)/g,
    (_match, alt: string, rawUrl: string) => {
      const unescapedUrl = rawUrl.replace(/&amp;/g, "&");
      const safeUrl = sanitizeImageUrl(unescapedUrl);
      if (!safeUrl) {
        return alt;
      }
      const mappedLocal = options?.localAssetUrls?.[safeUrl];
      const resolvedSrc =
        mappedLocal && isSafeLocalPreviewAssetUrl(mappedLocal)
          ? mappedLocal
          : safeUrl;
      const index = tagSlots.length;
      tagSlots.push(
        `<img src="${escapeHtml(resolvedSrc)}" alt="${alt}" loading="lazy">`,
      );
      return `\uE000TAG${index}\uE001`;
    },
  );

  escaped = escaped.replace(
    /\[([^\]]+)\]\(((?:[^()\s]|\([^()]*\))+)\)/g,
    (_match, label: string, rawUrl: string) => {
      const unescapedUrl = rawUrl.replace(/&amp;/g, "&");
      const safeUrl = sanitizePreviewUrl(unescapedUrl);
      if (!safeUrl) {
        return label;
      }
      const index = tagSlots.length;
      tagSlots.push(
        `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${applyInlineEmphasis(label)}</a>`,
      );
      return `\uE000TAG${index}\uE001`;
    },
  );

  escaped = applyInlineEmphasis(escaped);

  escaped = escaped.replace(/\uE000TAG(\d+)\uE001/g, (_match, idx: string) => {
    return tagSlots[Number(idx)] ?? "";
  });

  return escaped.replace(/\uE000CODE(\d+)\uE001/g, (_match, idx: string) => {
    return codeSlots[Number(idx)] ?? "";
  });
}

function isMarkdownSpecialBlockStart(trimmed: string): boolean {
  return (
    !trimmed ||
    trimmed.startsWith("```") ||
    /^(#{1,6})\s+/.test(trimmed) ||
    /^(?:---+|\*\*\*+|___+)$/.test(trimmed) ||
    /^>\s?/.test(trimmed) ||
    /^[-*+]\s+/.test(trimmed) ||
    /^\d+\.\s+/.test(trimmed)
  );
}

function consumePrefixedLines(
  lines: readonly string[],
  startIndex: number,
  prefixPattern: RegExp,
): { items: string[]; nextIndex: number } {
  const items: string[] = [];
  let i = startIndex;
  while (i < lines.length && prefixPattern.test((lines[i] ?? "").trim())) {
    items.push((lines[i] ?? "").trim().replace(prefixPattern, ""));
    i += 1;
  }
  return { items, nextIndex: i };
}

function consumeFencedCodeLines(
  lines: readonly string[],
  startAfterFence: number,
): { html: string; nextIndex: number } {
  const codeLines: string[] = [];
  let i = startAfterFence;
  while (i < lines.length && !lines[i]?.trim().startsWith("```")) {
    codeLines.push(lines[i] ?? "");
    i += 1;
  }
  if (i < lines.length) i += 1;
  return {
    html: `<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`,
    nextIndex: i,
  };
}

/**
 * CMS プレビュー用の軽量かつ XSS 安全な Markdown → HTML 変換を行う
 * （生 HTML はエスケープし、許可タグのみを構築する）
 */
export function renderSafeMarkdownPreview(
  markdown: string,
  options?: RenderPreviewOptions,
): string {
  const normalized = markdown.replace(/\r\n?/g, "\n").trim();
  if (!normalized) return "";

  const lines = normalized.split("\n");
  const blocks: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = (lines[i] ?? "").trim();
    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith("```")) {
      const fenced = consumeFencedCodeLines(lines, i + 1);
      blocks.push(fenced.html);
      i = fenced.nextIndex;
      continue;
    }

    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1]?.length ?? 1;
      const content = headingMatch[2] ?? "";
      blocks.push(
        `<h${level}>${renderInlineMarkdown(content, options)}</h${level}>`,
      );
      i += 1;
      continue;
    }

    if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
      blocks.push("<hr>");
      i += 1;
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      const quoted = consumePrefixedLines(lines, i, /^>\s?/);
      blocks.push(
        `<blockquote><p>${quoted.items.map((q) => renderInlineMarkdown(q, options)).join("<br>")}</p></blockquote>`,
      );
      i = quoted.nextIndex;
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      const list = consumePrefixedLines(lines, i, /^[-*+]\s+/);
      blocks.push(
        `<ul>${list.items.map((item) => `<li>${renderInlineMarkdown(item, options)}</li>`).join("")}</ul>`,
      );
      i = list.nextIndex;
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const list = consumePrefixedLines(lines, i, /^\d+\.\s+/);
      blocks.push(
        `<ol>${list.items.map((item) => `<li>${renderInlineMarkdown(item, options)}</li>`).join("")}</ol>`,
      );
      i = list.nextIndex;
      continue;
    }

    const paragraphLines: string[] = [];
    while (
      i < lines.length &&
      !isMarkdownSpecialBlockStart((lines[i] ?? "").trim())
    ) {
      paragraphLines.push((lines[i] ?? "").trim());
      i += 1;
    }
    blocks.push(
      `<p>${paragraphLines.map((p) => renderInlineMarkdown(p, options)).join("<br>")}</p>`,
    );
  }

  return blocks.join("\n");
}
