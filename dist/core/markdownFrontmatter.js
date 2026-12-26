import {
  buildArticleMarkdown,
  escapeYamlString,
  normalizeTags,
  STANDARD_FRONTMATTER_KEY_SET,
  WE_BLOG_STANDARD_FRONTMATTER_KEYS,
} from "./markdownFrontmatterSerialize.js";

export {
  buildArticleMarkdown,
  escapeYamlString,
  WE_BLOG_STANDARD_FRONTMATTER_KEYS,
};
export function extractExtraFrontmatter(data) {
  const extra = {};
  for (const [key, value] of Object.entries(data)) {
    if (STANDARD_FRONTMATTER_KEY_SET.has(key) || value === undefined) continue;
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
      case undefined:
      default:
        result += next ?? "";
        break;
    }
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
function adjustFlowNestingDepth(ch, bracketDepth, braceDepth) {
  if (ch === "[") {
    return { matched: true, bracketDepth: bracketDepth + 1, braceDepth };
  }
  if (ch === "]") {
    return {
      matched: true,
      bracketDepth: Math.max(0, bracketDepth - 1),
      braceDepth,
    };
  }
  if (ch === "{") {
    return { matched: true, bracketDepth, braceDepth: braceDepth + 1 };
  }
  if (ch === "}") {
    return {
      matched: true,
      bracketDepth,
      braceDepth: Math.max(0, braceDepth - 1),
    };
  }
  return { matched: false, bracketDepth, braceDepth };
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
    const nesting = adjustFlowNestingDepth(ch, bracketDepth, braceDepth);
    if (nesting.matched) {
      bracketDepth = nesting.bracketDepth;
      braceDepth = nesting.braceDepth;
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
function stringifyFrontmatterScalar(value) {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return value === null || value === undefined ? "" : JSON.stringify(value);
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
          : stringifyFrontmatterScalar(value).toLowerCase() === "true";
    } else if (key === "tags") {
      if (Array.isArray(value)) {
        data.tags = normalizeTags(
          value.map((item) => stringifyFrontmatterScalar(item)),
        );
      } else if (value !== null && value !== undefined) {
        const tagStr = stringifyFrontmatterScalar(value).trim();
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
export function stripLeadingFrontmatterIfValid(markdown) {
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
