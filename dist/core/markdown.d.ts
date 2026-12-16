import type {
  WeBlogArticleData,
  WeBlogParsedArticle,
  WeBlogPublishInput,
} from "./types.js";
/** We-Blog 標準 frontmatter スキーマキー一覧 */
export declare const WE_BLOG_STANDARD_FRONTMATTER_KEYS: readonly string[];
/**
 * 記事データから標準スキーマ外の未知 frontmatter フィールドを抽出する
 */
export declare function extractExtraFrontmatter(
  data: WeBlogArticleData,
): Record<string, unknown>;
/**
 * YAML ダブルクォート文字列として安全にエスケープする
 */
export declare function escapeYamlString(value: string): string;
/**
 * YAML ダブルクォート内のエスケープシーケンスを復元する
 */
export declare function unescapeYamlString(value: string): string;
/**
 * frontmatter 付き Markdown 記事文字列をパースし、メタデータと本文に分離する
 */
export declare function parseArticleMarkdown(raw: string): WeBlogParsedArticle;
/**
 * frontmatter 付きの Markdown 記事文字列を組み立てる
 * （`extraFrontmatter` に含まれる未知プロパティも非破壊で出力する）
 */
export declare function buildArticleMarkdown(input: WeBlogPublishInput): string;
/**
 * Markdown 本文から装飾を除去した自動抜粋を生成する
 */
export declare function extractExcerpt(
  markdown: string,
  maxLength?: number,
): string;
/**
 * 日本語文字数（500字/分）と英単語数（200語/分）から読了目安時間（分）を算出する
 */
export declare function estimateReadingTimeMinutes(markdown: string): number;
/**
 * XSS 防止のため安全なリンク URL スキームのみを許可する
 * （プロトコル相対 URL `//evil.com`・バックスラッシュ・`javascript:`・`vbscript:`・`data:` はすべて遮断）
 */
export declare function sanitizeHrefUrl(
  rawUrl: string | undefined,
  options?: {
    allowMailto?: boolean;
  },
): string | null;
/**
 * XSS 防止のため安全な画像 URL（相対パスまたは `http:` / `https:`）のみを許可する
 * （`mailto:`・`#fragment`・`//`・`javascript:`・`vbscript:`・`data:` をすべて遮断）
 */
export declare function sanitizeImageUrl(
  rawUrl: string | undefined,
): string | null;
/**
 * XSS 防止のため安全な URL スキームのみを許可する
 * （プロトコル相対 URL `//evil.com`、`javascript:`、`vbscript:`、`data:` はすべて遮断）
 */
export declare function sanitizePreviewUrl(rawUrl: string): string | null;
/**
 * 外部から渡された記事本文 HTML（`bodyHtml` 等）から危険タグ・イベント属性・危険スキームを完全除去する
 */
export declare function sanitizeArticleHtml(
  rawHtml: string | undefined,
): string;
/** プレビューレンダリング時の追加オプション */
export interface RenderPreviewOptions {
  /** ローカル下書き画像の仮パスから安全データ URL への置換マップ */
  localAssetUrls?: Readonly<Record<string, string>>;
}
/**
 * CMS プレビュー用の軽量かつ XSS 安全な Markdown → HTML 変換を行う
 * （生 HTML はエスケープし、許可タグのみを構築する）
 */
export declare function renderSafeMarkdownPreview(
  markdown: string,
  options?: RenderPreviewOptions,
): string;
/**
 * Markdown 本文の指定カーソル位置（省略時は末尾）へスニペットを挿入し、更新後テキストと新カーソル位置を返す
 */
export declare function insertMarkdownAtCursor(
  body: string,
  snippet: string,
  selectionStart?: number,
  selectionEnd?: number,
  options?: {
    ensureNewlines?: boolean;
  },
): {
  body: string;
  cursor: number;
};
