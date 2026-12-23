# We-Blog 固有コーディング規約

本プロジェクト（`@ankred/we-blog`）に固有のディレクトリ構成・設計ルール・セキュリティ基準を定めます。

## 適用する共通規約

共通の運用ルールおよび Svelte 5 / TypeScript の基本原則は、以下を参照してください（いずれもリポジトリルート基準・ローカル並列配置時のみ参照）：

- 行動・運用ルール: `../ankred-handler-one/COMMON_AGENTS.md`（ローカル並列配置時のみ参照）
- 全プロジェクト共通規約: `../ankred-handler-one/standards/common.md`（ローカル並列配置時のみ参照）
- Svelte 5 / TypeScript 規約: `../ankred-handler-one/standards/stack-svelte-ts.md`（ローカル並列配置時のみ参照）

---

## 1. ディレクトリ構成と責務

- `src/index.ts`: Astro 非依存のライブラリ公開窓口（CMS コンポーネント・内蔵テーマ・純粋コアヘルパーの再エクスポート）。`astro:content` へ依存させない。
- `src/astro.ts`: `@ankred/we-blog/astro` サブパス窓口。`astro:content` へ依存する `getArticleList` / `getArticlePaths` / `getTagPaths` / `getCategoryPaths` をここに完全隔離する。
- `src/themeDefaults.ts`: 閲覧側内蔵デフォルトテーマ `beercss-default` のスロット構成とレジストリ生成ヘルパー（公開サブパス `./themes`）。`src/core/` を純粋 TypeScript のまま保つため `src/` 直下に配置する。
- `src/core/`: Svelte / Astro 非依存の純粋ロジックと型定義（バレル: `src/core/index.ts`）。
  - `types.ts`: リポジトリ設定（`mediaDir` / `mediaPublicPath` 含む）・テーマ設定・記事入出力 DTO・下書き DTO。
  - `markdown.ts`: YAML 安全エスケープ、未知 frontmatter 非破壊往復、カーソル位置挿入、XSS 安全プレビュー（プロトコル相対 URL・危険スキーム・生 HTML 遮断含む）。
  - `githubClient.ts`: UTF-8 安全な Base64 変換、`sanitizeSecretFromText` による PAT / `Authorization` マスク、新規作成時の衝突防止、`.md` / `.mdx` 拡張子維持、`owner` / `repo` / `mediaDir` / `mediaPublicPath` / `siteThemePath`（`.json` 限定）のパストラバーサル検証、GitHub Contents API 送信クライアント。
  - `draftStorage.ts`: `localStorage` 下書き自動保存・復元・破棄（配列内を含む PAT 非保存・マスク保証、`Storage` 例外保護）。
  - `blogArticle.ts`: `isDraftArticle` による `draft: true` および `flags: ["unlisted"]` 非公開記事の一貫判定・除外、タグ・カテゴリ集計、`getAdjacentArticles` / `getAdjacentPosts`、関連記事、検索インデックス。
  - `themeEngine.ts`: BeerCSS v5 M3 変数パレット生成、カラーモード解決、`sanitizeCustomCss`（改行 `@import`・エスケープ難読化・`expression()`・`image-set()`・外部 `url()` 遮断）、`buildReaderThemeInitScript`（`</script>` 脱出防止）。
  - `themeRegistry.ts`: 3 層優先オーバーライド解決（`template` > `theme` > `default`）および CSS トークン値の安全検証。
  - `feedSeo.ts`: XML 制御文字除去済み RSS 2.0・`</script>` 脱出防御済み JSON-LD / SEO メタ生成。
- `src/states/`: Svelte 5 Runes による管理画面状態管理（`cmsState.svelte.ts`）。
- `src/views/`: 画面単位 UI コンポーネント 5 種（CMS 管理画面 `Dashboard.svelte`, `DashboardArticleEditor.svelte`, `DashboardSettingsPanel.svelte` および閲覧画面 `ArticleList.svelte`, `ArticleDetail.svelte`）。
- `src/components/`: 閲覧側内蔵デフォルトテーマの再利用 UI 部品 8 種（`BarSiteShell.svelte`, `BarSiteHeader.svelte`, `BarSiteFooter.svelte`, `NavPagination.svelte`, `FieldSearchBox.svelte`, `FieldThemeToggle.svelte`, `CardArticle.svelte`, `ChipTagList.svelte`）。
- `tests/`: Bun 内蔵テスト（`bun test`）。純粋ロジック・セキュリティ回帰・Astro 境界隔離・全 13 `.svelte` コンポーネントコンパイル検証を収録する。

---

## 2. 厳守事項

### 型・Svelte 5・ランタイム規約

- 基本原則（`any` 禁止・外部 Linter 不使用等）は共通規約を参照する。
- Svelte 5 の `$state` Proxy を `structuredClone()` やストレージ／外部境界へ直接渡さず、必ず `$state.snapshot()` でプレーン値へ変換してから渡す。
- Svelte 検査は `bun --bun svelte-check --tsconfig ./tsconfig.json` で Bun ランタイムを固定し、CI では `bun run check` と `bun test` をエラー・警告ゼロで通過させる。
- `alert()` / `confirm()` ではなく、画面内ステータス表示またはアクセシブルなダイアログ UI（`aria-modal`・Escape 閉じ対応）でフィードバックする。

### 汎用性・境界隔離

- 特定リポジトリの `owner` / `repo` / `contentDir` / `mediaDir` をコード内へ固定しない。
- `astro:content` を `src/astro.ts` 以外の実装ファイルからインポートしない。
- 利用側サイトのグローバル CSS 汚染を避けるため、ライブラリ側から BeerCSS のグローバル CSS を強制読み込みしない（導入手順は `README.md` へ明記する）。

### セキュリティ・サニタイズ・非公開保護

- **CSS サニタイズ**: すべてのカスタム CSS と CSS トークンは、改行・コメント・バックスラッシュ／16 進エスケープを用いた難読化を復号・反復検査した上で `@import` / `expression()` / `image-set()` / 外部 `url()` / `<style>` 脱出を完全に遮断する。
- **URL / HTML / スクリプト脱出防御**: 閲覧側コンポーネントの `href` / `cover`・Markdown プレビュー・`<script>` 内 JSON（初期化スクリプト・JSON-LD）では、危険スキーム・プロトコル相対 URL・未検証 `{@html}`・`</script>` 脱出を必ず無害化する。
- **秘密情報保護**: `localStorage` の下書き自動保存データへ PAT を混入させず、エラー文字列やログでも `sanitizeSecretFromText` により秘密情報（PAT / `Bearer` / `Basic`）を `[REDACTED]` へマスクする。
- **非公開記事保護**: 下書き判定は常に `isDraftArticle` を使用し、`draft: true` および `flags: ["unlisted"]` 記事が一覧・タグ・RSS・CMS 再保存を通じて誤公開されないことを保証する。

### ブランチ・Worktree 運用

- `prime` ブランチへの直接コミット／push を行わず、`develop` ブランチへ統合・検証し、完成後に `develop` → `prime` の PR で提出する（共通規約準拠）。
- 並列作業時は `.worktrees/<branch>`（`.gitignore` 除外済み）を用いてファイル競合を防ぐ。コミット規約は共通規約の 5 種接頭辞（`Add:` / `Change:` / `Fix:` / `Remove:` / `Dev:`）に従う。
