# ARCHITECTURE — we-blog

> 本ドキュメントは `ank-architecture` により自動生成されます。手動追記は `<!-- manual:start -->` 〜 `<!-- manual:end -->` 内に記載してください。

## 1. 戦区サマリー & レイヤー別モジュール一覧

- 解析対象モジュール数: **27**
- 総行数: **9,249** 行
- 800 行超ファイル数: **0**
- doc 未記載の公開要素数: **0**

| レイヤー     | ファイル                                   | 行数 | 要約                                                                                     |
| :----------- | :----------------------------------------- | ---: | :--------------------------------------------------------------------------------------- |
| `root`       | `astro.config.mjs`                         |   10 | —                                                                                        |
| `scripts`    | `scripts/buildExports.ts`                  |  491 | `@ankred/we-blog` 公開用 ESM・Svelte・型定義パッケージビルダー (`dist/`)                 |
| `src`        | `src/astro.ts`                             |  112 | Astro Content Collections（`astro:content`）専用の記事取得アダプタ                       |
| `src/core`   | `src/core/blogArticle.ts`                  |  437 | 記事の公開判定・一覧絞り込み・ページネーション・検索インデックス生成ロジック             |
| `src/core`   | `src/core/draftStorage.ts`                 |  253 | CMS エディタ下書きの `localStorage` 自動保存・復元・秘密情報マスク管理                   |
| `src/core`   | `src/core/feedSeo.ts`                      |  383 | RSS XML / サイトマップ / SEO メタタグ・JSON-LD・FOUC 防止スクリプト生成                  |
| `src/core`   | `src/core/githubArticles.ts`               |  587 | GitHub Contents API を介したリポジトリ接続確認および記事 CRUD 操作                       |
| `src/core`   | `src/core/githubBase64.ts`                 |  326 | GitHub API 連携用の Base64 変換・秘密情報マスク・パス検証ユーティリティ                  |
| `src/core`   | `src/core/githubClient.ts`                 |  451 | GitHub Contents API を介して記事・画像・サイトテーマ設定を管理するファサードクライアント |
| `src/core`   | `src/core/githubHttp.ts`                   |  215 | GitHub Contents API の HTTP 通信・エラー整形・Web Storage 安全アクセスヘルパー           |
| `src/core`   | `src/core/githubMedia.ts`                  |  393 | GitHub Contents API を介した画像アップロードおよび公開サイトテーマ設定 JSON の読み書き   |
| `src/core`   | `src/core/index.ts`                        |  167 | `@ankred/we-blog/core` 純粋 TypeScript コア API のバレルエクスポート                     |
| `src/core`   | `src/core/markdown.ts`                     |  147 | Markdown 抜粋生成・読了時間推定・カーソル挿入ヘルパーおよび関連モジュール窓口            |
| `src/core`   | `src/core/markdownFrontmatter.ts`          |  609 | YAML frontmatter の非破壊パーサおよび Markdown 記事入出力ユーティリティ                  |
| `src/core`   | `src/core/markdownFrontmatterSerialize.ts` |  256 | YAML frontmatter シリアライザおよび Markdown 記事文字列ビルダー                          |
| `src/core`   | `src/core/markdownHtml.ts`                 |  730 | URL / HTML サニタイザおよび XSS 安全な Markdown プレビューレンダラ                       |
| `src/core`   | `src/core/themeCssSanitizer.ts`            |  475 | カスタム CSS および HTML `<script>` 埋込 JSON のサニタイズ・トークン検証ユーティリティ   |
| `src/core`   | `src/core/themeEngine.ts`                  |  584 | We-Blog テーマ設定の正規化・M3 カラーパレット生成・DOM 適用エンジン                      |
| `src/core`   | `src/core/themeRegistry.ts`                |  465 | 公開サイトテーマ登録レジストリと 3 層オーバーライド解決（template > theme > default）    |
| `src/core`   | `src/core/types.ts`                        |  398 | 記事を保存する対象 GitHub リポジトリ設定（外部注入）                                     |
| `src`        | `src/env.d.ts`                             |   23 | —                                                                                        |
| `src`        | `src/index.ts`                             |   23 | `@ankred/we-blog` ライブラリ公開エントリポイント（CMS・コア・デフォルトテーマ）          |
| `src/states` | `src/states/cmsState.svelte.ts`            |  791 | We-Blog 軽量ブラウザ CMS のリアクティブ状態管理（Svelte 5 Runes）                        |
| `src/states` | `src/states/cmsStateActions.ts`            |  492 | We-Blog CMS 状態管理の公開サイトテーマ同期・記事通信・画像添付アクション群               |
| `src/states` | `src/states/cmsStateHelpers.ts`            |  344 | We-Blog CMS 状態管理（`cmsState.svelte.ts`）向けの純粋ヘルパー・定数・型定義             |
| `src`        | `src/themeDefaults.ts`                     |   81 | 内蔵デフォルト閲覧テーマ（BeerCSS Default）のコンポーネント束と登録ヘルパー              |
| `root`       | `svelte.config.js`                         |    6 | —                                                                                        |

## 2. モジュール依存関係図

ローカル import 解析に基づくモジュール依存グラフです。

