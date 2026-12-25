function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
function isSafeLocalPreviewAssetUrl(url) {
  if (url.startsWith("blob:")) {
    return true;
  }
  return /^data:image\/(?:png|jpeg|jpg|gif|webp|avif);base64,[A-Za-z0-9+/=]+$/i.test(
    url,
  );
}
export function sanitizeHrefUrl(rawUrl, options) {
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
export function sanitizeImageUrl(rawUrl) {
  const safe = sanitizeHrefUrl(rawUrl, { allowMailto: false });
  if (!safe || safe.startsWith("#")) {
    return null;
  }
  return safe;
}
export function sanitizePreviewUrl(rawUrl) {
  return sanitizeHrefUrl(rawUrl, { allowMailto: true });
}
function decodeHtmlEntities(raw) {
  return raw
    .replace(/&#x([0-9a-fA-F]+);?/gi, (_m, hex) => {
      const cp = Number.parseInt(hex, 16);
      if (!Number.isFinite(cp) || cp <= 0 || cp > 1114111) return "";
      if (cp >= 55296 && cp <= 57343) return "";
      return String.fromCodePoint(cp);
    })
    .replace(/&#([0-9]+);?/g, (_m, dec) => {
      const cp = Number.parseInt(dec, 10);
      if (!Number.isFinite(cp) || cp <= 0 || cp > 1114111) return "";
      if (cp >= 55296 && cp <= 57343) return "";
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
            return `
`;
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
const TAG_ALLOWED_ATTRS = {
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
function sanitizeSrcsetValue(raw) {
  const parts = raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const safeParts = [];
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
function findTagEndIndex(input, startIdx) {
  let idx = startIdx;
  let quote = null;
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
function stripDangerousHtmlBlocks(input) {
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
function applySanitizedAttribute(tagName, rawName, decodedVal, attrMap) {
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
function sanitizeHtmlTagAttributes(tagName, rawAttrs) {
  const allowedForTag = TAG_ALLOWED_ATTRS[tagName];
  const attrMap = new Map();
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
  const serialized = [];
  for (const [name, val] of attrMap.entries()) {
    if ((name === "open" || name === "reversed") && val === "") {
      serialized.push(name);
    } else {
      serialized.push(`${name}="${escapeHtml(val)}"`);
    }
  }
  return {
    attrs: serialized.length > 0 ? ` ${serialized.join(" ")}` : "",
  };
}
export function sanitizeArticleHtml(rawHtml) {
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
    let gt = lt + 1;
    let quote = null;
    let foundClose = false;
    while (gt < working.length) {
      const ch = working[gt];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ">") {
        foundClose = true;
        break;
      }
      gt += 1;
    }
    if (!foundClose) {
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
    if (dropTag) {
      continue;
    }
    output += `<${tagName}${attrs}>`;
  }
  return output;
}
function applyInlineEmphasis(text) {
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
function renderInlineMarkdown(raw, options) {
  const sanitizedRaw = raw.replace(/[\uE000\uE001]/g, "");
  const codeSlots = [];
  const withCodePlaceholders = sanitizedRaw.replace(
    /`([^`]+)`/g,
    (_match, code) => {
      const index = codeSlots.length;
      codeSlots.push(`<code>${escapeHtml(code)}</code>`);
      return `CODE${index}`;
    },
  );
  let escaped = escapeHtml(withCodePlaceholders);
  const tagSlots = [];
  escaped = escaped.replace(
    /!\[([^\]]*)\]\(((?:[^()\s]|\([^()]*\))+)\)/g,
    (_match, alt, rawUrl) => {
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
      return `TAG${index}`;
    },
  );
  escaped = escaped.replace(
    /\[([^\]]+)\]\(((?:[^()\s]|\([^()]*\))+)\)/g,
    (_match, label, rawUrl) => {
      const unescapedUrl = rawUrl.replace(/&amp;/g, "&");
      const safeUrl = sanitizePreviewUrl(unescapedUrl);
      if (!safeUrl) {
        return label;
      }
      const index = tagSlots.length;
      tagSlots.push(
        `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${applyInlineEmphasis(label)}</a>`,
      );
      return `TAG${index}`;
    },
  );
  escaped = applyInlineEmphasis(escaped);
  escaped = escaped.replace(/\uE000TAG(\d+)\uE001/g, (_match, idx) => {
    return tagSlots[Number(idx)] ?? "";
  });
  return escaped.replace(/\uE000CODE(\d+)\uE001/g, (_match, idx) => {
    return codeSlots[Number(idx)] ?? "";
  });
}
export function renderSafeMarkdownPreview(markdown, options) {
  const normalized = markdown
    .replace(
      /\r\n?/g,
      `
`,
    )
    .trim();
  if (!normalized) return "";
  const lines = normalized.split(`
`);
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();
    if (!trimmed) {
      i += 1;
      continue;
    }
    if (trimmed.startsWith("```")) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i]?.trim().startsWith("```")) {
        codeLines.push(lines[i] ?? "");
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push(
        `<pre><code>${escapeHtml(
          codeLines.join(`
`),
        )}</code></pre>`,
      );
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
      const quoteLines = [];
      while (i < lines.length && /^>\s?/.test((lines[i] ?? "").trim())) {
        quoteLines.push((lines[i] ?? "").trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push(
        `<blockquote><p>${quoteLines.map((q) => renderInlineMarkdown(q, options)).join("<br>")}</p></blockquote>`,
      );
      continue;
    }
    if (/^[-*+]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*+]\s+/.test((lines[i] ?? "").trim())) {
        items.push((lines[i] ?? "").trim().replace(/^[-*+]\s+/, ""));
        i += 1;
      }
      blocks.push(
        `<ul>${items.map((item) => `<li>${renderInlineMarkdown(item, options)}</li>`).join("")}</ul>`,
      );
      continue;
    }
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? "").trim())) {
        items.push((lines[i] ?? "").trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push(
        `<ol>${items.map((item) => `<li>${renderInlineMarkdown(item, options)}</li>`).join("")}</ol>`,
      );
      continue;
    }
    const paragraphLines = [];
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
      `<p>${paragraphLines.map((p) => renderInlineMarkdown(p, options)).join("<br>")}</p>`,
    );
  }
  return blocks.join(`
`);
}
