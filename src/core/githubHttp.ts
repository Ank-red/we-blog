/**
 * GitHub Contents API の HTTP 通信・エラー整形・Web Storage 安全アクセスヘルパー
 */
import {
  isValidGitBranchName,
  isValidGitHubOwner,
  isValidGitHubRepo,
  sanitizeSecretFromText,
} from "./githubBase64.ts";
import type { WeBlogRepoConfig } from "./types.ts";

/** fetch 互換の関数型（標準 fetch およびテスト用モック対応） */
export type FetchLike = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

/** Storage 抽象（ブラウザ `localStorage` / `sessionStorage` およびテスト用モック対応） */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** GitHub API エラーレスポンスの部分型 */
export interface GitHubErrorPayload {
  message?: string;
}

/** GitHub Contents API の単一アイテムレスポンス部分型 */
export interface GitHubContentItem {
  type?: string;
  name?: string;
  path?: string;
  sha?: string;
  size?: number;
  content?: string;
  encoding?: string;
  html_url?: string;
  download_url?: string;
}

/** GitHub Contents PUT レスポンス部分型 */
export interface GitHubWriteResponse {
  content?: {
    path?: string;
    sha?: string;
    download_url?: string;
  };
}

/** GitHub Repo メタデータ部分型 */
export interface GitHubRepoResponse {
  default_branch?: string;
  permissions?: {
    push?: boolean;
    pull?: boolean;
    admin?: boolean;
  };
}

/** グローバル Web Storage 参照を SecurityError 耐性付きで取得する */
export function safeGetGlobalStorage(
  kind: "localStorage" | "sessionStorage",
): KeyValueStorage | null {
  try {
    const ref = globalThis[kind];
    return ref !== undefined ? ref : null;
  } catch {
    return null;
  }
}

/** ストレージ読取（例外時は null） */
export function safeStorageGet(
  storage: KeyValueStorage | null,
  key: string,
): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

/** ストレージ書込（QuotaExceededError / SecurityError 耐性） */
export function safeStorageSet(
  storage: KeyValueStorage | null,
  key: string,
  value: string,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** ストレージ削除（例外時は無視） */
export function safeStorageRemove(
  storage: KeyValueStorage | null,
  key: string,
): void {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // ストレージ利用不可時は無視
  }
}

/**
 * GitHub API リクエスト用の共通ヘッダーを構築する
 */
export function buildAuthHeaders(
  cleanToken: string,
  hasJsonBody = false,
): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${cleanToken}`,
    Accept: "application/vnd.github+json",
  };
  if (hasJsonBody) {
    headers["Content-Type"] = "application/json";
  }
  return headers;
}

/**
 * GitHub API エラーレスポンスから PAT をマスクした安全なエラーメッセージを取り出す
 */
export async function readGitHubErrorMessage(
  response: Response,
  extraSecrets?: readonly string[],
): Promise<string> {
  let rawMessage = "";
  const bodyText = await response.text().catch(() => "");
  if (bodyText) {
    try {
      const parsed = JSON.parse(bodyText) as GitHubErrorPayload;
      if (typeof parsed.message === "string" && parsed.message.trim()) {
        rawMessage = parsed.message;
      } else {
        rawMessage = bodyText;
      }
    } catch {
      rawMessage = bodyText;
    }
  }
  const fallback = rawMessage || response.statusText || "不明なエラー";
  return sanitizeSecretFromText(fallback, extraSecrets);
}

/**
 * 例外オブジェクトから PAT をマスクした安全なエラー文字列を生成する
 */
export function formatSafeErrorMessage(
  err: unknown,
  extraSecrets?: readonly string[],
): string {
  const raw = err instanceof Error ? err.message : String(err);
  return sanitizeSecretFromText(raw, extraSecrets);
}

/**
 * 共通の owner / repo / branch / token バリデーション
 */
export function validateGitHubCredentials(
  repoConfig: WeBlogRepoConfig,
  token: string,
):
  | { ok: true; owner: string; repo: string; cleanToken: string }
  | { ok: false; message: string } {
  const owner = repoConfig.owner.trim();
  const repo = repoConfig.repo.trim();
  if (!owner || !repo) {
    return {
      ok: false,
      message: "リポジトリの owner / repo が設定されていません",
    };
  }
  if (!isValidGitHubOwner(owner)) {
    return {
      ok: false,
      message:
        "リポジトリの owner 形式が不正です（英数字とハイフンのみ指定可能）",
    };
  }
  if (!isValidGitHubRepo(repo)) {
    return {
      ok: false,
      message:
        "リポジトリの repo 形式が不正です（パストラバーサルや不正文字は使用できません）",
    };
  }
  const branch = repoConfig.branch?.trim();
  if (branch && !isValidGitBranchName(branch)) {
    return {
      ok: false,
      message: "リポジトリの branch 名に不正な文字が含まれています",
    };
  }
  const cleanToken = token.trim();
  if (!cleanToken) {
    return {
      ok: false,
      message: "先に GitHub トークンを保存してください",
    };
  }
  return { ok: true, owner, repo, cleanToken };
}
