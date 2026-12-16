import { sanitizeSecretFromText } from "./githubClient.js";
import { extractExtraFrontmatter } from "./markdown.js";
export const DEFAULT_DRAFT_STORAGE_KEY = "we_blog_editor_draft";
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
function safeGetLocalStorage() {
  try {
    return typeof globalThis.localStorage !== "undefined"
      ? globalThis.localStorage
      : null;
  } catch {
    return null;
  }
}
export function hasMeaningfulDraftContent(draft) {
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
function sanitizeUnknownValue(value, activeSecrets) {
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
    return stripSensitiveKeys(value, activeSecrets);
  }
  return value;
}
function stripSensitiveKeys(raw, activeSecrets) {
  const cleaned = {};
  for (const [key, value] of Object.entries(raw)) {
    if (FORBIDDEN_DRAFT_KEYS.has(key.toLowerCase()) || value === undefined) {
      continue;
    }
    cleaned[key] = sanitizeUnknownValue(value, activeSecrets);
  }
  return cleaned;
}
export function buildSafeCmsDraft(input, activeSecrets) {
  const cleanText = (value) => {
    const str = typeof value === "string" ? value : "";
    return sanitizeSecretFromText(str, activeSecrets);
  };
  const extra = input.extraFrontmatter
    ? stripSensitiveKeys(
        extractExtraFrontmatter(input.extraFrontmatter),
        activeSecrets,
      )
    : undefined;
  const draft = {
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

export class WeBlogDraftStorage {
  storageKey;
  storageRef;
  constructor(options) {
    this.storageKey = options?.storageKey ?? DEFAULT_DRAFT_STORAGE_KEY;
    this.storageRef =
      options?.storage !== undefined ? options.storage : safeGetLocalStorage();
  }
  load() {
    let raw = null;
    try {
      raw = this.storageRef?.getItem(this.storageKey) ?? null;
    } catch {
      return null;
    }
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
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
  save(input, activeSecrets) {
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
  clear() {
    try {
      this.storageRef?.removeItem(this.storageKey);
    } catch {}
  }
}
