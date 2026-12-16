export const WE_BLOG_STANDARD_FRONTMATTER_KEYS = [
  "title",
  "date",
  "description",
  "updatedAt",
  "category",
  "tags",
  "draft",
  "cover",
  "author",
];
const STANDARD_KEY_SET = new Set(WE_BLOG_STANDARD_FRONTMATTER_KEYS);
export function extractExtraFrontmatter(data) {
  const extra = {};
  for (const [key, value] of Object.entries(data)) {
    if (STANDARD_KEY_SET.has(key) || value === undefined) continue;
    extra[key] = structuredCloneSafe(value);
  }
  return extra;
}
function structuredCloneSafe(value) {
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return new Date(value.getTime());
  if (Array.isArray(value)) {
    return value.map((item) => structuredCloneSafe(item));
  }
  const copied = {};
  for (const [k, v] of Object.entries(value)) {
    if (v !== undefined) {
      copied[k] = structuredCloneSafe(v);
    }
  }
  return copied;
}
export function escapeYamlString(value) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n")
    .replace(/\t/g, "\\t");
}
export function unescapeYamlString(value) {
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
        result += `
`;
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
function normalizeTags(tags) {
  if (!tags || tags.length === 0) return [];
  const seen = new Set();
  const result = [];
  for (const raw of tags) {
    const cleaned = raw.trim();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
  }
  return result;
}
function stripInlineYamlComment(raw) {
  let quote = null;
  let escaped = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i] ?? "";
    if (escaped) {
      escaped = false;
      continue;
    }
    if (quote === '"' && ch === "\\") {
      escaped = true;
      continue;
    }
    if (quote) {
      if (ch === quote) {
        if (quote === "'" && raw[i + 1] === "'") {
          i += 1;
        } else {
          quote = null;
        }
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "#" && i > 0 && /\s/.test(raw[i - 1] ?? "")) {
      return raw.slice(0, i).trimEnd();
    }
  }
  return raw;
}
function parseYamlScalar(raw) {
  const trimmed = stripInlineYamlComment(raw).trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return unescapeYamlString(trimmed.slice(1, -1));
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed === "null" || trimmed === "~") return null;
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num)) return num;
  }
  return trimmed;
}
function splitFlowItems(inner) {
  const items = [];
  let current = "";
  let quote = null;
  let escaped = false;
  let bracketDepth = 0;
  let braceDepth = 0;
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
    if (ch === "[") {
      bracketDepth += 1;
      current += ch;
      continue;
    }
    if (ch === "]") {
      bracketDepth = Math.max(0, bracketDepth - 1);
      current += ch;
      continue;
    }
    if (ch === "{") {
      braceDepth += 1;
      current += ch;
      continue;
    }
    if (ch === "}") {
      braceDepth = Math.max(0, braceDepth - 1);
      current += ch;
      continue;
    }
    if (ch === "," && bracketDepth === 0 && braceDepth === 0) {
      if (current.trim()) items.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) items.push(current.trim());
  return items;
}
function parseInlineYamlValue(raw) {
  const cleaned = stripInlineYamlComment(raw).trim();
  if (cleaned.startsWith("[") && cleaned.endsWith("]")) {
    const inner = cleaned.slice(1, -1).trim();
    if (!inner) return [];
    return splitFlowItems(inner).map((item) => parseInlineYamlValue(item));
  }
  if (cleaned.startsWith("{") && cleaned.endsWith("}")) {
    const inner = cleaned.slice(1, -1).trim();
    if (!inner) return {};
    const obj = {};
    for (const pair of splitFlowItems(inner)) {
      const colonIdx = findYamlKeyColonIndex(pair);
      if (colonIdx <= 0) continue;
      const rawKey = pair.slice(0, colonIdx).trim();
      const key = String(parseYamlScalar(rawKey));
      const val = pair.slice(colonIdx + 1).trim();
      if (key) {
        obj[key] = parseInlineYamlValue(val);
      }
    }
    return obj;
  }
  return parseYamlScalar(cleaned);
}
function findYamlKeyColonIndex(line) {
  let quote = null;
  let escaped = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i] ?? "";
    if (escaped) {
      escaped = false;
      continue;
    }
    if (quote === '"' && ch === "\\") {
      escaped = true;
      continue;
    }
    if (quote) {
      if (ch === quote) {
        if (quote === "'" && line[i + 1] === "'") {
          i += 1;
        } else {
          quote = null;
        }
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === ":") {
      const next = line[i + 1];
      if (next === undefined || /\s/.test(next)) {
        return i;
      }
    }
  }
  return -1;
}
function countIndent(line) {
  const match = /^ */.exec(line);
  return match ? match[0].length : 0;
}
function findNextContentLine(lines, startIndex) {
  for (let i = startIndex; i < lines.length; i += 1) {
    const trimmed = (lines[i] ?? "").trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    return i;
  }
  return -1;
}
function parseBlockScalar(lines, startIndex, indicator, parentIndent) {
  const chompStrip = indicator.endsWith("-");
  const fold = indicator.startsWith(">");
  const collected = [];
  let blockIndent = null;
  let i = startIndex;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (line.trim() === "") {
      collected.push("");
      i += 1;
      continue;
    }
    const indent = countIndent(line);
    if (indent <= parentIndent) {
      break;
    }
    if (blockIndent === null) {
      blockIndent = indent;
    }
    collected.push(line.slice(Math.min(blockIndent, line.length)));
    i += 1;
  }
  while (collected.length > 0 && collected[collected.length - 1] === "") {
    collected.pop();
  }
  const joined = fold
    ? collected.join(" ")
    : collected.join(`
`);
  return {
    value:
      chompStrip || joined === ""
        ? joined
        : `${joined}
`,
    nextIndex: i,
  };
}
function parseYamlSequenceBlock(lines, startIndex, expectedIndent) {
  const items = [];
  let i = startIndex;
  while (i < lines.length) {
    const nextIdx = findNextContentLine(lines, i);
    if (nextIdx === -1) {
      i = lines.length;
      break;
    }
    i = nextIdx;
    const line = lines[i] ?? "";
    const indent = countIndent(line);
    if (indent < expectedIndent) {
      break;
    }
    const trimmed = line.trim();
    if (!/^-(?:\s+|$)/.test(trimmed)) {
      break;
    }
    if (indent > expectedIndent) {
      break;
    }
    const afterDash = trimmed.slice(1).trim();
    if (!afterDash) {
      const childIdx = findNextContentLine(lines, i + 1);
      if (childIdx !== -1 && countIndent(lines[childIdx] ?? "") > indent) {
        const childLine = lines[childIdx] ?? "";
        const childIndent = countIndent(childLine);
        if (/^-(?:\s+|$)/.test(childLine.trim())) {
          const nested = parseYamlSequenceBlock(lines, childIdx, childIndent);
          items.push(nested.value);
          i = nested.nextIndex;
        } else {
          const nested = parseYamlMappingBlock(lines, childIdx, childIndent);
          items.push(nested.value);
          i = nested.nextIndex;
        }
      } else {
        items.push(null);
        i += 1;
      }
      continue;
    }
    const colonInItem = findYamlKeyColonIndex(afterDash);
    if (colonInItem > 0) {
      const itemIndent = indent + 2;
      const syntheticLines = [
        `${" ".repeat(itemIndent)}${afterDash}`,
        ...lines.slice(i + 1),
      ];
      const nested = parseYamlMappingBlock(syntheticLines, 0, itemIndent);
      items.push(nested.value);
      i = i + nested.nextIndex;
      continue;
    }
    items.push(parseInlineYamlValue(afterDash));
    i += 1;
  }
  return { value: items, nextIndex: i };
}
function parseYamlMappingBlock(lines, startIndex, expectedIndent) {
  const result = {};
  let i = startIndex;
  while (i < lines.length) {
    const nextIdx = findNextContentLine(lines, i);
    if (nextIdx === -1) {
      i = lines.length;
      break;
    }
    i = nextIdx;
    const line = lines[i] ?? "";
    const indent = countIndent(line);
    if (indent < expectedIndent) {
      break;
    }
    const trimmed = line.trim();
    if (/^-(?:\s+|$)/.test(trimmed)) {
      break;
    }
    const colonIdx = findYamlKeyColonIndex(trimmed);
    if (colonIdx <= 0) {
      i += 1;
      continue;
    }
    const rawKey = trimmed.slice(0, colonIdx).trim();
    const key = String(parseYamlScalar(rawKey)).trim();
    const rawValue = stripInlineYamlComment(trimmed.slice(colonIdx + 1)).trim();
    if (!key) {
      i += 1;
      continue;
    }
    if (
      rawValue === "|" ||
      rawValue === "|-" ||
      rawValue === ">" ||
      rawValue === ">-"
    ) {
      const block = parseBlockScalar(lines, i + 1, rawValue, indent);
      result[key] = block.value;
      i = block.nextIndex;
      continue;
    }
    if (rawValue === "") {
      const childIdx = findNextContentLine(lines, i + 1);
      if (childIdx !== -1) {
        const childLine = lines[childIdx] ?? "";
        const childIndent = countIndent(childLine);
        const childTrimmed = childLine.trim();
        if (/^-(?:\s+|$)/.test(childTrimmed) && childIndent >= indent) {
          const seq = parseYamlSequenceBlock(lines, childIdx, childIndent);
          result[key] = seq.value;
          i = seq.nextIndex;
          continue;
        }
        if (childIndent > indent) {
          const nested = parseYamlMappingBlock(lines, childIdx, childIndent);
          result[key] = nested.value;
          i = nested.nextIndex;
          continue;
        }
      }
      result[key] = "";
      i += 1;
      continue;
    }
    result[key] = parseInlineYamlValue(rawValue);
    i += 1;
  }
  return { value: result, nextIndex: i };
}
export function parseArticleMarkdown(raw) {
  const normalized = raw.replace(/^\uFEFF/, "").replace(
    /\r\n?/g,
    `
`,
  );
  const lines = normalized.split(`
`);
  if (!/^---[ \t]*$/.test(lines[0] ?? "")) {
    return { data: {}, body: normalized };
  }
  let closingIndex = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (/^---[ \t]*$/.test(lines[i] ?? "")) {
      closingIndex = i;
      break;
    }
  }
  if (closingIndex === -1) {
    return { data: {}, body: normalized };
  }
  const frontmatterLines = lines.slice(1, closingIndex);
  const bodyLines = lines.slice(closingIndex + 1);
  const firstIdx = findNextContentLine(frontmatterLines, 0);
  const parsedMap =
    firstIdx === -1
      ? {}
      : parseYamlMappingBlock(
          frontmatterLines,
          firstIdx,
          countIndent(frontmatterLines[firstIdx] ?? ""),
        ).value;
  const data = {};
  for (const [key, value] of Object.entries(parsedMap)) {
    if (key === "draft") {
      data.draft =
        typeof value === "boolean"
          ? value
          : String(value).toLowerCase() === "true";
    } else if (key === "tags") {
      if (Array.isArray(value)) {
        data.tags = normalizeTags(value.map((item) => String(item)));
      } else if (value !== null && value !== undefined) {
        const tagStr = String(value).trim();
        data.tags = tagStr ? [tagStr] : [];
      } else {
        data.tags = [];
      }
    } else {
      data[key] = value;
    }
  }
  const body = bodyLines
    .join(
      `
`,
    )
    .replace(/^\n+/, "");
  return { data, body };
}
function formatYamlKey(key) {
  if (/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(key)) {
    return key;
  }
  return `"${escapeYamlString(key)}"`;
}
function formatYamlScalar(value) {
  if (value === null) return "null";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : `"${String(value)}"`;
  }
  if (value instanceof Date) {
    return Number.isFinite(value.getTime())
      ? `"${escapeYamlString(value.toISOString())}"`
      : '""';
  }
  return `"${escapeYamlString(String(value))}"`;
}
function isYamlScalar(value) {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value instanceof Date
  );
}
function serializeYamlEntry(key, value, indentLevel = 0) {
  if (value === undefined) return [];
  const pad = "  ".repeat(indentLevel);
  const formattedKey = formatYamlKey(key);
  if (isYamlScalar(value)) {
    return [`${pad}${formattedKey}: ${formatYamlScalar(value)}`];
  }
  if (Array.isArray(value)) {
    const items = value.filter((item) => item !== undefined);
    if (items.length === 0) {
      return [`${pad}${formattedKey}: []`];
    }
    const lines = [`${pad}${formattedKey}:`];
    for (const item of items) {
      lines.push(...serializeYamlSequenceItem(item, indentLevel + 1));
    }
    return lines;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined);
    if (entries.length === 0) {
      return [`${pad}${formattedKey}: {}`];
    }
    const lines = [`${pad}${formattedKey}:`];
    for (const [childKey, childValue] of entries) {
      lines.push(...serializeYamlEntry(childKey, childValue, indentLevel + 1));
    }
    return lines;
  }
  return [`${pad}${formattedKey}: ${formatYamlScalar(value)}`];
}
function serializeYamlSequenceItem(item, indentLevel) {
  const pad = "  ".repeat(indentLevel);
  if (isYamlScalar(item)) {
    return [`${pad}- ${formatYamlScalar(item)}`];
  }
  if (Array.isArray(item)) {
    const subItems = item.filter((v) => v !== undefined);
    if (subItems.length === 0) {
      return [`${pad}- []`];
    }
    const lines = [`${pad}-`];
    for (const sub of subItems) {
      lines.push(...serializeYamlSequenceItem(sub, indentLevel + 1));
    }
    return lines;
  }
  if (typeof item === "object" && item !== null) {
    const entries = Object.entries(item).filter(([, v]) => v !== undefined);
    if (entries.length === 0) {
      return [`${pad}- {}`];
    }
    const [first, ...rest] = entries;
    if (!first) return [`${pad}- {}`];
    const [firstKey, firstValue] = first;
    const lines = [];
    if (isYamlScalar(firstValue)) {
      lines.push(
        `${pad}- ${formatYamlKey(firstKey)}: ${formatYamlScalar(firstValue)}`,
      );
    } else {
      lines.push(`${pad}-`);
      lines.push(...serializeYamlEntry(firstKey, firstValue, indentLevel + 1));
    }
    for (const [k, v] of rest) {
      lines.push(...serializeYamlEntry(k, v, indentLevel + 1));
    }
    return lines;
  }
  return [`${pad}- ${formatYamlScalar(item)}`];
}
export function buildArticleMarkdown(input) {
  const lines = [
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
  if (input.extraFrontmatter) {
    for (const [key, value] of Object.entries(input.extraFrontmatter)) {
      const trimmedKey = key.trim();
      if (
        !trimmedKey ||
        STANDARD_KEY_SET.has(trimmedKey) ||
        value === undefined
      ) {
        continue;
      }
      lines.push(...serializeYamlEntry(trimmedKey, value, 0));
    }
  }
  lines.push("---");
  const body = input.body
    .replace(
      /\r\n?/g,
      `
`,
    )
    .trimEnd();
  return `${lines.join(`
`)}

${body}
`;
}
function stripLeadingFrontmatterIfValid(markdown) {
  const normalized = markdown.replace(/^\uFEFF/, "").replace(
    /\r\n?/g,
    `
`,
  );
  const lines = normalized.split(`
`);
  if (!/^---[ \t]*$/.test(lines[0] ?? "")) {
    return normalized;
  }
  let closingIndex = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (/^---[ \t]*$/.test(lines[i] ?? "")) {
      closingIndex = i;
      break;
    }
  }
  if (closingIndex === -1) {
    return normalized;
  }
  const innerLines = lines.slice(1, closingIndex);
  const firstIdx = findNextContentLine(innerLines, 0);
  if (firstIdx !== -1) {
    const firstLine = (innerLines[firstIdx] ?? "").trim();
    if (findYamlKeyColonIndex(firstLine) <= 0) {
      return normalized;
    }
  }
  return lines
    .slice(closingIndex + 1)
    .join(
      `
`,
    )
    .replace(/^\n+/, "");
}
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
      let idx = openPattern.lastIndex;
      let quote = null;
      let selfClosing = false;
      while (idx < current.length) {
        const ch = current[idx];
        if (quote) {
          if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === ">") {
          selfClosing = current[idx - 1] === "/";
          idx += 1;
          break;
        }
        idx += 1;
      }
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
    if (!rawName || rawName.startsWith("on")) continue;
    if (
      rawName === "style" ||
      rawName === "srcdoc" ||
      rawName === "formaction" ||
      rawName === "xmlns" ||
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
    if (tagName === "a" && rawName === "href") {
      const safeHref = sanitizeHrefUrl(decodedVal, { allowMailto: true });
      if (safeHref) {
        attrMap.set("href", safeHref);
      }
      continue;
    }
    if (tagName === "a" && rawName === "target") {
      const lowerTarget = decodedVal.trim().toLowerCase();
      if (lowerTarget === "_blank" || lowerTarget === "_self") {
        attrMap.set("target", lowerTarget);
      }
      continue;
    }
    if ((tagName === "img" || tagName === "source") && rawName === "src") {
      const safeSrc = sanitizeImageUrl(decodedVal);
      if (safeSrc) {
        attrMap.set("src", safeSrc);
      } else if (tagName === "img") {
        return { attrs: "", dropTag: true };
      }
      continue;
    }
    if ((tagName === "img" || tagName === "source") && rawName === "srcset") {
      const safeSrcset = sanitizeSrcsetValue(decodedVal);
      if (safeSrcset) {
        attrMap.set("srcset", safeSrcset);
      }
      continue;
    }
    if (rawName === "open" || rawName === "reversed") {
      attrMap.set(rawName, "");
      continue;
    }
    attrMap.set(rawName, decodedVal);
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
export function insertMarkdownAtCursor(
  body,
  snippet,
  selectionStart,
  selectionEnd,
  options,
) {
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
    const needLeading =
      before.length === 0
        ? ""
        : before.endsWith(`

`)
          ? ""
          : before.endsWith(`
`)
            ? `
`
            : `

`;
    const needTrailing =
      after.length === 0
        ? ""
        : after.startsWith(`

`)
          ? ""
          : after.startsWith(`
`)
            ? `
`
            : `

`;
    insertText = `${needLeading}${snippet}${needTrailing}`;
  }
  const nextBody = `${before}${insertText}${after}`;
  const cursor = before.length + insertText.length;
  return { body: nextBody, cursor };
}
