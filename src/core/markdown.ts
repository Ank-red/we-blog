import type {
  WeBlogArticleData,
  WeBlogParsedArticle,
  WeBlogPublishInput,
} from "./types.ts";

/** We-Blog 標準 frontmatter スキーマキー一覧 */
export const WE_BLOG_STANDARD_FRONTMATTER_KEYS: readonly string[] = [
  "title",
  "date",
  "description",
  "updatedAt",
  "category",
  "tags",
  "draft",
  "cover",
  "author",
] as const;

const STANDARD_KEY_SET = new Set<string>(WE_BLOG_STANDARD_FRONTMATTER_KEYS);

/**
 * 記事データから標準スキーマ外の未知 frontmatter フィールドを抽出する
 */
export function extractExtraFrontmatter(
  data: WeBlogArticleData,
): Record<string, unknown> {
  const extra: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (STANDARD_KEY_SET.has(key) || value === undefined) continue;
    extra[key] = structuredCloneSafe(value);
  }
  return extra;
}

/**
 * `structuredClone` が使えない値でも安全にディープコピーする
 */
function structuredCloneSafe<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return new Date(value.getTime()) as T;
  if (Array.isArray(value)) {
    return value.map((item) => structuredCloneSafe(item)) as T;
  }
  const copied: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v !== undefined) {
      copied[k] = structuredCloneSafe(v);
    }
  }
  return copied as T;
}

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
 * クォート外の YAML 行末コメント（空白 + `#...`）を除去する
 */
