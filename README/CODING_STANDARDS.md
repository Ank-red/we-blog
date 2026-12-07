# We-Blog 固有コーディング規約

本プロジェクトに固有のディレクトリ構成と設計ルールを定めます。

## 適用する共通規約

- 全プロジェクト共通規約: [`../ankred-handler-one/standards/common.md`](../ankred-handler-one/standards/common.md)
- Svelte 5 / TypeScript 規約: [`../ankred-handler-one/standards/stack-svelte-ts.md`](../ankred-handler-one/standards/stack-svelte-ts.md)

---

## 1. ディレクトリ構成と責務

- `src/index.ts`: Astro 非依存のライブラリ公開窓口（CMS コンポーネント・テーマ・純粋コアヘルパーの再エクスポート）。`astro:content` へ依存させない。
- `src/astro.ts`: `@ankred/we-blog/astro` サブパス窓口。`astro:content` へ依存する `getArticleList` / `getArticlePaths` / `getTagPaths` / `getCategoryPaths` をここに完全隔離する。
- `src/core/`: Svelte / Astro 非依存の純粋ロジックと型定義（バレル: `src/core/index.ts`）。
  - `types.ts`: リポジトリ設定（`mediaDir` / `mediaPublicPath` 含む）・テーマ設定・記事入出力 DTO・下書き DTO。
  - `markdown.ts`: YAML 安全エスケープ、未知 frontmatter 非破壊往復、カーソル位置挿入、XSS 安全プレビュー（プロトコル相対 URL 遮断含む）。
  - `githubClient.ts`: UTF-8 安全な Base64 変換、`sanitizeSecretFromText` による PAT マスク、新規作成時の衝突防止、`mediaDir` / `mediaPublicPath` 外部注入＆パストラバーサル検証、GitHub Contents API 送信クライアント。
  - `draftStorage.ts`: `localStorage` 下書き自動保存・復元・破棄（PAT 非保存保証）。
  - `blogHelpers.ts`: 下書き除外、タグ・カテゴリ集計、`getAdjacentArticles` / `getAdjacentPosts`、関連記事、検索インデックス。
  - `themeEngine.ts` / `themeRegistry.ts` / `uraraCompat.ts` / `feedSeo.ts`: BeerCSS 5 変数パレット・カスタム CSS 適用、テーマ階層解決、Urara 互換、RSS/SEO 生成。
- `src/states/`: Svelte 5 Runes による管理画面状態管理（`cmsState.svelte.ts`）。
- `src/cms/`: 管理画面 UI コンポーネント（`Dashboard.svelte`, `CmsArticleEditor.svelte`, `CmsSettingsPanel.svelte`）。BeerCSS 5 をデフォルト UI 基盤とし、テーマ切替・画像 D&D/ペースト・下書き復元・未知 frontmatter 保持編集を提供する。
- `tests/`: Bun 内蔵テスト（`bun test`）。

## 2. 厳守事項

- `any` 型を使用しない（`unknown` と型ガードを用いる）。
- `alert()` / `confirm()` ではなく、画面内ステータス表示またはダイアログ UI でフィードバックする。
- 特定リポジトリの `owner` / `repo` / `contentDir` / `mediaDir` をコード内へ固定しない。
- `astro:content` を `src/astro.ts` 以外の実装ファイルからインポートしない。
- `localStorage` の下書き自動保存データへ PAT を混入させず、エラー文字列でも `sanitizeSecretFromText` により秘密情報をマスクする。