```mermaid
flowchart LR
  n_astro_config_mjs["astro.config.mjs"]
  n_scripts_buildExports_ts["scripts/buildExports.ts"]
  n_src_astro_ts["src/astro.ts"]
  n_src_core_blogArticle_ts["src/core/blogArticle.ts"]
  n_src_core_draftStorage_ts["src/core/draftStorage.ts"]
  n_src_core_feedSeo_ts["src/core/feedSeo.ts"]
  n_src_core_githubArticles_ts["src/core/githubArticles.ts"]
  n_src_core_githubBase64_ts["src/core/githubBase64.ts"]
  n_src_core_githubClient_ts["src/core/githubClient.ts"]
  n_src_core_githubHttp_ts["src/core/githubHttp.ts"]
  n_src_core_githubMedia_ts["src/core/githubMedia.ts"]
  n_src_core_index_ts["src/core/index.ts"]
  n_src_core_markdown_ts["src/core/markdown.ts"]
  n_src_core_markdownFrontmatter_ts["src/core/markdownFrontmatter.ts"]
  n_src_core_markdownFrontmatterSerialize_ts["src/core/markdownFrontmatterSerialize.ts"]
  n_src_core_markdownHtml_ts["src/core/markdownHtml.ts"]
  n_src_core_themeCssSanitizer_ts["src/core/themeCssSanitizer.ts"]
  n_src_core_themeEngine_ts["src/core/themeEngine.ts"]
  n_src_core_themeRegistry_ts["src/core/themeRegistry.ts"]
  n_src_core_types_ts["src/core/types.ts"]
  n_src_env_d_ts["src/env.d.ts"]
  n_src_index_ts["src/index.ts"]
  n_src_states_cmsState_svelte_ts["src/states/cmsState.svelte.ts"]
  n_src_states_cmsStateActions_ts["src/states/cmsStateActions.ts"]
  n_src_states_cmsStateHelpers_ts["src/states/cmsStateHelpers.ts"]
  n_src_themeDefaults_ts["src/themeDefaults.ts"]
  n_svelte_config_js["svelte.config.js"]
  n_src_astro_ts --> n_src_core_blogArticle_ts
  n_src_astro_ts --> n_src_core_types_ts
  n_src_core_blogArticle_ts --> n_src_core_markdown_ts
  n_src_core_blogArticle_ts --> n_src_core_types_ts
  n_src_core_draftStorage_ts --> n_src_core_githubClient_ts
  n_src_core_draftStorage_ts --> n_src_core_markdown_ts
  n_src_core_draftStorage_ts --> n_src_core_types_ts
  n_src_core_feedSeo_ts --> n_src_core_blogArticle_ts
  n_src_core_feedSeo_ts --> n_src_core_markdown_ts
  n_src_core_feedSeo_ts --> n_src_core_themeEngine_ts
  n_src_core_feedSeo_ts --> n_src_core_types_ts
  n_src_core_githubArticles_ts --> n_src_core_githubBase64_ts
  n_src_core_githubArticles_ts --> n_src_core_githubHttp_ts
  n_src_core_githubArticles_ts --> n_src_core_markdown_ts
  n_src_core_githubArticles_ts --> n_src_core_types_ts
  n_src_core_githubClient_ts --> n_src_core_githubArticles_ts
  n_src_core_githubClient_ts --> n_src_core_githubBase64_ts
  n_src_core_githubClient_ts --> n_src_core_githubHttp_ts
  n_src_core_githubClient_ts --> n_src_core_githubMedia_ts
  n_src_core_githubClient_ts --> n_src_core_markdown_ts
  n_src_core_githubClient_ts --> n_src_core_types_ts
  n_src_core_githubHttp_ts --> n_src_core_githubBase64_ts
  n_src_core_githubHttp_ts --> n_src_core_types_ts
  n_src_core_githubMedia_ts --> n_src_core_githubBase64_ts
  n_src_core_githubMedia_ts --> n_src_core_githubHttp_ts
  n_src_core_githubMedia_ts --> n_src_core_themeEngine_ts
  n_src_core_githubMedia_ts --> n_src_core_types_ts
  n_src_core_index_ts --> n_src_core_blogArticle_ts
  n_src_core_index_ts --> n_src_core_draftStorage_ts
  n_src_core_index_ts --> n_src_core_feedSeo_ts
  n_src_core_index_ts --> n_src_core_githubClient_ts
  n_src_core_index_ts --> n_src_core_markdown_ts
  n_src_core_index_ts --> n_src_core_themeEngine_ts
  n_src_core_index_ts --> n_src_core_themeRegistry_ts
  n_src_core_index_ts --> n_src_core_types_ts
  n_src_core_markdownFrontmatterSerialize_ts --> n_src_core_types_ts
  n_src_core_markdownFrontmatter_ts --> n_src_core_markdownFrontmatterSerialize_ts
  n_src_core_markdownFrontmatter_ts --> n_src_core_types_ts
  n_src_core_markdown_ts --> n_src_core_markdownFrontmatter_ts
  n_src_core_markdown_ts --> n_src_core_markdownHtml_ts
  n_src_core_themeEngine_ts --> n_src_core_themeCssSanitizer_ts
  n_src_core_themeEngine_ts --> n_src_core_types_ts
  n_src_core_themeRegistry_ts --> n_src_core_themeEngine_ts
  n_src_core_themeRegistry_ts --> n_src_core_types_ts
  n_src_index_ts --> n_src_core_index_ts
  n_src_index_ts --> n_src_themeDefaults_ts
  n_src_states_cmsStateActions_ts --> n_src_core_githubClient_ts
  n_src_states_cmsStateActions_ts --> n_src_core_types_ts
  n_src_states_cmsStateActions_ts --> n_src_states_cmsStateHelpers_ts
  n_src_states_cmsStateHelpers_ts --> n_src_core_blogArticle_ts
  n_src_states_cmsStateHelpers_ts --> n_src_core_githubClient_ts
  n_src_states_cmsStateHelpers_ts --> n_src_core_markdown_ts
  n_src_states_cmsStateHelpers_ts --> n_src_core_themeEngine_ts
  n_src_states_cmsStateHelpers_ts --> n_src_core_types_ts
  n_src_states_cmsState_svelte_ts --> n_src_core_draftStorage_ts
  n_src_states_cmsState_svelte_ts --> n_src_core_githubClient_ts
  n_src_states_cmsState_svelte_ts --> n_src_core_markdown_ts
  n_src_states_cmsState_svelte_ts --> n_src_core_themeEngine_ts
  n_src_states_cmsState_svelte_ts --> n_src_core_types_ts
  n_src_states_cmsState_svelte_ts --> n_src_states_cmsStateActions_ts
  n_src_states_cmsState_svelte_ts --> n_src_states_cmsStateHelpers_ts
  n_src_themeDefaults_ts --> n_src_core_themeEngine_ts
  n_src_themeDefaults_ts --> n_src_core_themeRegistry_ts
```

## 3. 公開型・Discriminated Union・Rust 型カタログ

