# AGENTS.md — We-Blog (`@ankred/we-blog`)

## 1. 共通規約の参照（作業開始前に必読）

本リポジトリでは、ワークスペース先頭の共通フォルダ `ankred-handler-one`（並列パス `../ankred-handler-one/`）の以下ルールを適用する。
※個別ルールと競合する場合は、本ファイルおよび本リポジトリ内の仕様書を優先する。

- 行動・運用ルール: [`../ankred-handler-one/COMMON_AGENTS.md`](../ankred-handler-one/COMMON_AGENTS.md)
- 共通コーディング規約: [`../ankred-handler-one/standards/common.md`](../ankred-handler-one/standards/common.md)
- 適用スタック規約:
  - [`../ankred-handler-one/standards/stack-svelte-ts.md`](../ankred-handler-one/standards/stack-svelte-ts.md)

※単体リポジトリのみを開いており `../ankred-handler-one/` が存在しない場合は、本ファイルと [`README/CODING_STANDARDS.md`](./README/CODING_STANDARDS.md) に従って作業すること。

## 2. プロジェクト概要・固有ドキュメント

**We-Blog (`@ankred/we-blog`)** は、Astro + Svelte 5 製の汎用静的ブログライブラリ＋軽量ブラウザ CMS。

- 概要・導入・コレクション契約・開発コマンド: [`README.md`](./README.md)
- 固有コーディング規約: [`README/CODING_STANDARDS.md`](./README/CODING_STANDARDS.md)
- 更新履歴: [`README/CHANGELOG.md`](./README/CHANGELOG.md)

## 3. リポジトリ固有の境界制約

- **ライブラリとしての汎用性維持**: 特定のブログサイト（`we-blog_template` 等）のオーナー名・リポジトリ名・パスをコンポーネント内へハードコードせず、すべて `WeBlogRepoConfig`（props / 設定オブジェクト）経由で外部注入する。
- **表側と裏方の完全分離**: `.svelte`（`src/cms/`）は表示と構造に専念させ、GitHub API 通信・Base64 変換・`localStorage` 永続化・Markdown 生成は `src/core/`、Svelte 5 Runes 状態管理は `src/states/*.svelte.ts` へ分離する。
- **認証・保存方針**: 当面は個人利用前提の GitHub Fine-grained PAT + `localStorage` 方式を採用し、PAT のログ出力・エラーメッセージ露出を行わない。
- **テーマ拡張性**: 管理画面のデフォルト UI 基盤は BeerCSS としつつ、管理画面からテーマモード（`auto` / `light` / `dark`）・アクセントカラー・カスタム CSS へ切り替え可能な設計を維持する。

## 4. 検証ゲート（完了報告前に必須実行）

コードを変更したら、完了報告前に以下がエラー・警告ゼロで通過することを確認する：

- 型・Svelte・フォーマットチェック: `bun run check`（CI 同等検証: `bun run check:ci`）
- ユニットテスト: `bun test`
