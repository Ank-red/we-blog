/** 記事を保存する対象 GitHub リポジトリ設定（外部注入） */
export interface WeBlogRepoConfig {
  /** GitHub オーナー名（例: `"Ank-red"`） */
  owner: string;
  /** リポジトリ名（例: `"my-blog"`） */
  repo: string;
  /** 対象ブランチ名（既定: `"prime"`） */
  branch?: string;
  /** 記事 Markdown の格納ディレクトリ（既定: `"content/article"`） */
  contentDir?: string;
}

/** 管理画面の表示カラーモード */
export type WeBlogThemeMode = "auto" | "light" | "dark";

/** 管理画面の UI テーマプリセット */
export type WeBlogThemePreset = "beercss" | "custom";

/** 管理画面から指定できるテーマ設定 */
export interface WeBlogThemeConfig {
  mode: WeBlogThemeMode;
  preset: WeBlogThemePreset;
  /** アクセントカラー（HEX 等、任意） */
  primaryColor?: string;
  /** カスタム CSS（任意） */
  customCss?: string;
}

/** Astro Content Collections 側の記事データ契約 */
export interface WeBlogArticleData {
  title?: string;
  date?: string | Date;
  [key: string]: unknown;
}

/** Astro Content Collections の記事エントリ型 */
export interface WeBlogArticleEntry {
  id: string;
  data: WeBlogArticleData;
  body?: string;
}

/** 記事投稿入力データ */
export interface WeBlogPublishInput {
  /** 保存するファイル名（`.md` 省略時は自動付与） */
  slug: string;
  /** 記事タイトル */
  title: string;
  /** 投稿日（YYYY-MM-DD） */
  date: string;
  /** Markdown 本文 */
  body: string;
  /** コミットメッセージ（省略時は自動生成） */
  commitMessage?: string;
}

/** 記事投稿結果 */
export interface WeBlogPublishResult {
  ok: boolean;
  path: string;
  message: string;
}
