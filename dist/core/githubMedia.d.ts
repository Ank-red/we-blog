import type { FetchLike } from "./githubHttp.js";
import type {
  WeBlogGetSiteThemeResult,
  WeBlogRepoConfig,
  WeBlogSaveSiteThemeOptions,
  WeBlogSaveSiteThemeResult,
  WeBlogSiteThemeConfig,
  WeBlogUploadImageOptions,
  WeBlogUploadImageResult,
} from "./types.js";
/** 公開サイトテーマ JSON の既定リポジトリ内パス */
export declare const DEFAULT_SITE_THEME_PATH = "content/site-theme.json";
/** 画像アップロードの最大許容サイズ（10 MB） */
export declare const MAX_IMAGE_UPLOAD_BYTES: number;
/** 画像アップロード操作の追加オプション */
export interface UploadImageOpOptions extends WeBlogUploadImageOptions {
  defaults?: {
    mediaDir?: string;
    mediaPublicPath?: string;
  };
  fetchImpl?: FetchLike;
}
/**
 * 画像バイナリを Base64 エンコードしてリポジトリの `mediaDir` へアップロードする
 */
export declare function uploadImageOp(
  repoConfig: WeBlogRepoConfig,
  token: string,
  file: {
    fileName: string;
    bytes: Uint8Array;
  },
  options?: UploadImageOpOptions,
): Promise<WeBlogUploadImageResult>;
/**
 * リポジトリ内の公開サイトテーマ設定 JSON（既定 `content/site-theme.json`）を取得する
 * （404 の場合は未作成状態として既定値を返す）
 */
export declare function getSiteThemeConfigOp(
  repoConfig: WeBlogRepoConfig,
  token: string,
  path?: string,
  fetchImpl?: FetchLike,
): Promise<WeBlogGetSiteThemeResult>;
/**
 * 公開サイトテーマ設定 JSON（既定 `content/site-theme.json`）をリポジトリへ作成または上書き更新する
 */
export declare function saveSiteThemeConfigOp(
  repoConfig: WeBlogRepoConfig,
  token: string,
  config: WeBlogSiteThemeConfig,
  options?: WeBlogSaveSiteThemeOptions & {
    fetchImpl?: FetchLike;
  },
): Promise<WeBlogSaveSiteThemeResult>;
