/**
 * CMS エディタ下書きの `localStorage` 自動保存・復元・秘密情報マスク管理
 */
import { sanitizeSecretFromText } from "./githubClient.ts";
import type { KeyValueStorage } from "./githubClient.ts";
import { extractExtraFrontmatter } from "./markdown.ts";
import type { WeBlogCmsDraft } from "./types.ts";

/** エディタ下書き自動保存用の既定ストレージキー */
export const DEFAULT_DRAFT_STORAGE_KEY = "we_blog_editor_draft";

/** 下書き保存時に決して含めてはならない機密キー名 */
const FORBIDDEN_DRAFT_KEYS = new Set([
  "token",
  "pat",
  "secret",
  "password",
  "authorization",
  "auth",
  "apikey",
  "api_key",
  "access_token",
  "refresh_token",
  "private_key",
]);

/** グローバルストレージへ安全にアクセスする（SecurityError 等を捕捉） */
function safeGetLocalStorage(): KeyValueStorage | null {
  try {
    return typeof globalThis.localStorage !== "undefined"
      ? globalThis.localStorage
      : null;
  } catch {
    return null;
  }
}

/**
 * 下書き入力に保存する価値のある編集内容が含まれているか判定する
 */
export function hasMeaningfulDraftContent(
  draft: Partial<WeBlogCmsDraft> | null | undefined,
): boolean {
  if (!draft) return false;
  if (draft.editingSha || draft.editingPath) return true;
  if (draft.title?.trim()) return true;
  if (draft.body?.trim()) return true;
  if (draft.description?.trim()) return true;
  if (draft.category?.trim()) return true;
  if (draft.tagsInput?.trim()) return true;
  if (draft.cover?.trim()) return true;
  if (draft.author?.trim()) return true;
  if (draft.updatedAt?.trim()) return true;
  if (draft.commitMessage?.trim()) return true;
  if (draft.draft === true) return true;
  if (
    draft.extraFrontmatter &&
    Object.keys(draft.extraFrontmatter).length > 0
  ) {
    return true;
  }
  const slug = draft.slug?.trim() ?? "";
  return Boolean(slug && slug !== "new-article");
}

/**
 * 任意の値（文字列・配列・ネストオブジェクト）から PAT / Bearer / Basic トークンおよび秘密キーを再帰的に除去・マスクする
 */
function sanitizeUnknownValue(
  value: unknown,
  activeSecrets?: readonly string[],
): unknown {
  if (typeof value === "string") {
    return sanitizeSecretFromText(value, activeSecrets);
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeUnknownValue(item, activeSecrets));
  }
  if (value instanceof Date) {
    return new Date(value.getTime());
  }
  if (typeof value === "object" && value !== null) {
    return stripSensitiveKeys(value as Record<string, unknown>, activeSecrets);
  }
  return value;
}

/**
 * オブジェクトから秘密フィールドとトークン文字列を再帰的に除外・マスクする
 */
function stripSensitiveKeys(
  raw: Record<string, unknown>,
  activeSecrets?: readonly string[],
): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (FORBIDDEN_DRAFT_KEYS.has(key.toLowerCase()) || value === undefined) {
      continue;
    }
    cleaned[key] = sanitizeUnknownValue(value, activeSecrets);
  }
  return cleaned;
}

/**
 * 任意入力から PAT を一切含まない安全な `WeBlogCmsDraft` を構築する
 */
export function buildSafeCmsDraft(
  input: Omit<WeBlogCmsDraft, "version" | "savedAt"> & { savedAt?: string },
  activeSecrets?: readonly string[],
): WeBlogCmsDraft {
  const cleanText = (value: string | undefined): string => {
    const str = typeof value === "string" ? value : "";
    return sanitizeSecretFromText(str, activeSecrets);
  };

  const extra = input.extraFrontmatter
    ? stripSensitiveKeys(
        extractExtraFrontmatter(input.extraFrontmatter),
        activeSecrets,
      )
    : undefined;

  const draft: WeBlogCmsDraft = {
    version: 1,
    savedAt: input.savedAt ?? new Date().toISOString(),
    slug: cleanText(input.slug),
    title: cleanText(input.title),
    date: cleanText(input.date),
    updatedAt: cleanText(input.updatedAt),
    description: cleanText(input.description),
    category: cleanText(input.category),
    tagsInput: cleanText(input.tagsInput),
    draft: Boolean(input.draft),
    cover: cleanText(input.cover),
    author: cleanText(input.author),
    body: cleanText(input.body),
    commitMessage: cleanText(input.commitMessage),
  };

  if (input.editingSha?.trim()) {
    draft.editingSha = input.editingSha.trim();
  }
  if (input.editingPath?.trim()) {
    draft.editingPath = input.editingPath.trim();
  }
  if (extra && Object.keys(extra).length > 0) {
    draft.extraFrontmatter = extra;
  }

  return draft;
}

