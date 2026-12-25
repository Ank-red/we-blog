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
export const STANDARD_FRONTMATTER_KEY_SET = new Set(
  WE_BLOG_STANDARD_FRONTMATTER_KEYS,
);
export function escapeYamlString(value) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "\\r")
    .replace(/\n/g, "\\n")
    .replace(/\t/g, "\\t");
}
export function normalizeTags(tags) {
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
  const text =
    typeof value === "string" ? value : (JSON.stringify(value) ?? "");
  return `"${escapeYamlString(text)}"`;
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
        STANDARD_FRONTMATTER_KEY_SET.has(trimmedKey) ||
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
