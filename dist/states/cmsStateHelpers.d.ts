import type {
  WeBlogCmsArticleDetail,
  WeBlogCmsArticleSummary,
  WeBlogCmsDraft,
  WeBlogCmsThemeConfig,
  WeBlogLocalDraftImage,
  WeBlogRepoConfig,
} from "../core/types.js";
/** CMS 管理画面のタブ識別子 */
export type CmsTabId = "articles" | "editor" | "settings";
/** CMS 設定画面で選択候補として表示する公開サイトテーマ項目 */
export interface CmsSiteThemeChoice {
  id: string;
  name: string;
}
/** 既定の CMS 管理画面テーマ設定 */
export declare const DEFAULT_CMS_THEME: WeBlogCmsThemeConfig;
/** 既定の公開サイトテーマ選択候補 */
export declare const DEFAULT_THEME_CHOICES: CmsSiteThemeChoice[];
/** 既定のリポジトリ接続設定 */
export declare const DEFAULT_REPO_CONFIG: WeBlogRepoConfig;
/** 未アップロード仮画像のプレースホルダパスプレフィックス */
export declare const DRAFT_IMAGE_PLACEHOLDER_PREFIX =
  "/__we-blog-draft-image__/";
/** 安全にローカルプレビュー可能な画像 MIME タイプ集合（SVG は XSS 防止のため除外） */
export declare const SAFE_PREVIEW_IMAGE_MIMES: Set<string>;
/** 今日の UTC 日付を YYYY-MM-DD 形式で返す */
export declare function getTodayIsoDate(): string;
/** frontmatter の日付フィールド（文字列または Date）を YYYY-MM-DD 文字列へ正規化する */
export declare function formatDateField(
  value: string | Date | undefined,
): string;
/** MIME タイプと元ファイル名から拡張子を推定する */
export declare function inferImageExtension(
  mimeType: string,
  rawName: string,
): string;
/** アップロード・下書き添付用の画像ファイル名を正規化する */
export declare function normalizeImageFileName(
  rawName: string,
  mimeType: string,
  fromPaste: boolean,
  counter: number,
): string;
/** カンマ／読点区切りのタグ入力文字列から重複除去済み配列を生成する */
export declare function parseTagsInput(tagsInput: string): string[];
/** 検索クエリで CMS 記事サマリー一覧を絞り込む */
export declare function filterCmsArticles(
  articles: readonly WeBlogCmsArticleSummary[],
  rawQuery: string,
): WeBlogCmsArticleSummary[];
/** ローカル下書き画像項目を生成する */
export declare function createLocalDraftImage(
  fileName: string,
  mimeType: string,
  bytes: Uint8Array,
  counter: number,
): WeBlogLocalDraftImage;
/** 添付画像ファイルのサイズを検証しつつバイト列と正規化ファイル名を取り出す */
export declare function readValidatedImageFile(
  file: File,
  fromPaste: boolean,
  counter: number,
): Promise<
  | {
      ok: true;
      fileName: string;
      alt: string;
      bytes: Uint8Array;
    }
  | {
      ok: false;
      message: string;
    }
>;
/** エディタフォームへ反映する記事フィールド構造 */
export interface CmsEditorFormFields {
  slug: string;
  title: string;
  date: string;
  updatedAt: string;
  description: string;
  category: string;
  tagsInput: string;
  draft: boolean;
  cover: string;
  author: string;
  body: string;
  extraFrontmatter: Record<string, unknown>;
  extraFrontmatterText: string;
}
/** GitHub から取得した記事詳細をエディタフォーム値へ変換する */
export declare function mapArticleToFormFields(
  article: WeBlogCmsArticleDetail,
): CmsEditorFormFields;
/** 新規記事エディタの初期フォームフィールド群を生成する */
export declare function createEmptyEditorFields(): {
  slug: string;
  title: string;
  date: string;
  updatedAt: string;
  description: string;
  category: string;
  tagsInput: string;
  draft: boolean;
  cover: string;
  author: string;
  body: string;
  extraFrontmatter: Record<string, unknown>;
  extraFrontmatterText: string;
};
/** 保存済み下書きをエディタフォーム用のフィールド群へ変換する */
export declare function mapDraftToFormFields(pending: WeBlogCmsDraft): {
  slug: string;
  title: string;
  date: string;
  updatedAt: string;
  description: string;
  category: string;
  tagsInput: string;
  draft: boolean;
  cover: string;
  author: string;
  body: string;
  extraFrontmatter: Record<string, unknown>;
  extraFrontmatterText: string;
};
/** 拡張 frontmatter JSON テキストを検証・パースする */
export declare function parseExtraFrontmatterText(
  rawText: string,
  slug: string,
):
  | {
      ok: true;
      extra: Record<string, unknown>;
      shouldForceDraft: boolean;
    }
  | {
      ok: false;
      message: string;
    };