/**
 * CMS エディタの下書きをブラウザストレージへ保存・復元・破棄するヘルパークラス
 * （PAT は保存対象外とし、誤混入も確実に除外する）
 */
export class WeBlogDraftStorage {
  readonly storageKey: string;
  private readonly storageRef: KeyValueStorage | null;

  constructor(options?: {
    storage?: KeyValueStorage | null;
    storageKey?: string;
  }) {
    this.storageKey = options?.storageKey ?? DEFAULT_DRAFT_STORAGE_KEY;
    this.storageRef =
      options?.storage !== undefined ? options.storage : safeGetLocalStorage();
  }

  /** 保存済みの下書きを読み込む（不正・空データ・ストレージ例外時は `null`） */
  load(): WeBlogCmsDraft | null {
    let raw: string | null = null;
    try {
      raw = this.storageRef?.getItem(this.storageKey) ?? null;
    } catch {
      return null;
    }
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as Partial<WeBlogCmsDraft> | null;
      if (!parsed || typeof parsed !== "object" || parsed.version !== 1) {
        return null;
      }
      const restored = buildSafeCmsDraft({
        savedAt:
          typeof parsed.savedAt === "string" && parsed.savedAt
            ? parsed.savedAt
            : new Date().toISOString(),
        editingSha:
          typeof parsed.editingSha === "string" ? parsed.editingSha : undefined,
        editingPath:
          typeof parsed.editingPath === "string"
            ? parsed.editingPath
            : undefined,
        slug: typeof parsed.slug === "string" ? parsed.slug : "new-article",
        title: typeof parsed.title === "string" ? parsed.title : "",
        date: typeof parsed.date === "string" ? parsed.date : "",
        updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
        description:
          typeof parsed.description === "string" ? parsed.description : "",
        category: typeof parsed.category === "string" ? parsed.category : "",
        tagsInput: typeof parsed.tagsInput === "string" ? parsed.tagsInput : "",
        draft: Boolean(parsed.draft),
        cover: typeof parsed.cover === "string" ? parsed.cover : "",
        author: typeof parsed.author === "string" ? parsed.author : "",
        body: typeof parsed.body === "string" ? parsed.body : "",
        commitMessage:
          typeof parsed.commitMessage === "string" ? parsed.commitMessage : "",
        extraFrontmatter:
          parsed.extraFrontmatter &&
          typeof parsed.extraFrontmatter === "object" &&
          !Array.isArray(parsed.extraFrontmatter)
            ? parsed.extraFrontmatter
            : undefined,
      });
      return hasMeaningfulDraftContent(restored) ? restored : null;
    } catch {
      return null;
    }
  }

  /** 編集中の下書きを保存する（PAT 文字列は除外） */
  save(
    input: Omit<WeBlogCmsDraft, "version" | "savedAt"> & { savedAt?: string },
    activeSecrets?: readonly string[],
  ): WeBlogCmsDraft | null {
    if (!this.storageRef) return null;
    const safeDraft = buildSafeCmsDraft(input, activeSecrets);
    if (!hasMeaningfulDraftContent(safeDraft)) {
      this.clear();
      return null;
    }
    try {
      this.storageRef.setItem(this.storageKey, JSON.stringify(safeDraft));
      return safeDraft;
    } catch {
      return null;
    }
  }

  /** 保存済みの下書きを削除する */
  clear(): void {
    try {
      this.storageRef?.removeItem(this.storageKey);
    } catch {
      // ストレージ利用不可時は無視
    }
  }
}
