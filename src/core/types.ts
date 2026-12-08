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
  /** 画像アセットの格納ディレクトリ（後方互換エイリアス・既定: `"public/images"`） */
  assetsDir?: string;
  /** 画像メディアの格納ディレクトリ（指定時は `assetsDir` より優先） */
  mediaDir?: string;
  /** Markdown 埋め込み時に使用する公開 URL パスプレフィックス（例: `"/images"`） */
  mediaPublicPath?: string;
}

/** 認証トークン等の保存先ストレージ種別 */
export type WeBlogStorageMode = "local" | "session";

/** 管理画面・公開サイト共通のカラーモード */
export type WeBlogThemeMode = "auto" | "light" | "dark";

/** 管理画面の UI テーマプリセット */
export type WeBlogThemePreset = "beercss" | "custom";

/** 管理画面専用テーマ設定（編集者個人のブラウザストレージに保存） */
export interface WeBlogCmsThemeConfig {
  mode: WeBlogThemeMode;
  preset: WeBlogThemePreset;
  /** アクセントカラー（HEX 等、任意） */
  primaryColor?: string;
  /** カスタム CSS（任意） */
  customCss?: string;
}

/**
 * 管理画面テーマ設定（後方互換エイリアス）
 * @deprecated 新規コードでは `WeBlogCmsThemeConfig` を使用してください
 */
export type WeBlogThemeConfig = WeBlogCmsThemeConfig;

/** 公開サイトのレイアウト表示設定 */
export interface WeBlogSiteThemeLayoutConfig {
  /** 読了目安時間を表示するか */
  showReadingTime?: boolean;
  /** 目次（TOC）を表示するか */
  showToc?: boolean;
  /** 著者カードを表示するか */
  showAuthorCard?: boolean;
  /** 関連記事セクションを表示するか */
  showRelatedArticles?: boolean;
  /** 1 ページあたりの記事表示件数 */
  postsPerPage?: number;
}

/** UraraCMS 互換テーマ向け拡張オプション */
export interface WeBlogUraraThemeOptions {
  /** Urara / DaisyUI テーマ名（例: `"cupcake"`, `"dracula"`） */
  themeName?: string;
  /** Microformats2 (`h-entry` / `e-content`) クラスを付与するか */
  enableMicroformats?: boolean;
  /** IndieWeb / Webmention 連携向けフラグ */
  enableWebmention?: boolean;
  /** 将来拡張用オプション */
  [key: string]: unknown;
}

/** 公開サイト閲覧側専用テーマ設定（リポジトリ内 JSON ファイルに保存） */
export interface WeBlogSiteThemeConfig {
  /** 適用するテーマパッケージ ID（既定: `"beercss-default"`） */
  activeThemeId: string;
  /** サイト既定のカラーモード */
  mode: WeBlogThemeMode;
  /** 閲覧者によるライト/ダーク切替 UI を許可するか */
  allowReaderToggle: boolean;
  /** プライマリカラー（HEX 等、任意） */
  primaryColor?: string;
  /** セカンダリカラー（HEX 等、任意） */
  secondaryColor?: string;
  /** 公開サイト向けカスタム CSS（任意） */
  customCss?: string;
  /** 記事一覧・詳細ページのレイアウト表示オプション */
  layout: WeBlogSiteThemeLayoutConfig;
  /** UraraCMS 互換オプション（任意） */
  urara?: WeBlogUraraThemeOptions;
}

/** 閲覧側ナビゲーションリンク項目 */
export interface WeBlogNavLink {
  label: string;
  href: string;
  external?: boolean;
}

/** 公開サイトテーマ設定取得結果 */
export interface WeBlogGetSiteThemeResult {
  ok: boolean;
  path: string;
  config?: WeBlogSiteThemeConfig;
  sha?: string;
  /** リポジトリ未作成により既定値へフォールバックした場合 `true` */
  isDefault?: boolean;
  message: string;
  status?: number;
}

/** 公開サイトテーマ設定保存オプション */
export interface WeBlogSaveSiteThemeOptions {
  /** 保存先リポジトリ内パス（既定: `"content/site-theme.json"`） */
  path?: string;
  /** 既存ファイル上書き更新時の Blob SHA */
  sha?: string;
  /** コミットメッセージ（省略時は自動生成） */
  commitMessage?: string;
}

/** 公開サイトテーマ設定保存結果 */
export interface WeBlogSaveSiteThemeResult {
  ok: boolean;
  path: string;
  sha?: string;
  message: string;
  status?: number;
}

