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

/**
 * frontmatter 付き Markdown 記事文字列をパースし、メタデータと本文に分離する
 */
export function parseArticleMarkdown(raw: string): WeBlogParsedArticle {
  const normalized = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");

  // フロントマター開始行は行頭 0 列の `---` のみ認識する
  if (!/^---[ \t]*$/.test(lines[0] ?? "")) {
    return { data: {}, body: normalized };
  }

  let closingIndex = -1;
  for (let i = 1; i < lines.length; i += 1) {
    // フロントマター終端は行頭 0 列 `^---[ \t]*$` のみ認識（インデントされた `  ---` で誤切断しない）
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
 * 先頭ブロックが正当な YAML フロントマターの場合のみ剥離した本文を返す
 * （既にフロントマター除去済みの本文が水平線 `---` で始まる場合の二重剥離を防止する）
 */
function stripLeadingFrontmatterIfValid(markdown: string): string {
  const normalized = markdown.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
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
    // 最初の非空・非コメント行が YAML の `key: ...` 形式でなければ水平線区切りの本文とみなす
    if (findYamlKeyColonIndex(firstLine) <= 0) {
      return normalized;
    }
  }

  return lines
    .slice(closingIndex + 1)
    .join("\n")
    .replace(/^\n+/, "");
}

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
      // 開始タグの終端 `>` をクォート考慮で探す
      let idx = openPattern.lastIndex;
      let quote: '"' | "'" | null = null;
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

  // `<img>` に有効な `src` も `srcset` も無い場合は安全のため描画しない
  if (tagName === "img" && !attrMap.has("src") && !attrMap.has("srcset")) {
    return { attrs: "", dropTag: true };
  }

  // `<a target="_blank">` は常に `rel="noopener noreferrer"` を保証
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

  const serialized: string[] = [];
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

/**
 * 外部から渡された記事本文 HTML（`bodyHtml` 等）から危険タグ・イベント属性・危険スキームを完全除去する
 */
export function sanitizeArticleHtml(rawHtml: string | undefined): string {
  if (!rawHtml || typeof rawHtml !== "string") return "";

  let working = rawHtml.replace(/\0/g, "");
  // HTML コメント除去（未閉じコメント含む）
  working = working.replace(/<!--[\s\S]*?(?:-->|$)/g, "");
  // 危険ブロック要素を中身ごと除去
  working = stripDangerousHtmlBlocks(working);

  // タグ単位の厳格ホワイトリスト再構築
  let output = "";
  let i = 0;
  while (i < working.length) {
    const lt = working.indexOf("<", i);
    if (lt === -1) {
      output += working.slice(i);
      break;
    }
    output += working.slice(i, lt);

    // 閉じ `>` をクォート考慮で検索
    let gt = lt + 1;
    let quote: '"' | "'" | null = null;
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
      // 未閉じの `<` は安全にエスケープ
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
 * （`<a>` / `<img>` を強調解析より先にプレースホルダ退避し、URL 内の `_` / `*` / `~` による属性破壊を防止する）
 */
function renderInlineMarkdown(
  raw: string,
  options?: RenderPreviewOptions,
): string {
  // 入力内の私用領域プレースホルダ衝突を防止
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

  // 画像 ![alt](url) を強調解析より先にトークン化（URL 内 `_` 等の破壊を防止）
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

  // リンク [label](url) を強調解析より先にトークン化（URL 内 `_` 等の破壊を防止しつつラベル内のみ強調適用）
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

  // 残余の通常テキストへ打ち消し線・太字・斜体を適用
  escaped = applyInlineEmphasis(escaped);

  // `<a>` / `<img>` トークン復元 → `<code>` トークン復元
  escaped = escaped.replace(/\uE000TAG(\d+)\uE001/g, (_match, idx: string) => {
    return tagSlots[Number(idx)] ?? "";
  });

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
