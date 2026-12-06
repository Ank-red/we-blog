# We-Blog 固有コーディング規約

本プロジェクトに固有のディレクトリ構成と設計ルールを定めます。

## 適用する共通規約

- 全プロジェクト共通規約: [`../ankred-handler-one/standards/common.md`](../ankred-handler-one/standards/common.md)
- Svelte 5 / TypeScript 規約: [`../ankred-handler-one/standards/stack-svelte-ts.md`](../ankred-handler-one/standards/stack-svelte-ts.md)

---

## 1. ディレクトリ構成と責務

- `src/index.ts`: ライブラリ公開窓口（Astro ヘルパー・CMS コンポーネント・型・サービスクラスの再エクスポート）。
- `src/core/`: Svelte 非依存の純粋ロジックと型定義。
  - `types.ts`: リポジトリ設定・テーマ設定・記事入出力 DTO。
  - `githubClient.ts`: UTF-8 安全な Base64 変換、frontmatter 付き Markdown 組み立て、`localStorage` PAT 管理、GitHub Contents API 送信クライアント。
- `src/states/`: Svelte 5 Runes による管理画面状態管理（`cmsState.svelte.ts`）。
- `src/cms/`: 管理画面 UI コンポーネント（`Dashboard.svelte`）。BeerCSS をデフォルト UI 基盤とし、テーマ切替可能に保つ。
- `tests/`: Bun 内蔵テスト（`bun test`）。

## 2. 厳守事項

- `any` 型を使用しない（`unknown` と型ガードを用いる）。
- `alert()` / `confirm()` ではなく、画面内ステータス表示またはダイアログ UI でフィードバックする。
- 特定リポジトリの `owner` / `repo` / `contentDir` をコード内へ固定しない。
