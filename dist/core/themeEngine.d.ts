/**
 * We-Blog テーマ設定の正規化・M3 カラーパレット生成・DOM 適用エンジン
 */
import {
  isValidCssTokenName,
  MAX_CUSTOM_CSS_LENGTH,
  sanitizeCssTokenValue,
  sanitizeCustomCss,
  serializeJsonForHtmlScript,
} from "./themeCssSanitizer.js";
import type {
  WeBlogCmsThemeConfig,
  WeBlogSiteThemeConfig,
  WeBlogThemeMode,
} from "./types.js";
export {
  isValidCssTokenName,
  MAX_CUSTOM_CSS_LENGTH,
  sanitizeCssTokenValue,
  sanitizeCustomCss,
  serializeJsonForHtmlScript,
};
/** 管理画面カスタム CSS 注入用の既定 `<style>` 要素 ID */
export declare const DEFAULT_CUSTOM_CSS_ELEMENT_ID = "we-blog-cms-custom-css";
/** 公開サイトカスタム CSS 注入用の既定 `<style>` 要素 ID */
export declare const DEFAULT_SITE_CUSTOM_CSS_ELEMENT_ID =
  "we-blog-site-custom-css";
/** 閲覧者向けカラーモード保存用の既定ストレージキー */
export declare const DEFAULT_READER_THEME_STORAGE_KEY =
  "we_blog_reader_theme_mode";
/** 内蔵デフォルト閲覧テーマ ID */
export declare const DEFAULT_SITE_THEME_ID = "beercss-default";
/** 既定のアクセントカラー */
export declare const DEFAULT_PRIMARY_COLOR = "#6750a4";
/** 既定のセカンダリカラー */
export declare const DEFAULT_SECONDARY_COLOR = "#625b71";
/**
 * 公開サイトテーマ設定の既定オブジェクトを生成する
 */
export declare function createDefaultSiteThemeConfig(): WeBlogSiteThemeConfig;
/**
 * 任意の入力から公開サイトテーマ設定を安全な構造へ正規化する
 */
export declare function normalizeSiteThemeConfig(
  raw?: Partial<WeBlogSiteThemeConfig> | null,
): WeBlogSiteThemeConfig;
/**
 * テーマモード設定と OS のダークモード設定から実際の適用モードを決定する
 */
export declare function resolveThemeMode(
  mode: WeBlogThemeMode,
  prefersDark: boolean,
): "light" | "dark";
/**
 * 16 進数カラー文字列を `#rrggbb` 形式へ正規化する（不正値はフォールバックを返す）
 */
export declare function normalizeHexColor(
  color: string | undefined,
  fallback?: string,
): string;
/**
 * アクセントカラーと解決済みカラーモードから BeerCSS 5 互換の全 M3 テーマ変数マップを算出する
 */
export declare function deriveThemePalette(
  primaryColor: string | undefined,
  resolvedMode: "light" | "dark",
  secondaryColor?: string,
): Record<string, string>;
/**
 * 指定要素へ管理画面カラーモードクラス・BeerCSS 5 全変数・安全なカスタム CSS を適用する
 * （`customCss` による CSS 変数上書きを可能にするため、パレット `<style>` の直後に `customCss` `<style>` を配置する）
 */
export declare function applyThemeToElement(
  element: HTMLElement,
  config: WeBlogCmsThemeConfig,
  options?: {
    prefersDark?: boolean;
    doc?: Document;
    styleElementId?: string;
    syncBody?: boolean;
  },
): "light" | "dark";
/**
 * 公開サイト要素へカラーモード・解決済み BeerCSS 5 全変数・安全な公開サイト用カスタム CSS を適用する
 */
export declare function applySiteThemeToElement(
  element: HTMLElement,
  config: Partial<WeBlogSiteThemeConfig>,
  options?: {
    prefersDark?: boolean;
    modeOverride?: WeBlogThemeMode;
    tokens?:
      | Record<string, string | undefined>
      | Partial<Record<`--${string}`, string | undefined>>;
    doc?: Document;
    styleElementId?: string;
    syncBody?: boolean;
  },
): "light" | "dark";
/**
 * Astro 等の `<head>` に直接埋め込める FOUC 防止用テーマ初期化インラインスクリプトを生成する
 * （`</script>` 脱出防止のため `<` / `>` / `&` / `\u2028` / `\u2029` を安全にエスケープし、`<html>` と `<body>` の両方へ BeerCSS クラスを同期する）
 */
export declare function buildReaderThemeInitScript(options?: {
  defaultMode?: WeBlogThemeMode;
  storageKey?: string;
}): string;
/**
 * OS の `prefers-color-scheme` 変化を購読し、解除関数を返す
 */
export declare function subscribeSystemColorScheme(
  onChange: (prefersDark: boolean) => void,
): () => void;
