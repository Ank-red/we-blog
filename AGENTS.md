# AGENTS.md — We-Blog (`@ankred/we-blog`)

## 1. 共通規約の参照（作業開始前に必読）

本リポジトリでは、ワークスペース先頭の共通フォルダ `ankred-handler-one`（ローカル並列配置時のみ参照）の以下ルールを適用する。
※個別ルールと競合する場合は、本ファイルおよび本リポジトリ内の仕様書を優先する。

- 行動・運用ルール: `../ankred-handler-one/COMMON_AGENTS.md`（ローカル並列配置時のみ参照）
- 共通コーディング規約: `../ankred-handler-one/standards/common.md`（ローカル並列配置時のみ参照）
- 適用スタック規約:
  - `../ankred-handler-one/standards/stack-svelte-ts.md`（ローカル並列配置時のみ参照）

※単体リポジトリのみを開いており `../ankred-handler-one/` が存在しない場合は、本ファイルと [`README/CODING_STANDARDS.md`](./README/CODING_STANDARDS.md)・[`README/DEVELOPMENT.md`](./README/DEVELOPMENT.md) に従って作業すること。

## 2. プロジェクト概要・固有ドキュメント

**We-Blog (`@ankred/we-blog`)** は、Astro + Svelte 5 製の汎用静的ブログライブラリ＋軽量ブラウザ CMS（Public / `GPL-3.0-only`）。

- 導入ガイド・利用者向けドキュメント: [`README.md`](./README.md)
- 開発者向けガイド（検証・Worktree・自動プレリリース手順）: [`README/DEVELOPMENT.md`](./README/DEVELOPMENT.md)
- 固有コーディング規約: [`README/CODING_STANDARDS.md`](./README/CODING_STANDARDS.md)
- 更新履歴: [`README/CHANGELOG.md`](./README/CHANGELOG.md)

## 3. 進行・ブランチ運用ルール

- **`develop` 統合デバッグ ＋ 完成後 `develop` → `prime` PR（`prime` 直コミット／直 push 禁止）**: 機能追加・バグ修正・セキュリティ修正・規約更新を問わず、`prime` へ直接コミット／push しない。日常の開発・修正は `develop` ブランチへ集約し、全検証ゲート通過後に `origin/develop` へ push し、完成後に `develop` → `prime` の Pull Request を発行する。
- **プレリリース限定運用（正式公開の事前承認必須）**: 本リポジトリは技術スタック構成の妥当性評価を兼ねたプレリリース段階にあるため、司令の明示承認があるまで `"private": true` を維持し、安定版（`1.0.0` 等）への昇格を行わずプレリリース（`bun run release pre`）のみを実施する。
- **公開成果物 `dist/` の同期維持**: `src/` 配下を変更したら `bun run build:exports`（`bun run check` に内包）で `dist/` を最新化し、`tests/exportsSync.test.ts` を通過させること。
- **Bun ランタイム固定 (`bun --bun`)**: CI 環境での Node.js 混在トラブルを防ぐため、Svelte 検査スクリプトには `bun --bun svelte-check` を標準使用する。
- **外部 Linter / Formatter 禁止**: ESLint / Prettier / Biome 等を導入せず、Bun 内蔵（`bun check` / `bun fmt` / `bun test`）と `svelte-check` のみを使用する。

## 4. リポジトリ固有の境界制約とセキュリティ基準

