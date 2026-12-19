/**
 * GitHub API 連携用の Base64 変換・秘密情報マスク・パス検証ユーティリティ
 */
/**
 * バイト列を Base64 文字列へエンコードする
 */
export declare function encodeBytesToBase64(bytes: Uint8Array): string;
/**
 * UTF-8 文字列（日本語を含む）を安全に Base64 エンコードする
 */
export declare function encodeUtf8ToBase64(text: string): string;
/**
 * Base64 文字列（改行・空白を含む GitHub API レスポンス対応）を UTF-8 文字列へデコードする
 */
export declare function decodeBase64ToUtf8(base64: string): string;
/**
 * リポジトリ内パスをスラッシュ区切りのセグメント単位で URL エンコードする
 */
export declare function encodeGitHubPath(path: string): string;
/**
 * エラーメッセージやログ出力から GitHub PAT・Bearer トークン等の秘密情報を `[REDACTED]` へ完全マスクする
 */
export declare function sanitizeSecretFromText(
  text: string,
  extraSecrets?: readonly string[],
): string;
/** GitHub オーナー名（ユーザー / Org）の厳格検証 */
export declare function isValidGitHubOwner(owner: string): boolean;
/** GitHub リポジトリ名の厳格検証（パストラバーサル `.` / `..` や制御文字を遮断） */
export declare function isValidGitHubRepo(repo: string): boolean;
/** Git ブランチ名の安全検証 */
export declare function isValidGitBranchName(branch: string): boolean;
/**
 * パス文字列を正規化しパストラバーサルを検証する
 */
export declare function sanitizePathSegment(
  raw: string,
  errorMessage: string,
): string;
/**
 * ディレクトリパスを正規化しパストラバーサルを検証する（空文字はルートとして許容）
 */
export declare function sanitizeDirectoryPath(
  rawDir: string | undefined,
  fallback: string,
  errorMessage: string,
): string;
/** 公開サイトテーマ設定パスの厳格検証（`.json` 拡張子必須・パストラバーサルおよび `.git`/`.github` 配下禁止） */
export declare function sanitizeSiteThemePath(rawPath: string): string;
/**
 * 記事スラグと格納ディレクトリからパストラバーサルを除外した安全な保存パスを構築する
 */
export declare function buildArticleFilePath(
  contentDir: string,
  slug: string,
): string;
/**
 * 画像ファイル名と格納ディレクトリから安全なアセット保存パスを構築する
 */
export declare function buildAssetFilePath(
  mediaDir: string,
  fileName: string,
): string;
/**
 * `mediaPublicPath` プレフィックスを正規化しパストラバーサル・危険スキームを拒否する
 */
export declare function normalizeMediaPublicPath(
  rawPublicPath: string,
  errorMessage?: string,
): string;
/**
 * アセットのリポジトリパスと `mediaPublicPath` から Markdown 埋め込み用パスを導出する
 */
export declare function buildMediaPublicPath(
  repoPath: string,
  mediaPublicPath?: string,
): string;
/**
 * ファイル名から拡張子を除去したスラグを抽出する
 */
export declare function stripMarkdownExtension(fileName: string): string;
