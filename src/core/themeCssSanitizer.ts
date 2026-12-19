/**
 * カスタム CSS および HTML `<script>` 埋込 JSON のサニタイズ・トークン検証ユーティリティ
 */

/** カスタム CSS の最大許容文字数 */
export const MAX_CUSTOM_CSS_LENGTH = 65_536;

/** CSS カスタムプロパティ（トークン）名の最大許容長を含む厳格パターン */
const CSS_TOKEN_NAME_PATTERN = /^--[a-zA-Z0-9_-]{1,64}$/;

/** CSS トークン値の最大許容文字数 */
const MAX_CSS_TOKEN_VALUE_LENGTH = 256;

const CSS_ESCAPE_TOKEN_PATTERN =
  /\\(?:\r\n|\r|\n|\f)|\\([0-9a-fA-F]{1,6})(?:\r\n|[ \t\r\n\f])?|\\([^\r\n\f0-9a-fA-F])/g;

const DANGEROUS_CSS_RULES: ReadonlyArray<{
  pattern: RegExp;
  replacement: string;
}> = [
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

/**
 * HTML `<script>` 要素内へ埋め込む JSON 文字列の `<` / `>` / `&` / `\u2028` / `\u2029` を安全にエスケープする
 */
export function serializeJsonForHtmlScript(value: unknown): string {
  const serialized = JSON.stringify(value);
  if (serialized === undefined) return "null";
  return serialized
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * CSS カスタムプロパティ名が安全な形式（`--[a-zA-Z0-9_-]{1,64}`）か検証する
 */
export function isValidCssTokenName(name: string): boolean {
  return CSS_TOKEN_NAME_PATTERN.test(name);
}

/**
 * CSS 変数トークン値から CSS インジェクション（`;` / `{` / `}` / `url(` / 制御文字等）を遮断して検証する
 */
export function sanitizeCssTokenValue(
  rawValue: string | undefined,
): string | null {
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

  let quote: '"' | "'" | null = null;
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

/** CSS コメント（未閉じコメント含む）を反復除去する */
function stripCssComments(input: string): string {
  let current = input;
  for (let pass = 0; pass < 8; pass += 1) {
    const next = current.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, "");
    if (next === current) break;
    current = next;
  }
  return current;
}

/** CSS の行継続・16 進エスケープ（CRLF 終端含む）・非 16 進単文字エスケープを単一パスで復号する */
function decodeCssEscapesForProbe(input: string): string {
  return input.replace(
    CSS_ESCAPE_TOKEN_PATTERN,
    (_full, hex: string | undefined, single: string | undefined) => {
      if (hex !== undefined) {
        const codePoint = Number.parseInt(hex, 16);
        if (
          !Number.isFinite(codePoint) ||
          codePoint <= 0 ||
          codePoint > 0x10ffff ||
          (codePoint >= 0xd800 && codePoint <= 0xdfff)
        ) {
          return "";
        }
        return String.fromCodePoint(codePoint);
      }
      if (single !== undefined) {
        return single;
      }
      return "";
    },
  );
}

/** 複数行・文字列リテラル内セミコロン・括弧ネストを考慮して危険な `@import` / `@charset` / `@namespace` を除去する */
function stripDangerousAtRules(input: string): string {
  const pattern = /@(?:import|charset|namespace)\b/gi;
  let result = "";
  let cursor = 0;
  let match = pattern.exec(input);

  while (match !== null) {
    result += input.slice(cursor, match.index);
    let idx = pattern.lastIndex;
    let quote: '"' | "'" | null = null;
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

/** 複数行にまたがる `-moz-binding:` / `behavior:` 宣言を安全に除去する */
function stripDangerousDeclarations(input: string): string {
  const pattern = /(?<![a-zA-Z0-9_-])(?:-moz-binding|behavior)\s*:/gi;
  let result = "";
  let cursor = 0;
  let match = pattern.exec(input);

  while (match !== null) {
    result += input.slice(cursor, match.index);
    let idx = pattern.lastIndex;
    let quote: '"' | "'" | null = null;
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

/** クォートとネスト括弧を考慮して危険な CSS 関数呼び出し（`expression` / `image-set` / `-webkit-image-set` / `src`）を無害化する */
function stripFunctionCalls(
  input: string,
  pattern: RegExp,
  replacement: string,
): string {
  pattern.lastIndex = 0;
  let result = "";
  let cursor = 0;
  let match = pattern.exec(input);

  while (match !== null) {
    result += input.slice(cursor, match.index);

    let depth = 1;
    let quote: '"' | "'" | null = null;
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

/** `url(...)` 呼び出しをクォート・括弧ネスト対応で検査し、`#fragment` と安全なラスタ base64 data URI 以外を `none` へ置換除去する */
function sanitizeCssUrlCalls(input: string): string {
  const pattern = /(?<![a-zA-Z0-9_-])url\s*\(/gi;
  let result = "";
  let cursor = 0;
  let match = pattern.exec(input);

  while (match !== null) {
    result += input.slice(cursor, match.index);

    const innerStart = pattern.lastIndex;
    let idx = innerStart;
    let depth = 1;
    let quote: '"' | "'" | null = null;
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

/**
 * カスタム CSS（管理画面・公開サイト共通）から危険な構文（外部読み込み・style タグ脱出・スクリプト実行）を除去する
 */
export function sanitizeCustomCss(rawCss: string | undefined): string {
  if (!rawCss || typeof rawCss !== "string") return "";

  let working = rawCss.replace(/\0/g, "");
  if (working.length > MAX_CUSTOM_CSS_LENGTH) {
    working = working.slice(0, MAX_CUSTOM_CSS_LENGTH);
  }

  // コメント除去・エスケープ復号検査・危険構文除去を固定点まで反復する
  for (let pass = 0; pass < 8; pass += 1) {
    const before = working;

    // 1. CSS コメント除去（未閉じコメント含む）
    working = stripCssComments(working);

    // 2. バックスラッシュエスケープ（行継続・16 進・単文字）復号後に危険構文があれば無条件に復号版へ切替
    if (working.includes("\\")) {
      const decodedProbe = stripCssComments(decodeCssEscapesForProbe(working));
      if (DANGEROUS_DECODED_PROBE_PATTERN.test(decodedProbe)) {
        working = decodedProbe;
      }
    }

    // 3. HTML コメント除去
    if (working.includes("<") || working.includes("-->")) {
      working = working.replace(/<!--|-->/g, "");
    }

    // 4. 複数行対応の危険ディレクティブ・宣言・関数除去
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

    // 5. url(...) の厳格サニタイズ
    working = sanitizeCssUrlCalls(working);

    // 6. 危険タグおよび javascript:/vbscript:/危険 data: スキーム除去
    for (const rule of DANGEROUS_CSS_RULES) {
      working = working.replace(rule.pattern, rule.replacement);
    }

    // 7. 残存 `<` 除去（`<style>` 脱出の最終防衛線）
    if (working.includes("<")) {
      working = working.replace(/</g, "");
    }

    if (working === before) {
      break;
    }
  }

  return working.trim();
}