- **Astro 境界の完全隔離**: `astro:content` に依存する処理は `src/astro.ts`（`@ankred/we-blog/astro`）のみに閉じ込める。`src/index.ts`・`src/core/`・`src/states/`・`src/views/`・`src/components/` へ `astro:content` 依存を持ち込まず、Astro 非導入環境（Bun 単体／Vite SPA）でも安全にインポートできる状態を維持する。
- **ライブラリとしての汎用性維持**: 特定のブログサイトのオーナー名・リポジトリ名・パスをコンポーネント内へハードコードせず、すべて `WeBlogRepoConfig`（`mediaDir` / `mediaPublicPath` を含む props / 設定オブジェクト）経由で外部注入する。
- **表側と裏方の完全分離**: `.svelte`（`src/views/`, `src/components/`）は表示と構造に専念させ、GitHub API 通信・Base64 変換・`localStorage` 永続化・Markdown 生成・サニタイズは `src/core/`、Svelte 5 Runes 状態管理は `src/states/*.svelte.ts` へ分離する。
- **Svelte 5 `$state.snapshot()` 必須化**: `$state` でラップされた配列・オブジェクトを `structuredClone()`・永続化・外部境界へ渡す直前には必ず `$state.snapshot()` でプレーン値へ変換し、実ブラウザでの `DataCloneError` を防ぐ。
- **CSS / URL / HTML サニタイズ徹底**:
  - `sanitizeCustomCss` ではコメント・バックスラッシュ／16 進エスケープ難読化・改行分断 `@import`・`expression()`・`image-set()`・外部 `url()`・HTML タグ脱出をすべて遮断する。
  - `buildReaderThemeInitScript` や `buildSeoMeta`（JSON-LD）等の `<script>` 埋込文字列では `<` を `\u003c` 等へ無害化し、`</script>` タグ脱出 XSS を防ぐ。
  - Markdown プレビューおよび閲覧側デフォルトテーマコンポーネントの `href` / `cover`・スタイル属性では、`javascript:` / `vbscript:` / 危険な `data:`・プロトコル相対 URL（`//...`）・未検証 CSS トークンを遮断する。
- **認証・保存・非公開保護方針**:
  - 個人利用前提の GitHub Fine-grained PAT + `localStorage` / `sessionStorage` 方式を採用し、下書き自動保存ストレージ（`we_blog_editor_draft`）へ PAT を保存しない。
  - エラーメッセージやログ出力前に必ず `sanitizeSecretFromText` で PAT・`Bearer` / `Basic` 認証ヘッダ等の秘密情報を `[REDACTED]` へマスクする。
  - `owner` / `repo` / `contentDir` / `mediaDir` / `siteThemePath`（`.json` 限定）にパストラバーサルおよび識別子検証を徹底し、`.md` / `.mdx` 記事の拡張子を保持して安全に更新する。
  - 公開ビルド向けヘルパー（`getArticleList`, `getTagPaths`, `getAdjacentPosts`, `generateRssXml` 等）および CMS 保存処理では、`draft: true` に加え `flags: ["unlisted"]` を `isDraftArticle` で一貫保護し、非公開記事の誤公開を防止する。
- **テーマ拡張性**: 管理画面テーマ（ブラウザローカル保存）と公開サイトテーマ（`content/site-theme.json` 同期）の分離を維持し、BeerCSS v5 をデフォルト基盤としつつ 3 層優先オーバーライド（`template` > `theme` > `default`）を守る。

## 5. コミット規約

コミットメッセージの先頭には次の 5 種の接頭辞のみを使用する（`README/CHANGELOG.md`・リリースノートの自動分類に使われる）。

| 接頭辞    | 用途                                                                                       | 履歴・リリースノート |
| :-------- | :----------------------------------------------------------------------------------------- | :------------------- |
| `Add:`    | 機能・画面・オプションの追加                                                               | 掲載する             |
| `Change:` | 既存の仕様・表示・挙動の変更                                                               | 掲載する             |
| `Fix:`    | 不具合の修正                                                                               | 掲載する             |
| `Remove:` | 機能・設定の削除                                                                           | 掲載する             |
| `Dev:`    | 使う人から見た挙動が変わらない変更（テスト・リファクタ・ドキュメント・CI・バージョン更新） | 掲載しない           |

- `Add:` / `Change:` / `Fix:` / `Remove:` の 1 行目には関数名・ファイル名・技術用語を書かず、使う人から見た変化を平易な日本語で書く。技術的な詳細は PR 本文に記載する。
- `Dev:` も後から `git log` で意図が分かる平易な日本語で書く。

## 6. 検証ゲート（完了報告前に必須実行）

コードを変更したら、完了報告前に以下がエラー・警告ゼロで通過することを確認する（純粋ライブラリのため `bun run build` は不要）：

- 公開成果物同期・型・全 13 `.svelte`・フォーマットチェック: `bun run check`（CI 同等検証: `bun run check:ci`、`bun --bun svelte-check` 含む）
- ユニットテスト・`dist/` 同期・コンポーネントコンパイル検証: `bun test`