/** Astro Content Collections 側の標準記事データ契約 */
export interface WeBlogArticleData {
  /** 記事タイトル */
  title?: string;
  /** 公開日（YYYY-MM-DD または Date） */
  date?: string | Date;
  /** 記事概要・ディスクリプション */
  description?: string;
  /** タグ一覧 */
  tags?: string[];
  /** カテゴリ名 */
  category?: string;
  /** 下書きフラグ（true の場合は公開一覧から除外） */
  draft?: boolean;
  /** 最終更新日（YYYY-MM-DD または Date） */
  updatedAt?: string | Date;
  /** カバー画像 URL またはパス */
  cover?: string;
  /** 著者名 */
  author?: string;
  /** 利用側サイト独自の拡張フィールド */
  [key: string]: unknown;
}

/** Astro Content Collections の記事エントリ型 */
export interface WeBlogArticleEntry {
  id: string;
  data: WeBlogArticleData;
  body?: string;
}

/** frontmatter 解析済みの Markdown 記事データ */
export interface WeBlogParsedArticle {
  data: WeBlogArticleData;
  body: string;
}

/** 記事投稿・更新入力データ */
export interface WeBlogPublishInput {
  /** 保存するファイル名（`.md` 省略時は自動付与） */
  slug: string;
  /** 既存ファイル更新時のリポジトリ内フルパス（`.mdx` 拡張子等の維持用・任意） */
  path?: string;
  /** 記事タイトル */
  title: string;
  /** 投稿日（YYYY-MM-DD） */
  date: string;
  /** Markdown 本文 */
  body: string;
  /** 投稿モード（省略時は `sha` 指定時 `"update"`、未指定時 `"create"`） */
  mode?: "create" | "update";
  /** 記事概要（任意） */
  description?: string;
  /** タグ一覧（任意） */
  tags?: string[];
  /** カテゴリ名（任意） */
  category?: string;
  /** 下書きフラグ（任意） */
  draft?: boolean;
  /** 最終更新日（YYYY-MM-DD、任意） */
  updatedAt?: string;
  /** カバー画像パス（任意） */
  cover?: string;
  /** 著者名（任意） */
  author?: string;
  /** 標準スキーマ外の未知 frontmatter フィールド（非破壊往復用・任意） */
  extraFrontmatter?: Record<string, unknown>;
  /** 既存ファイル上書き更新時に必須となる Blob SHA */
  sha?: string;
  /** コミットメッセージ（省略時は自動生成） */
  commitMessage?: string;
}

/** 記事投稿・更新結果 */
export interface WeBlogPublishResult {
  ok: boolean;
  path: string;
  message: string;
  /** 更新後の最新 Blob SHA（成功時） */
  sha?: string;
  /** 既存ファイルとの衝突により保存を中止した場合 `true` */
  conflict?: boolean;
  /** 新規作成衝突時に検出された既存ファイルの Blob SHA（任意） */
  existingSha?: string;
  /** GitHub API の HTTP ステータスコード */
  status?: number;
}

/** GitHub リポジトリ接続確認結果 */
export interface WeBlogConnectionResult {
  ok: boolean;
  message: string;
  defaultBranch?: string;
  permissions?: {
    push?: boolean;
    pull?: boolean;
    admin?: boolean;
  };
  status?: number;
}

/** CMS 記事一覧に表示する記事サマリー */
export interface WeBlogCmsArticleSummary {
  /** ファイル名（拡張子あり） */
  name: string;
  /** スラグ（拡張子除去済み） */
  slug: string;
  /** リポジトリ内のファイルパス */
  path: string;
  /** 最新の Blob SHA */
  sha: string;
  /** ファイルサイズ（バイト） */
  size: number;
  /** GitHub 上の閲覧 URL（任意） */
  htmlUrl?: string;
}

/** CMS で編集用に取得した記事詳細（SHA 含む） */
export interface WeBlogCmsArticleDetail {
  slug: string;
  path: string;
  sha: string;
  raw: string;
  data: WeBlogArticleData;
  body: string;
}

/** CMS 記事一覧取得結果 */
export interface WeBlogListArticlesResult {
  ok: boolean;
  items: WeBlogCmsArticleSummary[];
  message: string;
  status?: number;
}

/** CMS 個別記事取得結果 */
export interface WeBlogGetArticleResult {
  ok: boolean;
  article?: WeBlogCmsArticleDetail;
  message: string;
  status?: number;
}

/** 記事削除結果 */
export interface WeBlogDeleteResult {
  ok: boolean;
  path: string;
  message: string;
  status?: number;
}

