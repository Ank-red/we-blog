/**
 * カスタム CSS および HTML `<script>` 埋込 JSON のサニタイズ・トークン検証ユーティリティ
 *
 * 実装本体は `@ankred/toolkit-dev/sanitizeCss` へ統合済み。既存エクスポート互換のため再公開する。
 */
export {
  isValidCssTokenName,
  MAX_CUSTOM_CSS_LENGTH,
  sanitizeCssTokenValue,
  serializeJsonForHtmlScript,
} from "@ankred/toolkit-dev/sanitizeCss";
/**
 * カスタム CSS（管理画面・公開サイト共通）から危険な構文（外部読み込み・style タグ脱出・スクリプト実行）を除去する
 */
export declare function sanitizeCustomCss(rawCss: string | undefined): string;
