export const MAX_CUSTOM_CSS_LENGTH = 65536;
const CSS_TOKEN_NAME_PATTERN = /^--[a-zA-Z0-9_-]{1,64}$/;
const MAX_CSS_TOKEN_VALUE_LENGTH = 256;
const CSS_ESCAPE_TOKEN_PATTERN =
  /\\(?:\r\n|\r|\n|\f)|\\([0-9a-fA-F]{1,6})(?:\r\n|[ \t\r\n\f])?|\\([^\r\n\f0-9a-fA-F])/g;
const DANGEROUS_CSS_RULES = [
  {
    pattern: /<\/?\s*(?:style|script|link|meta|iframe|object|embed)\b[^>]*>?/gi,
    replacement: "",
  },
  {
    pattern: /(?:javascript|vbscript)\s*:/gi,
    replacement: "blocked:",
  },
  {
    pattern:
      /(?<![a-zA-Z0-9_-])data\s*:(?!image\/(?:png|jpeg|jpg|webp|gif|avif);base64,[a-z0-9+/=]+)/gi,
    replacement: "blocked:",
  },
];
const DANGEROUS_DECODED_PROBE_PATTERN =
  /(?:javascript|vbscript|data)\s*:|@(?:import|charset|namespace)\b|(?<![a-zA-Z0-9_-])(?:expression|url|(?:-webkit-)?image-set|src)\s*\(|(?<![a-zA-Z0-9_-])(?:-moz-binding|behavior)\s*:|<\/?\s*(?:style|script|link|meta|iframe|object|embed)\b|<!--|-->/i;
export function serializeJsonForHtmlScript(value) {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) return "null";
  return serialized
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
export function isValidCssTokenName(name) {
  return CSS_TOKEN_NAME_PATTERN.test(name);
}
export function sanitizeCssTokenValue(rawValue) {
  if (typeof rawValue !== "string") return null;
  const trimmed = rawValue.trim();
  if (!trimmed || trimmed.length > MAX_CSS_TOKEN_VALUE_LENGTH) return null;
  if (/[\u0000-\u001f\u007f;{}<>\\!]/.test(trimmed)) {
    return null;
  }
  if (
    trimmed.includes("/*") ||
    trimmed.includes("*/") ||
    trimmed.includes("//")
  ) {
    return null;
  }
  if (
    /(?:(?<![a-zA-Z0-9_-])(?:url|image-set|-webkit-image-set|expression|src)\s*\(|(?:javascript|vbscript|data)\s*:|@(?:import|charset|namespace)\b|(?<![a-zA-Z0-9_-])(?:-moz-binding|behavior)\s*:)/i.test(
      trimmed,
    )
  ) {
    return null;
  }
  if (!/^[a-zA-Z0-9\s#.,()%+\-/*_'"\u00a0-\uffff-]+$/.test(trimmed)) {
    return null;
  }
  let quote = null;
  let parenDepth = 0;
  for (const ch of trimmed) {
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === "(") {
      parenDepth += 1;
    } else if (ch === ")") {
      parenDepth -= 1;
      if (parenDepth < 0) return null;
    }
  }
  if (quote !== null || parenDepth !== 0) {
    return null;
  }
  return trimmed;
}
function stripCssComments(input) {
  let current = input;
  for (let pass = 0; pass < 8; pass += 1) {
    const next = current.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, "");
    if (next === current) break;
    current = next;
  }
  return current;
}
function decodeCssEscapesForProbe(input) {
  return input.replace(CSS_ESCAPE_TOKEN_PATTERN, (_full, hex, single) => {
    if (hex !== undefined) {
      const codePoint = Number.parseInt(hex, 16);
      if (
        !Number.isFinite(codePoint) ||
        codePoint <= 0 ||
        codePoint > 1114111 ||
        (codePoint >= 55296 && codePoint <= 57343)
      ) {
        return "";
      }
      return String.fromCodePoint(codePoint);
    }
    if (single !== undefined) {
      return single;
    }
    return "";
  });
}
function stripDangerousAtRules(input) {
  const pattern = /@(?:import|charset|namespace)\b/gi;
  let result = "";
  let cursor = 0;
  let match = pattern.exec(input);
  while (match !== null) {
    result += input.slice(cursor, match.index);
    let idx = pattern.lastIndex;
    let quote = null;
    let parenDepth = 0;
    let braceDepth = 0;
    while (idx < input.length) {
      const ch = input[idx];
      if (quote) {
        if (ch === "\\" && idx + 1 < input.length) {
          idx += 2;
          continue;
        }
        if (ch === quote) {
          quote = null;
        }
        idx += 1;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        idx += 1;
        continue;
      }
      if (ch === "(") {
        parenDepth += 1;
      } else if (ch === ")" && parenDepth > 0) {
        parenDepth -= 1;
      } else if (ch === "{") {
        braceDepth += 1;
      } else if (ch === "}") {
        if (braceDepth > 0) {
          braceDepth -= 1;
          if (braceDepth === 0 && parenDepth === 0) {
            idx += 1;
            break;
          }
        } else {
          break;
        }
      } else if (ch === ";" && parenDepth === 0 && braceDepth === 0) {
        idx += 1;
        break;
      }
      idx += 1;
    }
    cursor = idx;
    pattern.lastIndex = idx;
    match = pattern.exec(input);
  }
  result += input.slice(cursor);
  return result;
}
function stripDangerousDeclarations(input) {
  const pattern = /(?<![a-zA-Z0-9_-])(?:-moz-binding|behavior)\s*:/gi;
  let result = "";
  let cursor = 0;
  let match = pattern.exec(input);
  while (match !== null) {
    result += input.slice(cursor, match.index);
    let idx = pattern.lastIndex;
    let quote = null;
    let parenDepth = 0;
    while (idx < input.length) {
      const ch = input[idx];
      if (quote) {
        if (ch === "\\" && idx + 1 < input.length) {
          idx += 2;
          continue;
        }
        if (ch === quote) {
          quote = null;
        }
        idx += 1;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        idx += 1;
        continue;
      }
      if (ch === "(") {
        parenDepth += 1;
      } else if (ch === ")" && parenDepth > 0) {
        parenDepth -= 1;
      } else if (ch === ";" && parenDepth === 0) {
        idx += 1;
        break;
      } else if (ch === "}" && parenDepth === 0) {
        break;
      }
      idx += 1;
    }
    cursor = idx;
    pattern.lastIndex = idx;
    match = pattern.exec(input);
  }
  result += input.slice(cursor);
  return result;
}
function stripFunctionCalls(input, pattern, replacement) {
  pattern.lastIndex = 0;
  let result = "";
  let cursor = 0;
  let match = pattern.exec(input);
  while (match !== null) {
    result += input.slice(cursor, match.index);
    let depth = 1;
    let quote = null;
    let idx = pattern.lastIndex;
    while (idx < input.length && depth > 0) {
      const ch = input[idx];
      if (quote) {
        if (ch === "\\" && idx + 1 < input.length) {
          idx += 2;
          continue;
        }
        if (ch === quote) {
          quote = null;
        }
        idx += 1;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === "(") {
        depth += 1;
      } else if (ch === ")") {
        depth -= 1;
      } else if ((ch === ";" || ch === "}") && depth === 1) {
        break;
      }
      idx += 1;
    }
    result += replacement;
    cursor = idx;
    pattern.lastIndex = idx;
    match = pattern.exec(input);
  }
  result += input.slice(cursor);
  return result;
}
function sanitizeCssUrlCalls(input) {
  const pattern = /(?<![a-zA-Z0-9_-])url\s*\(/gi;
  let result = "";
  let cursor = 0;
  let match = pattern.exec(input);
  while (match !== null) {
    result += input.slice(cursor, match.index);
    const innerStart = pattern.lastIndex;
    let idx = innerStart;
    let depth = 1;
    let quote = null;
    let closed = false;
    while (idx < input.length) {
      const ch = input[idx];
      if (quote) {
        if (ch === "\\" && idx + 1 < input.length) {
          idx += 2;
          continue;
        }
        if (ch === quote) {
          quote = null;
        }
        idx += 1;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        idx += 1;
        continue;
      }
      if (ch === "(") {
        depth += 1;
      } else if (ch === ")") {
        depth -= 1;
        if (depth === 0) {
          closed = true;
          idx += 1;
          break;
        }
      } else if (ch === "}" && depth === 1) {
        break;
      } else if (
        ch === ";" &&
        depth === 1 &&
        !/^;base64,[a-z0-9+/=]+\s*\)/i.test(input.slice(idx))
      ) {
        break;
      }
      idx += 1;
    }
    const full = input.slice(match.index, idx);
    const rawInner = closed
      ? input.slice(innerStart, idx - 1)
      : input.slice(innerStart, idx);
    if (!closed || rawInner.includes("\\")) {
      result += "none";
    } else {
      const cleaned = rawInner.replace(/["'\s]/g, "").toLowerCase();
      const isFragmentOnly = /^#[a-z0-9_-]+$/i.test(cleaned);
      const isSafeRasterDataUri =
        /^data:image\/(?:png|jpeg|jpg|webp|gif|avif);base64,[a-z0-9+/=]+$/i.test(
          cleaned,
        );
      if (!cleaned || isFragmentOnly || isSafeRasterDataUri) {
        result += full;
      } else {
        result += "none";
      }
    }
    cursor = idx;
    pattern.lastIndex = idx;
    match = pattern.exec(input);
  }
  result += input.slice(cursor);
  return result;
}
export function sanitizeCustomCss(rawCss) {
  if (!rawCss || typeof rawCss !== "string") return "";
  let working = rawCss.replace(/\0/g, "");
  if (working.length > MAX_CUSTOM_CSS_LENGTH) {
    working = working.slice(0, MAX_CUSTOM_CSS_LENGTH);
  }
  for (let pass = 0; pass < 8; pass += 1) {
    const before = working;
    working = stripCssComments(working);
    if (working.includes("\\")) {
      const decodedProbe = stripCssComments(decodeCssEscapesForProbe(working));
      if (DANGEROUS_DECODED_PROBE_PATTERN.test(decodedProbe)) {
        working = decodedProbe;
      }
    }
    if (working.includes("<") || working.includes("-->")) {
      working = working.replace(/<!--|-->/g, "");
    }
    working = stripDangerousAtRules(working);
    working = stripDangerousDeclarations(working);
    working = stripFunctionCalls(
      working,
      /(?<![a-zA-Z0-9_-])expression\s*\(/gi,
      "none",
    );
    working = stripFunctionCalls(
      working,
      /(?<![a-zA-Z0-9_-])(?:-webkit-)?image-set\s*\(/gi,
      "none",
    );
    working = stripFunctionCalls(
      working,
      /(?<![a-zA-Z0-9_-])src\s*\(/gi,
      "none",
    );
    working = sanitizeCssUrlCalls(working);
    for (const rule of DANGEROUS_CSS_RULES) {
      working = working.replace(rule.pattern, rule.replacement);
    }
    if (working.includes("<")) {
      working = working.replace(/</g, "");
    }
    if (working === before) {
      break;
    }
  }
  return working.trim();
}