| 種別                  | 型名                           | ファイル                        | 説明                                                                                         |
| :-------------------- | :----------------------------- | :------------------------------ | :------------------------------------------------------------------------------------------- |
| `interface`           | `BuildExportsOptions`          | `scripts/buildExports.ts`       | `buildWeBlogExports` のオプション                                                            |
| `interface`           | `WeBlogDashboardProps`         | `scripts/buildExports.ts`       | Dashboard コンポーネントが受け取る Props                                                     |
| `type`                | `WeBlogAstroCollectionName`    | `src/astro.ts`                  | 利用側 Astro の `getCollection` 第一引数型（`keyof DataEntryMap`）に整合するコレクション名型 |
| `interface`           | `WeBlogAstroCollectionOptions` | `src/astro.ts`                  | Astro Content Collections 取得用のオプション                                                 |
| `discriminated-union` | `WeBlogPaginationItem`         | `src/core/blogArticle.ts`       | ページネーション描画用アイテム（ページ番号または省略記号）                                   |
| `interface`           | `WeBlogPageHeadContext`        | `src/core/feedSeo.ts`           | 公開ページ共通 `<head>` 生成に必要な計算済みコンテキスト                                     |
| `type`                | `FetchLike`                    | `src/core/githubHttp.ts`        | fetch 互換の関数型（標準 fetch およびテスト用モック対応）                                    |
| `interface`           | `KeyValueStorage`              | `src/core/githubHttp.ts`        | Storage 抽象（ブラウザ `localStorage` / `sessionStorage` およびテスト用モック対応）          |
| `interface`           | `GitHubErrorPayload`           | `src/core/githubHttp.ts`        | GitHub API エラーレスポンスの部分型                                                          |
| `interface`           | `GitHubContentItem`            | `src/core/githubHttp.ts`        | GitHub Contents API の単一アイテムレスポンス部分型                                           |
| `interface`           | `GitHubWriteResponse`          | `src/core/githubHttp.ts`        | GitHub Contents PUT レスポンス部分型                                                         |
| `interface`           | `GitHubRepoResponse`           | `src/core/githubHttp.ts`        | GitHub Repo メタデータ部分型                                                                 |
| `interface`           | `RenderPreviewOptions`         | `src/core/markdownHtml.ts`      | プレビューレンダリング時の追加オプション                                                     |
| `type`                | `WeBlogThemeSlotName`          | `src/core/themeRegistry.ts`     | 閲覧側テーマが提供する 10 標準スロット名                                                     |
| `type`                | `WeBlogThemeSourceFormat`      | `src/core/themeRegistry.ts`     | テーマパッケージの出典形式                                                                   |
| `type`                | `WeBlogThemeLayer`             | `src/core/themeRegistry.ts`     | WordPress 式階層解決の解決元レイヤー                                                         |
| `interface`           | `WeBlogThemeTokens`            | `src/core/themeRegistry.ts`     | 閲覧側テーマの CSS 変数トークンマップ                                                        |
| `interface`           | `WeBlogReaderThemeToggleProps` | `src/core/themeRegistry.ts`     | `ReaderThemeToggle` スロットの Props                                                         |
| `interface`           | `WeBlogSiteHeaderProps`        | `src/core/themeRegistry.ts`     | `SiteHeader` スロットの Props                                                                |
| `interface`           | `WeBlogSiteFooterProps`        | `src/core/themeRegistry.ts`     | `SiteFooter` スロットの Props                                                                |
| `interface`           | `WeBlogSiteShellProps`         | `src/core/themeRegistry.ts`     | `SiteShell` スロットの Props                                                                 |
| `interface`           | `WeBlogTagListProps`           | `src/core/themeRegistry.ts`     | `TagList` スロットの Props                                                                   |
| `interface`           | `WeBlogArticleCardProps`       | `src/core/themeRegistry.ts`     | `ArticleCard` スロットの Props                                                               |
| `interface`           | `WeBlogArticleListViewProps`   | `src/core/themeRegistry.ts`     | `ArticleListView` スロットの Props                                                           |
| `interface`           | `WeBlogArticleDetailViewProps` | `src/core/themeRegistry.ts`     | `ArticleDetailView` スロットの Props                                                         |
| `interface`           | `WeBlogPaginationNavProps`     | `src/core/themeRegistry.ts`     | `PaginationNav` スロットの Props                                                             |
| `interface`           | `WeBlogSearchBoxProps`         | `src/core/themeRegistry.ts`     | `SearchBox` スロットの Props                                                                 |
| `interface`           | `WeBlogThemeSlotPropsMap`      | `src/core/themeRegistry.ts`     | スロット名と Props 型の対応マップ                                                            |
| `type`                | `WeBlogThemeSlots`             | `src/core/themeRegistry.ts`     | 閲覧側 UI の全 10 スロットコンポーネントマップ                                               |
| `interface`           | `WeBlogThemePackage`           | `src/core/themeRegistry.ts`     | 閲覧側テーマパッケージ定義（部分オーバーライド可能）                                         |
| `interface`           | `WeBlogCompleteThemePackage`   | `src/core/themeRegistry.ts`     | 全 10 スロットを完備した親テーマ（既定テーマ）パッケージ型                                   |
| `interface`           | `WeBlogTemplateOverrides`      | `src/core/themeRegistry.ts`     | 利用側テンプレートから渡す最優先オーバーライド設定                                           |
| `interface`           | `WeBlogResolvedTheme`          | `src/core/themeRegistry.ts`     | `resolveTheme` が返却する最終解決済みテーマと診断メタデータ                                  |
| `interface`           | `ResolveThemeOptions`          | `src/core/themeRegistry.ts`     | `resolveTheme` 関数への入力オプション                                                        |
| `interface`           | `WeBlogRepoConfig`             | `src/core/types.ts`             | 記事を保存する対象 GitHub リポジトリ設定（外部注入）                                         |
| `type`                | `WeBlogStorageMode`            | `src/core/types.ts`             | 認証トークン等の保存先ストレージ種別                                                         |
| `type`                | `WeBlogThemeMode`              | `src/core/types.ts`             | 管理画面・公開サイト共通のカラーモード                                                       |
| `type`                | `WeBlogThemePreset`            | `src/core/types.ts`             | 管理画面の UI テーマプリセット                                                               |
| `interface`           | `WeBlogCmsThemeConfig`         | `src/core/types.ts`             | 管理画面専用テーマ設定（編集者個人のブラウザストレージに保存）                               |
| `interface`           | `WeBlogSiteThemeLayoutConfig`  | `src/core/types.ts`             | 公開サイトのレイアウト表示設定                                                               |
| `interface`           | `WeBlogSiteThemeConfig`        | `src/core/types.ts`             | 公開サイト閲覧側専用テーマ設定（リポジトリ内 JSON ファイルに保存）                           |
| `interface`           | `WeBlogNavLink`                | `src/core/types.ts`             | 閲覧側ナビゲーションリンク項目                                                               |
| `type`                | `WeBlogGetSiteThemeResult`     | `src/core/types.ts`             | 公開サイトテーマ設定取得結果                                                                 |
| `interface`           | `WeBlogSaveSiteThemeOptions`   | `src/core/types.ts`             | 公開サイトテーマ設定保存オプション                                                           |
| `type`                | `WeBlogSaveSiteThemeResult`    | `src/core/types.ts`             | 公開サイトテーマ設定保存結果                                                                 |
| `interface`           | `WeBlogArticleData`            | `src/core/types.ts`             | Astro Content Collections 側の標準記事データ契約                                             |
| `interface`           | `WeBlogArticleEntry`           | `src/core/types.ts`             | Astro Content Collections の記事エントリ型                                                   |
| `interface`           | `WeBlogParsedArticle`          | `src/core/types.ts`             | frontmatter 解析済みの Markdown 記事データ                                                   |
| `interface`           | `WeBlogPublishInput`           | `src/core/types.ts`             | 記事投稿・更新入力データ                                                                     |
| `type`                | `WeBlogPublishResult`          | `src/core/types.ts`             | 記事投稿・更新結果                                                                           |
| `type`                | `WeBlogConnectionResult`       | `src/core/types.ts`             | GitHub リポジトリ接続確認結果                                                                |
| `interface`           | `WeBlogCmsArticleSummary`      | `src/core/types.ts`             | CMS 記事一覧に表示する記事サマリー                                                           |
| `interface`           | `WeBlogCmsArticleDetail`       | `src/core/types.ts`             | CMS で編集用に取得した記事詳細（SHA 含む）                                                   |
| `type`                | `WeBlogListArticlesResult`     | `src/core/types.ts`             | CMS 記事一覧取得結果                                                                         |
| `type`                | `WeBlogGetArticleResult`       | `src/core/types.ts`             | CMS 個別記事取得結果                                                                         |
| `type`                | `WeBlogDeleteResult`           | `src/core/types.ts`             | 記事削除結果                                                                                 |
| `type`                | `WeBlogUploadImageResult`      | `src/core/types.ts`             | 画像アップロード結果                                                                         |
| `interface`           | `WeBlogUploadImageOptions`     | `src/core/types.ts`             | 画像アップロードオプション                                                                   |
| `interface`           | `WeBlogCmsDraft`               | `src/core/types.ts`             | CMS ブラウザ下書き自動保存データ（PAT 等の秘密情報は絶対に含めない）                         |
| `interface`           | `WeBlogLocalDraftImage`        | `src/core/types.ts`             | CMS 未アップロード画像のローカル下書きプレビュー項目                                         |
| `interface`           | `WeBlogArticleListOptions`     | `src/core/types.ts`             | 記事一覧フィルタリングオプション                                                             |
| `type`                | `WeBlogTagCount`               | `src/core/types.ts`             | タグと記事数の集計結果                                                                       |
| `type`                | `WeBlogCategoryCount`          | `src/core/types.ts`             | カテゴリと記事数の集計結果                                                                   |
| `interface`           | `WeBlogPaginatedResult`        | `src/core/types.ts`             | ページネーション計算結果                                                                     |
| `interface`           | `WeBlogAdjacentArticles`       | `src/core/types.ts`             | 前後記事の参照ペア（時系列基準）                                                             |
| `interface`           | `WeBlogSearchIndexItem`        | `src/core/types.ts`             | 軽量クライアント検索用の記事インデックス項目                                                 |
| `interface`           | `WeBlogSiteMeta`               | `src/core/types.ts`             | RSS / SEO 生成用のサイト共通メタ情報                                                         |
| `interface`           | `WeBlogSeoMeta`                | `src/core/types.ts`             | HTML ヘッドおよび JSON-LD 出力用の SEO メタデータ                                            |
| `interface`           | `AstroCollectionEntry`         | `src/env.d.ts`                  | Astro コンテンツコレクションの単一エントリ契約                                               |
| `type`                | `DataEntryMap`                 | `src/env.d.ts`                  | コレクション名ごとのエントリマップ型                                                         |
| `type`                | `CmsStatusFn`                  | `src/states/cmsStateActions.ts` | ステータス通知コールバック                                                                   |
| `interface`           | `CmsSiteThemeState`            | `src/states/cmsStateActions.ts` | 公開サイトテーマ同期アクションが必要とする状態・依存                                         |
| `interface`           | `CmsSiteThemeDeps`             | `src/states/cmsStateActions.ts` | 公開サイトテーマ同期アクションの外部操作コンテキスト                                         |
| `interface`           | `CmsImageState`                | `src/states/cmsStateActions.ts` | 画像添付・一括アップロードアクションが必要とする状態                                         |
| `interface`           | `CmsImageDeps`                 | `src/states/cmsStateActions.ts` | 画像添付・一括アップロードアクションの外部操作コンテキスト                                   |
| `interface`           | `CmsArticleActionState`        | `src/states/cmsStateActions.ts` | 記事一覧・接続確認・送信・削除アクションが必要とする状態                                     |
| `interface`           | `CmsArticleActionDeps`         | `src/states/cmsStateActions.ts` | 記事アクションの外部操作コンテキスト                                                         |
| `type`                | `CmsTabId`                     | `src/states/cmsStateHelpers.ts` | CMS 管理画面のタブ識別子                                                                     |
| `interface`           | `CmsSiteThemeChoice`           | `src/states/cmsStateHelpers.ts` | CMS 設定画面で選択候補として表示する公開サイトテーマ項目                                     |
| `interface`           | `CmsEditorFormFields`          | `src/states/cmsStateHelpers.ts` | エディタフォームへ反映する記事フィールド構造                                                 |