function stripInlineYamlComment(raw: string): string {
  let quote: '"' | "'" | null = null;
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

/**
 * YAML の単一スカラー値を型付きでパースする
 */
function parseYamlScalar(raw: string): string | number | boolean | null {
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

/**
 * クォート・ネスト括弧を考慮してトップレベルのカンマ区切り要素を分割する
 */
function splitFlowItems(inner: string): string[] {
  const items: string[] = [];
  let current = "";
  let quote: '"' | "'" | null = null;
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

/**
 * YAML のインライン値（スカラー / フロー配列 / フローオブジェクト）をパースする
 */
function parseInlineYamlValue(raw: string): unknown {
  const cleaned = stripInlineYamlComment(raw).trim();
  if (cleaned.startsWith("[") && cleaned.endsWith("]")) {
    const inner = cleaned.slice(1, -1).trim();
    if (!inner) return [];
    return splitFlowItems(inner).map((item) => parseInlineYamlValue(item));
  }
  if (cleaned.startsWith("{") && cleaned.endsWith("}")) {
    const inner = cleaned.slice(1, -1).trim();
    if (!inner) return {};
    const obj: Record<string, unknown> = {};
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

/**
 * YAML 行（クォート付きキー考慮）から `key: value` のコロン位置を探す
 */
function findYamlKeyColonIndex(line: string): number {
  let quote: '"' | "'" | null = null;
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

/**
 * 行の先頭スペース数を取得する
 */
function countIndent(line: string): number {
  const match = /^ */.exec(line);
  return match ? match[0].length : 0;
}

/**
 * 現在行以降の次の非空・非コメント行のインデックスを探す
 */
function findNextContentLine(
  lines: readonly string[],
  startIndex: number,
): number {
  for (let i = startIndex; i < lines.length; i += 1) {
    const trimmed = (lines[i] ?? "").trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    return i;
  }
  return -1;
}

/**
 * ブロックスカラー（`|`, `|-`, `>`, `>-`）を読み取る
 */
function parseBlockScalar(
  lines: readonly string[],
  startIndex: number,
  indicator: string,
  parentIndent: number,
): { value: string; nextIndex: number } {
  const chompStrip = indicator.endsWith("-");
  const fold = indicator.startsWith(">");
  const collected: string[] = [];
  let blockIndent: number | null = null;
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

  const joined = fold ? collected.join(" ") : collected.join("\n");
  return {
    value: chompStrip || joined === "" ? joined : `${joined}\n`,
    nextIndex: i,
  };
}

/**
 * インデント基準の YAML ブロック配列をパースする
 */
function parseYamlSequenceBlock(
  lines: readonly string[],
  startIndex: number,
  expectedIndent: number,
): { value: unknown[]; nextIndex: number } {
  const items: unknown[] = [];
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

/**
 * インデント基準の YAML マッピングブロックをパースする
 */
function parseYamlMappingBlock(
  lines: readonly string[],
  startIndex: number,
  expectedIndent: number,
): { value: Record<string, unknown>; nextIndex: number } {
  const result: Record<string, unknown> = {};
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
    const rawValue = trimmed.slice(colonIdx + 1).trim();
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
      result[key] = [];
      i += 1;
      continue;
    }

    result[key] = parseInlineYamlValue(rawValue);
    i += 1;
  }

  return { value: result, nextIndex: i };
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
  const firstIdx = findNextContentLine(frontmatterLines, 0);
  const parsedMap =
    firstIdx === -1
      ? {}
      : parseYamlMappingBlock(
          frontmatterLines,
          firstIdx,
          countIndent(frontmatterLines[firstIdx] ?? ""),
        ).value;

  const data: WeBlogArticleData = {};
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

  const body = bodyLines.join("\n").replace(/^\n+/, "");
  return { data, body };
}

/**
 * YAML キー名として安全な表現へフォーマットする
 */
function formatYamlKey(key: string): string {
  if (/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(key)) {
    return key;
  }
  return `"${escapeYamlString(key)}"`;
}

/**
 * 単一のスカラー値を YAML リテラル表現へフォーマットする
 */
function formatYamlScalar(value: unknown): string {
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

/**
 * 値がインライン単一スカラーとして出力可能かを判定する
 */
function isYamlScalar(value: unknown): boolean {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value instanceof Date
  );
}

/**
 * 任意のキーと値をインデント付き YAML 行群へシリアライズする
 */
function serializeYamlEntry(
  key: string,
  value: unknown,
  indentLevel = 0,
): string[] {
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
    const entries = Object.entries(value as Record<string, unknown>).filter(
      ([, v]) => v !== undefined,
    );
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

/**
 * 配列内の 1 要素を `- ...` 形式の YAML 行群へシリアライズする
 */
function serializeYamlSequenceItem(
  item: unknown,
  indentLevel: number,
): string[] {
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
    const entries = Object.entries(item as Record<string, unknown>).filter(
      ([, v]) => v !== undefined,
    );
    if (entries.length === 0) {
      return [`${pad}- {}`];
    }
    const [first, ...rest] = entries;
    if (!first) return [`${pad}- {}`];
    const [firstKey, firstValue] = first;
    const lines: string[] = [];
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

/**
 * frontmatter 付きの Markdown 記事文字列を組み立てる
 * （`extraFrontmatter` に含まれる未知プロパティも非破壊で出力する）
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
 * XSS 防止のため安全な URL スキームのみを許可する
 * （プロトコル相対 URL `//evil.com`、`javascript:`、`vbscript:`、`data:` はすべて遮断）
 */
export function sanitizePreviewUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/[\u0000-\u001f\u007f<>"]/.test(trimmed)) return null;

  // 空白を除去してプロトコル相対 URL とスキームを検証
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
  if (
    lower.startsWith("https://") ||
    lower.startsWith("http://") ||
    lower.startsWith("mailto:")
  ) {
    return trimmed;
  }
  return null;
}

/** プレビューレンダリング時の追加オプション */
export interface RenderPreviewOptions {
  /** ローカル下書き画像の仮パスから安全データ URL への置換マップ */
  localAssetUrls?: Readonly<Record<string, string>>;
}

/**
 * 1 行分のインライン Markdown を XSS 安全な HTML へ変換する
 */
function renderInlineMarkdown(
  raw: string,
  options?: RenderPreviewOptions,
): string {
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
      const mappedLocal = options?.localAssetUrls?.[safeUrl];
      const resolvedSrc =
        mappedLocal && isSafeLocalPreviewAssetUrl(mappedLocal)
          ? mappedLocal
          : safeUrl;
      return `<img src="${escapeHtml(resolvedSrc)}" alt="${alt}" loading="lazy">`;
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
      blocks.push(
        `<h${level}>${renderInlineMarkdown(content, options)}</h${level}>`,
      );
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
        `<blockquote><p>${quoteLines.map((q) => renderInlineMarkdown(q, options)).join("<br>")}</p></blockquote>`,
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
        `<ul>${items.map((item) => `<li>${renderInlineMarkdown(item, options)}</li>`).join("")}</ul>`,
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
        `<ol>${items.map((item) => `<li>${renderInlineMarkdown(item, options)}</li>`).join("")}</ol>`,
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
      `<p>${paragraphLines.map((p) => renderInlineMarkdown(p, options)).join("<br>")}</p>`,
    );
  }

  return blocks.join("\n");
}

/**
 * Markdown 本文の指定カーソル位置（省略時は末尾）へスニペットを挿入し、更新後テキストと新カーソル位置を返す
 */
export function insertMarkdownAtCursor(
  body: string,
  snippet: string,
  selectionStart?: number,
  selectionEnd?: number,
  options?: { ensureNewlines?: boolean },
): { body: string; cursor: number } {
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
        : before.endsWith("\n\n")
          ? ""
          : before.endsWith("\n")
            ? "\n"
            : "\n\n";
    const needTrailing =
      after.length === 0
        ? ""
        : after.startsWith("\n\n")
          ? ""
          : after.startsWith("\n")
            ? "\n"
            : "\n\n";
    insertText = `${needLeading}${snippet}${needTrailing}`;
  }

  const nextBody = `${before}${insertText}${after}`;
  const cursor = before.length + insertText.length;
  return { body: nextBody, cursor };
}
