# AGENTS.md — We-Blog (`@ankred/we-blog`)

## 1. 共通規約の参照

- `../ankred-handler-one/README/agents.md`（ローカル並列配置時のみ参照）
- `../ankred-handler-one/README/common.md`（ローカル並列配置時のみ参照）
- `../ankred-handler-one/README/web-svelte.md`（ローカル並列配置時のみ参照）

---

## 2. プロジェクト概要とディレクトリ構成

**We-Blog (`@ankred/we-blog`)** は、Astro + Svelte 5 製の汎用静的ブログライブラリ＋軽量ブラウザ CMS です（Public / `GPL-3.0-only`）。

- `src/index.ts`: Astro 非依存のライブラリ公開窓口（CMS・内蔵テーマ・純粋コアヘルパーの再エクスポート）。
- `src/astro.ts`: `@ankred/we-blog/astro` サブパス窓口。`astro:content` 依存ヘルパーをここに完全隔離する。
- `src/themeDefaults.ts`: 閲覧側内蔵デフォルトテーマ `beercss-default` の構成とレジストリ生成（公開サブパス `./themes`）。
- `src/core/`: Svelte / Astro 非依存の純粋ロジックと型定義（`types.ts`, `markdown.ts`, `githubClient.ts`, `draftStorage.ts`, `blogArticle.ts`, `themeEngine.ts`, `themeRegistry.ts`, `feedSeo.ts`）。
- `src/states/`: Svelte 5 Runes による管理画面状態管理（`cmsState.svelte.ts`）。
- `src/views/`: 画面単位 UI コンポーネント 5 種（`Dashboard.svelte`, `DashboardArticleEditor.svelte`, `DashboardSettingsPanel.svelte`, `ArticleList.svelte`, `ArticleDetail.svelte`）。
- `src/components/`: 閲覧側内蔵デフォルトテーマの再利用 UI 部品 8 種（`BarSiteShell.svelte`, `BarSiteHeader.svelte`, `BarSiteFooter.svelte`, `NavPagination.svelte`, `FieldSearchBox.svelte`, `FieldThemeToggle.svelte`, `CardArticle.svelte`, `ChipTagList.svelte`）。
- `scripts/buildExports.ts`: 公開用 `dist/`（純粋 ESM JS・Runes `.svelte.js`・TS 除去済み `.svelte`・`.d.ts`）の生成ビルダー。
- `tests/`: 純粋ロジック・セキュリティ回帰・Astro 境界隔離・`dist/` 同期・全 13 `.svelte` コンポーネントコンパイル検証。

---

## 3. リポジトリ固有の境界制約・セキュリティ不変条件

- **プレリリース限定運用（正式公開の事前承認必須）**: 技術スタック構成の評価段階にあるため、開発者の明示承認があるまで `"private": true` を維持し、安定版への昇格を行わずプレリリース（`bun run release pre`）のみを実施する。
- **公開成果物 `dist/` の同期維持**: `src/` 配下を変更したら `bun run fmt`（内部で `build:exports` を実行）で `dist/` を最新化し、`tests/exportsSync.test.ts` を通過させること。
- **Astro 境界の完全隔離**: `astro:content` への依存は `src/astro.ts` のみに閉じ込め、他モジュールからはインポートしない。また利用側サイトのグローバル CSS 汚染を防ぐため、ライブラリ側から BeerCSS のスタイルシートを自動インポートしない。
- **ライブラリとしての汎用性維持**: 特定のオーナー名・リポジトリ名・パスをコード内へハードコードせず、すべて `WeBlogRepoConfig` 経由で外部注入する。
- **Svelte 5 `$state.snapshot()` 必須化**: `$state` でラップされた配列・オブジェクトを `structuredClone()`・永続化・外部境界へ渡す直前には必ず `$state.snapshot()` でプレーン値へ変換する。
- **CSS / URL / HTML サニタイズ徹底**:
  - `sanitizeCustomCss` ではコメント・バックスラッシュ／16 進エスケープ難読化・改行分断 `@import`・`expression()`・`image-set()`・外部 `url()`・HTML タグ脱出をすべて遮断する。
  - `buildReaderThemeInitScript` や `buildSeoMeta`（JSON-LD）等の `<script>` 埋込文字列では `<` を `\u003c` 等へ無害化し、`</script>` タグ脱出 XSS を防ぐ。
  - Markdown プレビューおよび閲覧側コンポーネントの `href` / `cover`・スタイル属性では、`javascript:` / `vbscript:` / 危険な `data:`・プロトコル相対 URL（`//...`）・未検証 CSS トークンを遮断する。
- **認証・保存・非公開保護方針**:
  - 下書き自動保存ストレージ（`we_blog_editor_draft`）へ PAT を保存せず、ログ・エラー出力前に `sanitizeSecretFromText` で PAT・`Bearer` / `Basic` 認証ヘッダを `[REDACTED]` へマスクする。
  - `owner` / `repo` / `contentDir` / `mediaDir` / `siteThemePath`（`.json` 限定）にパストラバーサルおよび識別子検証を徹底し、`.md` / `.mdx` 記事の拡張子を保持して安全に更新する。
  - 公開ビルド向けヘルパーおよび CMS 保存処理では、`draft: true` に加え `flags: ["unlisted"]` を `isDraftArticle` で一貫保護し、非公開記事の誤公開を防止する。
- **テーマ拡張性**: 管理画面テーマ（ブラウザローカル保存）と公開サイトテーマ（`content/site-theme.json` 同期）の分離を維持し、3 層優先オーバーライド（`template` > `theme` > `default`）を守る。

---

## 4. 検証ゲート（完了報告前に必須実行）

本リポジトリは純粋ライブラリでありスタンドアロンの Astro `src/pages/` を持たないため、以下の 2 ゲートをエラー・警告ゼロで通過させること：

- 整形・設定／CSS 自動ソート・`dist/` 再生成: `bun run fmt`
- 静的解析・型・全 13 `.svelte`・フォーマット検査: `bun run check`
- 単体テスト・`dist/` 同期・コンポーネントコンパイル検証: `bun test`