/** 画像アップロード結果 */
export interface WeBlogUploadImageResult {
  ok: boolean;
  path: string;
  /** Markdown 記事内から参照しやすいパス */
  markdownPath: string;
  sha?: string;
  downloadUrl?: string;
  /** 同名画像ファイル衝突時に `true` */
  conflict?: boolean;
  message: string;
  status?: number;
}

/** 画像アップロードオプション */
export interface WeBlogUploadImageOptions {
  /** 画像保存先ディレクトリ（指定時は `assetsDir` より優先） */
  mediaDir?: string;
  /** 後方互換用アセットディレクトリ */
  assetsDir?: string;
  /** Markdown 埋め込み時の公開パスプレフィックス */
  mediaPublicPath?: string;
  /** コミットメッセージ */
  message?: string;
}

/** CMS ブラウザ下書き自動保存データ（PAT 等の秘密情報は絶対に含めない） */
export interface WeBlogCmsDraft {
  version: 1;
  savedAt: string;
  editingSha?: string;
  editingPath?: string;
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
  commitMessage: string;
  extraFrontmatter?: Record<string, unknown>;
}

/** CMS 未アップロード画像のローカル下書きプレビュー項目 */
export interface WeBlogLocalDraftImage {
  id: string;
  fileName: string;
  alt: string;
  mimeType: string;
  size: number;
  /** 本文へ仮挿入される安全な相対プレースホルダパス */
  placeholderPath: string;
  /** 安全なラスター画像のプレビュー用データ URL（SVG 等は空文字） */
  previewUrl: string;
  /** GitHub アップロード用の元バイナリ */
  bytes: Uint8Array;
}

/** 記事一覧フィルタリングオプション */
export interface WeBlogArticleListOptions {
  /** 下書き記事（`draft: true`）を含めるか（既定: `false`） */
  includeDrafts?: boolean;
}

/** タグと記事数の集計結果 */
export interface WeBlogTagCount {
  tag: string;
  count: number;
}

/** カテゴリと記事数の集計結果 */
export interface WeBlogCategoryCount {
  category: string;
  count: number;
}

/** ページネーション計算結果 */
export interface WeBlogPaginatedResult<T = WeBlogArticleEntry> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasPrev: boolean;
  hasNext: boolean;
}

/** 前後記事の参照ペア（時系列基準） */
export interface WeBlogAdjacentArticles {
  /** 1 つ古い記事 */
  prev: WeBlogArticleEntry | null;
  /** 1 つ新しい記事 */
  next: WeBlogArticleEntry | null;
}

/** 軽量クライアント検索用の記事インデックス項目 */
export interface WeBlogSearchIndexItem {
  id: string;
  title: string;
  description: string;
  date: string;
  tags: string[];
  category: string;
  excerpt: string;
  readingTimeMinutes: number;
  /** 正規化済みの全文検索用テキスト */
  searchText: string;
}

/** RSS / SEO 生成用のサイト共通メタ情報 */
export interface WeBlogSiteMeta {
  /** サイト名 */
  title: string;
  /** サイト概要 */
  description: string;
  /** サイトの基準 URL（例: `"https://example.com"`） */
  siteUrl: string;
  /** サイト言語コード（既定: `"ja"`） */
  language?: string;
  /** 記事ページのベースパス（既定: `"/article"`） */
  articleBasePath?: string;
  /** 既定の OGP 画像 URL またはサイト相対パス */
  defaultImage?: string;
  /** 既定の著者名 */
  author?: string;
  /** Twitter Card 種別（既定: `"summary_large_image"`） */
  twitterCard?: "summary" | "summary_large_image";
  /** Twitter / X のサイトアカウント（例: `"@_ankred"`） */
  twitterSite?: string;
}

/** HTML ヘッドおよび JSON-LD 出力用の SEO メタデータ */
export interface WeBlogSeoMeta {
  title: string;
  description: string;
  canonicalUrl: string;
  ogType: "website" | "article";
  ogTitle: string;
  ogDescription: string;
  ogUrl: string;
  ogSiteName: string;
  ogImage?: string;
  twitterCard: "summary" | "summary_large_image";
  twitterTitle: string;
  twitterDescription: string;
  twitterImage?: string;
  twitterSite?: string;
  publishedTime?: string;
  modifiedTime?: string;
  tags?: string[];
  /** Schema.org 準拠の JSON-LD オブジェクト（`WebSite` または `BlogPosting`） */
  jsonLd: Record<string, unknown>;
  /** `<script type="application/ld+json">` へそのまま安全に埋め込めるエスケープ済み JSON-LD 文字列 */
  jsonLdJson: string;
}