## 4. 公開関数・Tauri コマンド仕様一覧

| 種別       | シグネチャ                                                                                                                                                                      | ファイル                                   | 説明                                                                                                             |
| :--------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :----------------------------------------- | :--------------------------------------------------------------------------------------------------------------- |
| `function` | `export async function buildWeBlogExports( rootDir: string = path.resolve(import.meta.dir, ".."), options: BuildExportsOptions =`                                               | `scripts/buildExports.ts`                  | `src/` から公開用 `dist/`（純粋 ESM JS・Runes `.svelte.js`・TS 除去済み `.svelte`・`.d.ts`）を生成する           |
| `function` | `export function toArticleTimestamp(value: string \| Date \| undefined): number`                                                                                                | `src/core/blogArticle.ts`                  | 記事の日付値を Unix ミリ秒へ変換する（不正・未設定時は 0）                                                       |
| `function` | `export function formatArticleDate(value: string \| Date \| undefined): string`                                                                                                 | `src/core/blogArticle.ts`                  | 記事の日付値を YYYY-MM-DD 形式の文字列へ正規化する                                                               |
| `function` | `export function isDraftArticle(entry: WeBlogArticleEntry): boolean`                                                                                                            | `src/core/blogArticle.ts`                  | 記事が下書き（公開ビルド除外対象）かを判定する                                                                   |
| `function` | `export function filterAndSortArticles( articles: readonly WeBlogArticleEntry[], options?: WeBlogArticleListOptions, ): WeBlogArticleEntry[]`                                   | `src/core/blogArticle.ts`                  | 下書き除外と公開日降順ソートを適用した記事一覧を返す                                                             |
| `function` | `export function getAllTags( articles: readonly WeBlogArticleEntry[], options?: WeBlogArticleListOptions, ): WeBlogTagCount[]`                                                  | `src/core/blogArticle.ts`                  | 記事一覧から全タグと記事件数を集計し、件数降順・タグ名昇順で返す                                                 |
| `function` | `export function getArticlesByTag( articles: readonly WeBlogArticleEntry[], tag: string, options?: WeBlogArticleListOptions, ): WeBlogArticleEntry[]`                           | `src/core/blogArticle.ts`                  | 指定タグを持つ記事を日付降順で抽出する                                                                           |
| `function` | `export function getAllCategories( articles: readonly WeBlogArticleEntry[], options?: WeBlogArticleListOptions, ): WeBlogCategoryCount[]`                                       | `src/core/blogArticle.ts`                  | 記事一覧から全カテゴリと記事件数を集計し、件数降順・カテゴリ名昇順で返す                                         |
| `function` | `export function getArticlesByCategory( articles: readonly WeBlogArticleEntry[], category: string, options?: WeBlogArticleListOptions, ): WeBlogArticleEntry[]`                 | `src/core/blogArticle.ts`                  | 指定カテゴリに属する記事を日付降順で抽出する                                                                     |
| `function` | `export function paginateArticles<T = WeBlogArticleEntry>( articles: readonly T[], pageSize: number, page: number, ): WeBlogPaginatedResult<T>`                                 | `src/core/blogArticle.ts`                  | 配列を指定件数・ページ番号でページネーション分割する                                                             |
| `function` | `export function buildPaginationItems( currentPage: number, totalPages: number, siblingCount = 1, ): WeBlogPaginationItem[]`                                                    | `src/core/blogArticle.ts`                  | 大量ページ時に先頭・末尾・現在ページ周辺を残し、2 ページ以上の区間を省略記号（`...`）へ集約する                  |
| `function` | `export function getAdjacentArticles( articles: readonly WeBlogArticleEntry[], slug: string, options?: WeBlogArticleListOptions, ): WeBlogAdjacentArticles`                     | `src/core/blogArticle.ts`                  | 指定スラグの前後記事を取得する                                                                                   |
| `function` | `export function getAdjacentPosts( articles: readonly WeBlogArticleEntry[], slug: string, options?: WeBlogArticleListOptions, ): WeBlogAdjacentArticles`                        | `src/core/blogArticle.ts`                  | 指定スラグの前後記事を取得する（`getAdjacentArticles` の別名）                                                   |
| `function` | `export function getRelatedArticles( articles: readonly WeBlogArticleEntry[], targetSlug: string, limit = 4, options?: WeBlogArticleListOptions,`                               | `src/core/blogArticle.ts`                  | タグとカテゴリの類似度に基づいて関連記事を抽出する                                                               |
| `function` | `export function buildSearchIndex( articles: readonly WeBlogArticleEntry[], options?: WeBlogArticleListOptions, ): WeBlogSearchIndexItem[]`                                     | `src/core/blogArticle.ts`                  | 記事配列からクライアント側軽量検索用のインデックスを構築する                                                     |
| `function` | `export function searchArticles( index: readonly WeBlogSearchIndexItem[], query: string, tag?: string, ): WeBlogSearchIndexItem[]`                                              | `src/core/blogArticle.ts`                  | 検索インデックスからクエリ（空白区切り AND 検索）および任意タグで記事を絞り込む                                  |
| `function` | `export function hasMeaningfulDraftContent( draft: Partial<WeBlogCmsDraft> \| null \| undefined, ): boolean`                                                                    | `src/core/draftStorage.ts`                 | 下書き入力に保存する価値のある編集内容が含まれているか判定する                                                   |
| `function` | `export function buildSafeCmsDraft( input: Omit<WeBlogCmsDraft, "version" \| "savedAt"> &`                                                                                      | `src/core/draftStorage.ts`                 | 任意入力から PAT を一切含まない安全な `WeBlogCmsDraft` を構築する                                                |
| `function` | `export function escapeXml(value: string): string`                                                                                                                              | `src/core/feedSeo.ts`                      | XML 1.0 禁止制御文字を除去し、XML 特殊文字を実体参照へエスケープする                                             |
| `function` | `export function serializeJsonLd(jsonLd: Record<string, unknown>): string`                                                                                                      | `src/core/feedSeo.ts`                      | JSON-LD オブジェクトを `<script type="application/ld+json">` へ安全に埋め込める文字列へシリアライズする          |
| `function` | `export function resolveSiteUrl(siteUrl: string, pathOrUrl: string): string`                                                                                                    | `src/core/feedSeo.ts`                      | 相対または絶対パスをサイト基準の安全な絶対 URL（`http:` / `https:`）へ解決する                                   |
| `function` | `export function resolveArticleUrl( siteMeta: WeBlogSiteMeta, slug: string, ): string`                                                                                          | `src/core/feedSeo.ts`                      | 記事スラグから正規化された絶対記事 URL を組み立てる                                                              |
| `function` | `export function generateRssXml( siteMeta: WeBlogSiteMeta, articles: readonly WeBlogArticleEntry[], options?:`                                                                  | `src/core/feedSeo.ts`                      | XML エスケープ済みの RSS 2.0 フィード XML 文字列を生成する                                                       |
| `function` | `export function buildSeoMeta( siteMeta: WeBlogSiteMeta, article?: WeBlogArticleEntry, ): WeBlogSeoMeta`                                                                        | `src/core/feedSeo.ts`                      | サイトまたは記事ページ向けの OGP / Twitter Card / Canonical / JSON-LD メタデータを生成する                       |
| `function` | `export function resolvePageHeadContext(options:`                                                                                                                               | `src/core/feedSeo.ts`                      | サイトメタ・任意の記事・公開サイトテーマ設定から Astro レイアウト共通の `<head>` 情報を組み立てる                |
| `function` | `export function resolveArticlePath( repoConfig: WeBlogRepoConfig, slugOrPath: string, ): string`                                                                               | `src/core/githubArticles.ts`               | 記事のスラグまたはフルパスをリポジトリ内パスへ解決する                                                           |
| `function` | `export async function verifyConnectionOp( repoConfig: WeBlogRepoConfig, token: string, fetchImpl: FetchLike = fetch, ): Promise<WeBlogConnectionResult>`                       | `src/core/githubArticles.ts`               | 対象リポジトリへの接続・認証および書き込み権限を確認する                                                         |
| `function` | `export async function listArticlesOp( repoConfig: WeBlogRepoConfig, token: string, fetchImpl: FetchLike = fetch, ): Promise<WeBlogListArticlesResult>`                         | `src/core/githubArticles.ts`               | 指定ディレクトリの Markdown 記事一覧を取得する                                                                   |
| `function` | `export async function getArticleOp( repoConfig: WeBlogRepoConfig, token: string, slugOrPath: string, fetchImpl: FetchLike = fetch,`                                            | `src/core/githubArticles.ts`               | 個別記事の本文・frontmatter・SHA を取得する                                                                      |
| `function` | `export async function publishArticleOp( repoConfig: WeBlogRepoConfig, token: string, input: WeBlogPublishInput, fetchImpl: FetchLike = fetch,`                                 | `src/core/githubArticles.ts`               | 指定リポジトリへ Markdown 記事を作成（または `sha` 指定で上書き更新）する                                        |
| `function` | `export async function deleteArticleOp( repoConfig: WeBlogRepoConfig, token: string, pathOrSlug: string, sha: string,`                                                          | `src/core/githubArticles.ts`               | 指定リポジトリの記事ファイルを削除する                                                                           |
| `function` | `export function encodeBytesToBase64(bytes: Uint8Array): string`                                                                                                                | `src/core/githubBase64.ts`                 | バイト列を Base64 文字列へエンコードする                                                                         |
| `function` | `export function encodeUtf8ToBase64(text: string): string`                                                                                                                      | `src/core/githubBase64.ts`                 | UTF-8 文字列（日本語を含む）を安全に Base64 エンコードする                                                       |
| `function` | `export function decodeBase64ToUtf8(base64: string): string`                                                                                                                    | `src/core/githubBase64.ts`                 | Base64 文字列（改行・空白を含む GitHub API レスポンス対応）を UTF-8 文字列へデコードする                         |
| `function` | `export function encodeGitHubPath(path: string): string`                                                                                                                        | `src/core/githubBase64.ts`                 | リポジトリ内パスをスラッシュ区切りのセグメント単位で URL エンコードする                                          |
| `function` | `export function sanitizeSecretFromText( text: string, extraSecrets?: readonly string[], ): string`                                                                             | `src/core/githubBase64.ts`                 | エラーメッセージやログ出力から GitHub PAT・Bearer トークン等の秘密情報を `[REDACTED]` へ完全マスクする           |
| `function` | `export function isValidGitHubOwner(owner: string): boolean`                                                                                                                    | `src/core/githubBase64.ts`                 | GitHub オーナー名（ユーザー / Org）の厳格検証                                                                    |
| `function` | `export function isValidGitHubRepo(repo: string): boolean`                                                                                                                      | `src/core/githubBase64.ts`                 | GitHub リポジトリ名の厳格検証（パストラバーサル `.` / `..` や制御文字を遮断）                                    |
| `function` | `export function isValidGitBranchName(branch: string): boolean`                                                                                                                 | `src/core/githubBase64.ts`                 | Git ブランチ名の安全検証                                                                                         |
| `function` | `export function sanitizePathSegment(raw: string, errorMessage: string): string`                                                                                                | `src/core/githubBase64.ts`                 | パス文字列を正規化しパストラバーサルを検証する                                                                   |
| `function` | `export function sanitizeDirectoryPath( rawDir: string \| undefined, fallback: string, errorMessage: string, ): string`                                                         | `src/core/githubBase64.ts`                 | ディレクトリパスを正規化しパストラバーサルを検証する（空文字はルートとして許容）                                 |
| `function` | `export function sanitizeSiteThemePath(rawPath: string): string`                                                                                                                | `src/core/githubBase64.ts`                 | 公開サイトテーマ設定パスの厳格検証（`.json` 拡張子必須・パストラバーサルおよび `.git`/`.github` 配下禁止）       |
| `function` | `export function buildArticleFilePath(contentDir: string, slug: string): string`                                                                                                | `src/core/githubBase64.ts`                 | 記事スラグと格納ディレクトリからパストラバーサルを除外した安全な保存パスを構築する                               |
| `function` | `export function buildAssetFilePath(mediaDir: string, fileName: string): string`                                                                                                | `src/core/githubBase64.ts`                 | 画像ファイル名と格納ディレクトリから安全なアセット保存パスを構築する                                             |
| `function` | `export function normalizeMediaPublicPath( rawPublicPath: string, errorMessage = "有効な公開メディアパス（mediaPublicPath）を指定してください", ): string`                      | `src/core/githubBase64.ts`                 | `mediaPublicPath` プレフィックスを正規化しパストラバーサル・危険スキームを拒否する                               |
| `function` | `export function buildMediaPublicPath( repoPath: string, mediaPublicPath?: string, ): string`                                                                                   | `src/core/githubBase64.ts`                 | アセットのリポジトリパスと `mediaPublicPath` から Markdown 埋め込み用パスを導出する                              |
| `function` | `export function stripMarkdownExtension(fileName: string): string`                                                                                                              | `src/core/githubBase64.ts`                 | ファイル名から拡張子を除去したスラグを抽出する                                                                   |
| `function` | `export function safeGetGlobalStorage( kind: "localStorage" \| "sessionStorage", ): KeyValueStorage \| null`                                                                    | `src/core/githubHttp.ts`                   | グローバル Web Storage 参照を SecurityError 耐性付きで取得する                                                   |
| `function` | `export function safeStorageGet( storage: KeyValueStorage \| null, key: string, ): string \| null`                                                                              | `src/core/githubHttp.ts`                   | ストレージ読取（例外時は null）                                                                                  |
| `function` | `export function safeStorageSet( storage: KeyValueStorage \| null, key: string, value: string, ): boolean`                                                                      | `src/core/githubHttp.ts`                   | ストレージ書込（QuotaExceededError / SecurityError 耐性）                                                        |
| `function` | `export function safeStorageRemove( storage: KeyValueStorage \| null, key: string, ): void`                                                                                     | `src/core/githubHttp.ts`                   | ストレージ削除（例外時は無視）                                                                                   |
| `function` | `export function buildAuthHeaders( cleanToken: string, hasJsonBody = false, ): Record<string, string>`                                                                          | `src/core/githubHttp.ts`                   | GitHub API リクエスト用の共通ヘッダーを構築する                                                                  |
| `function` | `export async function readGitHubErrorMessage( response: Response, extraSecrets?: readonly string[], ): Promise<string>`                                                        | `src/core/githubHttp.ts`                   | GitHub API エラーレスポンスから PAT をマスクした安全なエラーメッセージを取り出す                                 |
| `function` | `export function formatSafeErrorMessage( err: unknown, extraSecrets?: readonly string[], ): string`                                                                             | `src/core/githubHttp.ts`                   | 例外オブジェクトから PAT をマスクした安全なエラー文字列を生成する                                                |
| `function` | `export function validateGitHubCredentials( repoConfig: WeBlogRepoConfig, token: string, ): \|`                                                                                 | `src/core/githubHttp.ts`                   | 共通の owner / repo / branch / token バリデーション                                                              |
| `function` | `export async function uploadImageOp( repoConfig: WeBlogRepoConfig, token: string, fileName: string, bytes: Uint8Array,`                                                        | `src/core/githubMedia.ts`                  | 画像バイナリを Base64 エンコードしてリポジトリの `mediaDir` へアップロードする                                   |
| `function` | `export async function getSiteThemeConfigOp( repoConfig: WeBlogRepoConfig, token: string, path = DEFAULT_SITE_THEME_PATH, fetchImpl: FetchLike = fetch,`                        | `src/core/githubMedia.ts`                  | リポジトリ内の公開サイトテーマ設定 JSON（既定 `content/site-theme.json`）を取得する                              |
| `function` | `export async function saveSiteThemeConfigOp( repoConfig: WeBlogRepoConfig, token: string, config: WeBlogSiteThemeConfig, options?: WeBlogSaveSiteThemeOptions,`                | `src/core/githubMedia.ts`                  | 公開サイトテーマ設定 JSON（既定 `content/site-theme.json`）をリポジトリへ作成または上書き更新する                |
| `function` | `export function extractExcerpt(markdown: string, maxLength = 140): string`                                                                                                     | `src/core/markdown.ts`                     | Markdown 本文から装飾を除去した自動抜粋を生成する                                                                |
| `function` | `export function estimateReadingTimeMinutes(markdown: string): number`                                                                                                          | `src/core/markdown.ts`                     | 日本語文字数（500字/分）と英単語数（200語/分）から読了目安時間（分）を算出する                                   |
| `function` | `export function insertMarkdownAtCursor( body: string, snippet: string, selectionStart?: number, selectionEnd?: number,`                                                        | `src/core/markdown.ts`                     | Markdown 本文の指定カーソル位置（省略時は末尾）へスニペットを挿入し、更新後テキストと新カーソル位置を返す        |
| `function` | `export function extractExtraFrontmatter( data: WeBlogArticleData, ): Record<string, unknown>`                                                                                  | `src/core/markdownFrontmatter.ts`          | 記事データから標準スキーマ外の未知 frontmatter フィールドを抽出する                                              |
| `function` | `export function unescapeYamlString(value: string): string`                                                                                                                     | `src/core/markdownFrontmatter.ts`          | YAML ダブルクォート内のエスケープシーケンスを復元する                                                            |
| `function` | `export function parseArticleMarkdown(raw: string): WeBlogParsedArticle`                                                                                                        | `src/core/markdownFrontmatter.ts`          | frontmatter 付き Markdown 記事文字列をパースし、メタデータと本文に分離する                                       |
| `function` | `export function stripLeadingFrontmatterIfValid(markdown: string): string`                                                                                                      | `src/core/markdownFrontmatter.ts`          | 先頭ブロックが正当な YAML フロントマターの場合のみ剥離した本文を返す                                             |
| `function` | `export function escapeYamlString(value: string): string`                                                                                                                       | `src/core/markdownFrontmatterSerialize.ts` | YAML ダブルクォート文字列として安全にエスケープする                                                              |
| `function` | `export function normalizeTags(tags: readonly string[] \| undefined): string[]`                                                                                                 | `src/core/markdownFrontmatterSerialize.ts` | タグ配列から空白・重複を除去して正規化する                                                                       |
| `function` | `export function buildArticleMarkdown(input: WeBlogPublishInput): string`                                                                                                       | `src/core/markdownFrontmatterSerialize.ts` | frontmatter 付きの Markdown 記事文字列を組み立てる                                                               |
| `function` | `export function escapeHtml(text: string): string`                                                                                                                              | `src/core/markdownHtml.ts`                 | HTML 特殊文字をエスケープする                                                                                    |
| `function` | `export function sanitizeHrefUrl( rawUrl: string \| undefined, options?:`                                                                                                       | `src/core/markdownHtml.ts`                 | XSS 防止のため安全なリンク URL スキームのみを許可する                                                            |
| `function` | `export function sanitizeImageUrl(rawUrl: string \| undefined): string \| null`                                                                                                 | `src/core/markdownHtml.ts`                 | XSS 防止のため安全な画像 URL（相対パスまたは `http:` / `https:`）のみを許可する                                  |
| `function` | `export function sanitizePreviewUrl(rawUrl: string): string \| null`                                                                                                            | `src/core/markdownHtml.ts`                 | XSS 防止のため安全な URL スキームのみを許可する                                                                  |
| `function` | `export function sanitizeArticleHtml(rawHtml: string \| undefined): string`                                                                                                     | `src/core/markdownHtml.ts`                 | 外部から渡された記事本文 HTML（`bodyHtml` 等）から危険タグ・イベント属性・危険スキームを完全除去する             |
| `function` | `export function renderSafeMarkdownPreview( markdown: string, options?: RenderPreviewOptions, ): string`                                                                        | `src/core/markdownHtml.ts`                 | CMS プレビュー用の軽量かつ XSS 安全な Markdown → HTML 変換を行う                                                 |
| `function` | `export function serializeJsonForHtmlScript(value: unknown): string`                                                                                                            | `src/core/themeCssSanitizer.ts`            | HTML `<script>` 要素内へ埋め込む JSON 文字列の `<` / `>` / `&` / `\u2028` / `\u2029` を安全にエスケープする      |
| `function` | `export function isValidCssTokenName(name: string): boolean`                                                                                                                    | `src/core/themeCssSanitizer.ts`            | CSS カスタムプロパティ名が安全な形式（`--[a-zA-Z0-9_-]{1,64}`）か検証する                                        |
| `function` | `export function sanitizeCssTokenValue( rawValue: string \| undefined, ): string \| null`                                                                                       | `src/core/themeCssSanitizer.ts`            | CSS 変数トークン値から CSS インジェクション（`;` / `{` / `}` / `url(` / 制御文字等）を遮断して検証する           |
| `function` | `export function sanitizeCustomCss(rawCss: string \| undefined): string`                                                                                                        | `src/core/themeCssSanitizer.ts`            | カスタム CSS（管理画面・公開サイト共通）から危険な構文（外部読み込み・style タグ脱出・スクリプト実行）を除去する |
| `function` | `export function createDefaultSiteThemeConfig(): WeBlogSiteThemeConfig`                                                                                                         | `src/core/themeEngine.ts`                  | 公開サイトテーマ設定の既定オブジェクトを生成する                                                                 |
| `function` | `export function normalizeSiteThemeConfig( raw?: Partial<WeBlogSiteThemeConfig> \| null, ): WeBlogSiteThemeConfig`                                                              | `src/core/themeEngine.ts`                  | 任意の入力から公開サイトテーマ設定を安全な構造へ正規化する                                                       |
| `function` | `export function resolveThemeMode( mode: WeBlogThemeMode, prefersDark: boolean, ): "light" \| "dark"`                                                                           | `src/core/themeEngine.ts`                  | テーマモード設定と OS のダークモード設定から実際の適用モードを決定する                                           |
| `function` | `export function normalizeHexColor( color: string \| undefined, fallback = DEFAULT_PRIMARY_COLOR, ): string`                                                                    | `src/core/themeEngine.ts`                  | 16 進数カラー文字列を `#rrggbb` 形式へ正規化する（不正値はフォールバックを返す）                                 |
| `function` | `export function deriveThemePalette( primaryColor: string \| undefined, resolvedMode: "light" \| "dark", secondaryColor?: string, ): Record<string, string>`                    | `src/core/themeEngine.ts`                  | アクセントカラーと解決済みカラーモードから BeerCSS 5 互換の全 M3 テーマ変数マップを算出する                      |
| `function` | `export function applyThemeToElement( element: HTMLElement, config: WeBlogCmsThemeConfig, options?:`                                                                            | `src/core/themeEngine.ts`                  | 指定要素へ管理画面カラーモードクラス・BeerCSS 5 全変数・安全なカスタム CSS を適用する                            |
| `function` | `export function applySiteThemeToElement( element: HTMLElement, config: Partial<WeBlogSiteThemeConfig>, options?:`                                                              | `src/core/themeEngine.ts`                  | 公開サイト要素へカラーモード・解決済み BeerCSS 5 全変数・安全な公開サイト用カスタム CSS を適用する               |
| `function` | `export function buildReaderThemeInitScript(options?:`                                                                                                                          | `src/core/themeEngine.ts`                  | Astro 等の `<head>` に直接埋め込める FOUC 防止用テーマ初期化インラインスクリプトを生成する                       |
| `function` | `export function subscribeSystemColorScheme( onChange: (prefersDark: boolean) => void, ): () => void`                                                                           | `src/core/themeEngine.ts`                  | OS の `prefers-color-scheme` 変化を購読し、解除関数を返す                                                        |
| `function` | `export function themeTokensToStyleString( tokens: WeBlogThemeTokens \| undefined, ): string`                                                                                   | `src/core/themeRegistry.ts`                | テーマトークンオブジェクトを `style` 属性用の安全な CSS 宣言文字列へ変換する                                     |
| `function` | `export function resolveTheme( options: ResolveThemeOptions, ): WeBlogResolvedTheme`                                                                                            | `src/core/themeRegistry.ts`                | WordPress 子テーマ／テンプレート階層方式で最終的なコンポーネントとトークンを解決する純粋関数                     |
| `function` | `export function getCollection<C extends keyof DataEntryMap = string>( collection: C, filter?: (entry: AstroCollectionEntry) => unknown, ): Promise<AstroCollectionEntry[]>; }` | `src/env.d.ts`                             | 指定コレクションの全エントリ（またはフィルタ通過エントリ）を取得する                                             |
| `function` | `export async function fetchSiteThemeConfigAction( state: CmsSiteThemeState, deps: CmsSiteThemeDeps, ): Promise<void>`                                                          | `src/states/cmsStateActions.ts`            | リポジトリから公開サイトテーマ設定 JSON を読み込む                                                               |
| `function` | `export async function saveSiteThemeConfigAction( state: CmsSiteThemeState, deps: CmsSiteThemeDeps, ): Promise<void>`                                                           | `src/states/cmsStateActions.ts`            | 公開サイトテーマ設定 JSON をリポジトリへ保存する                                                                 |
| `function` | `export async function testConnectionAction( state: CmsArticleActionState, deps: CmsArticleActionDeps, ): Promise<void>`                                                        | `src/states/cmsStateActions.ts`            | 対象リポジトリへの接続・認証テストを実行する                                                                     |
| `function` | `export async function fetchArticleListAction( state: CmsArticleActionState, deps: CmsArticleActionDeps, ): Promise<void>`                                                      | `src/states/cmsStateActions.ts`            | リポジトリの記事一覧を取得する                                                                                   |
| `function` | `export async function openArticleAction( state: CmsArticleActionState, deps: CmsArticleActionDeps, summary: WeBlogCmsArticleSummary, ): Promise<boolean>`                      | `src/states/cmsStateActions.ts`            | 既存記事を読み込んで編集状態へ反映する                                                                           |
| `function` | `export async function confirmDeleteArticleAction( state: CmsArticleActionState, deps: CmsArticleActionDeps, ): Promise<void>`                                                  | `src/states/cmsStateActions.ts`            | 選択中の記事を削除する                                                                                           |
| `function` | `export async function submitArticleAction( state: CmsArticleActionState, deps: CmsArticleActionDeps, ): Promise<void>`                                                         | `src/states/cmsStateActions.ts`            | GitHub Contents API へ記事を作成（または SHA 指定で上書き更新）する                                              |
| `function` | `export async function attachOrUploadImageFileAction( state: CmsImageState, deps: CmsImageDeps, file: File, selectionStart?: number,`                                           | `src/states/cmsStateActions.ts`            | 画像ファイルをカーソル位置へ添付する（認証済み時は即アップロード、未認証時はローカル下書き保持）                 |
| `function` | `export async function uploadLocalDraftImagesAction( state: CmsImageState, deps: CmsImageDeps, ): Promise<void>`                                                                | `src/states/cmsStateActions.ts`            | 認証設定後に未アップロードのローカル下書き画像を GitHub へ一括アップロードし本文パスを置換する                   |
| `function` | `export function getTodayIsoDate(): string`                                                                                                                                     | `src/states/cmsStateHelpers.ts`            | 今日の UTC 日付を YYYY-MM-DD 形式で返す                                                                          |
| `function` | `export function formatDateField(value: string \| Date \| undefined): string`                                                                                                   | `src/states/cmsStateHelpers.ts`            | frontmatter の日付フィールド（文字列または Date）を YYYY-MM-DD 文字列へ正規化する                                |
| `function` | `export function inferImageExtension(mimeType: string, rawName: string): string`                                                                                                | `src/states/cmsStateHelpers.ts`            | MIME タイプと元ファイル名から拡張子を推定する                                                                    |
| `function` | `export function normalizeImageFileName( rawName: string, mimeType: string, fromPaste: boolean, counter: number,`                                                               | `src/states/cmsStateHelpers.ts`            | アップロード・下書き添付用の画像ファイル名を正規化する                                                           |
| `function` | `export function parseTagsInput(tagsInput: string): string[]`                                                                                                                   | `src/states/cmsStateHelpers.ts`            | カンマ／読点区切りのタグ入力文字列から重複除去済み配列を生成する                                                 |
| `function` | `export function filterCmsArticles( articles: readonly WeBlogCmsArticleSummary[], rawQuery: string, ): WeBlogCmsArticleSummary[]`                                               | `src/states/cmsStateHelpers.ts`            | 検索クエリで CMS 記事サマリー一覧を絞り込む                                                                      |
| `function` | `export function createLocalDraftImage( fileName: string, mimeType: string, bytes: Uint8Array, counter: number,`                                                                | `src/states/cmsStateHelpers.ts`            | ローカル下書き画像項目を生成する                                                                                 |
| `function` | `export async function readValidatedImageFile( file: File, fromPaste: boolean, counter: number, ): Promise<`                                                                    | `src/states/cmsStateHelpers.ts`            | 添付画像ファイルのサイズを検証しつつバイト列と正規化ファイル名を取り出す                                         |
| `function` | `export function mapArticleToFormFields( article: WeBlogCmsArticleDetail, ): CmsEditorFormFields`                                                                               | `src/states/cmsStateHelpers.ts`            | GitHub から取得した記事詳細をエディタフォーム値へ変換する                                                        |
| `function` | `export function createEmptyEditorFields()`                                                                                                                                     | `src/states/cmsStateHelpers.ts`            | 新規記事エディタの初期フォームフィールド群を生成する                                                             |
| `function` | `export function mapDraftToFormFields(pending: WeBlogCmsDraft)`                                                                                                                 | `src/states/cmsStateHelpers.ts`            | 保存済み下書きをエディタフォーム用のフィールド群へ変換する                                                       |
| `function` | `export function parseExtraFrontmatterText( rawText: string, slug: string, ): \|`                                                                                               | `src/states/cmsStateHelpers.ts`            | 拡張 frontmatter JSON テキストを検証・パースする                                                                 |
| `function` | `export function createDefaultThemeRegistry(): WeBlogThemeRegistry`                                                                                                             | `src/themeDefaults.ts`                     | 内蔵デフォルトテーマ（`beercss-default`）を登録済みの新規テーマレジストリを生成する                              |

## 5. 品質メトリクス

### 800 行超ファイル警告

- なし（全モジュールが 800 行以下です）

### doc 未記載の公開要素

- なし（全公開要素に doc コメントが記載されています）

<!-- manual:start -->
<!-- ここにリポジトリ固有の設計メモや運用図を追記できます（再生成時に保持されます） -->
<!-- manual:end -->
