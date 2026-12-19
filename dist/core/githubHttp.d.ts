import type { WeBlogRepoConfig } from "./types.js";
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
export declare function safeGetGlobalStorage(
  kind: "localStorage" | "sessionStorage",
): KeyValueStorage | null;
/** ストレージ読取（例外時は null） */
export declare function safeStorageGet(
  storage: KeyValueStorage | null,
  key: string,
): string | null;
/** ストレージ書込（QuotaExceededError / SecurityError 耐性） */
export declare function safeStorageSet(
  storage: KeyValueStorage | null,
  key: string,
  value: string,
): boolean;
/** ストレージ削除（例外時は無視） */
export declare function safeStorageRemove(
  storage: KeyValueStorage | null,
  key: string,
): void;
/**
 * GitHub API リクエスト用の共通ヘッダーを構築する
 */
export declare function buildAuthHeaders(
  cleanToken: string,
  hasJsonBody?: boolean,
): Record<string, string>;
/**
 * GitHub API エラーレスポンスから PAT をマスクした安全なエラーメッセージを取り出す
 */
export declare function readGitHubErrorMessage(
  response: Response,
  extraSecrets?: readonly string[],
): Promise<string>;
/**
 * 例外オブジェクトから PAT をマスクした安全なエラー文字列を生成する
 */
export declare function formatSafeErrorMessage(
  err: unknown,
  extraSecrets?: readonly string[],
): string;
/**
 * 共通の owner / repo / branch / token バリデーション
 */
export declare function validateGitHubCredentials(
  repoConfig: WeBlogRepoConfig,
  token: string,
):
  | {
      ok: true;
      owner: string;
      repo: string;
      cleanToken: string;
    }
  | {
      ok: false;
      message: string;
    };
