/**
 * カスタム CSS および HTML `<script>` 埋込 JSON のサニタイズ・トークン検証ユーティリティ
 */
/** カスタム CSS の最大許容文字数 */
export declare const MAX_CUSTOM_CSS_LENGTH = 65536;
/**
 * HTML `<script>` 要素内へ埋め込む JSON 文字列の `<` / `>` / `&` / `\u2028` / `\u2029` を安全にエスケープする
 */
export declare function serializeJsonForHtmlScript(value: unknown): string;
/**
 * CSS カスタムプロパティ名が安全な形式（`--[a-zA-Z0-9_-]{1,64}`）か検証する
 */
export declare function isValidCssTokenName(name: string): boolean;
/**
 * CSS 変数トークン値から CSS インジェクション（`;` / `{` / `}` / `url(` / 制御文字等）を遮断して検証する
 */
export declare function sanitizeCssTokenValue(
  rawValue: string | undefined,
): string | null;
/**
 * カスタム CSS（管理画面・公開サイト共通）から危険な構文（外部読み込み・style タグ脱出・スクリプト実行）を除去する
 */
export declare function sanitizeCustomCss(rawCss: string | undefined): string;
