/**
 * URL / HTML サニタイザおよび XSS 安全な Markdown プレビューレンダラ
 */
/**
 * HTML 特殊文字をエスケープする
 */
export declare function escapeHtml(text: string): string;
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
