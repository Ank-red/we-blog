/**
 * YAML frontmatter シリアライザおよび Markdown 記事文字列ビルダー
 */
import type { WeBlogPublishInput } from "./types.ts";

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

/** 標準 frontmatter スキーマキー集合 */
export const STANDARD_FRONTMATTER_KEY_SET = new Set<string>(
  WE_BLOG_STANDARD_FRONTMATTER_KEYS,
);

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
 * タグ配列から空白・重複を除去して正規化する
 */
export function normalizeTags(tags: readonly string[] | undefined): string[] {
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
  const text =
    typeof value === "string" ? value : (JSON.stringify(value) ?? "");
  return `"${escapeYamlString(text)}"`;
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
        STANDARD_FRONTMATTER_KEY_SET.has(trimmedKey) ||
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
