# We-Blog (`@ankred/we-blog`) — 開発者向けガイド

本ドキュメントは、`@ankred/we-blog` ライブラリ本体の開発・検証・リリース運用手順をまとめた内部開発者向けリファレンスです。
導入者・CMS 利用者向けのガイドはルート [`README.md`](../README.md)、固有設計ルールは [`CODING_STANDARDS.md`](./CODING_STANDARDS.md)、エージェント行動境界は [`AGENTS.md`](../AGENTS.md) を参照してください。

---

## 1. 開発環境と検証コマンド

パッケージ管理・テスト・フォーマットはすべて Bun を使用します（外部 Linter / Formatter は導入しません）。

```bash
bun install        # 依存関係のインストール
bun run check      # Svelte 検査 + 型チェック + 自動フォーマット（開発中の常時実行）
bun run check:ci   # CI 同等検証（書き込みなし：svelte-check + bun check + bun fmt --check）
bun test           # ユニットテスト・全コンポーネントコンパイル検証
bun run update     # 自社タグ固定依存（@ankred/toolkit-dev 等）追従 + 依存更新
bun run context    # AI コンテキスト用 Markdown（context_we-blog.md）出力
bun run changelog  # README/CHANGELOG.md 生成
```

### Bun ランタイム固定と `build` 非実行の理由

- **Bun ランタイム固定 (`bun --bun`)**: Node.js が同居する CI 環境での `svelte-check` 起動差異を防ぐため、Svelte 検査は `bun --bun svelte-check --tsconfig ./tsconfig.json` で実行します。
- **`bun run build` を CI 検証に含めない理由**: 本リポジトリは他サイトからインポートされる純粋なライブラリであり、スタンドアロンの Astro `src/pages/` を持ちません。そのため CI（`.github/workflows/ci.yml` / `release.yml`）の検証ゲートは `bun run check:ci` と `bun test` で完結させます。

---

## 2. 全 13 `.svelte` コンポーネントと境界検証

本ライブラリが提供する Svelte 5 コンポーネントは全 13 種です。

| 区分                                | ディレクトリ          | コンポーネント一覧                                                                                                                                                                                                                 |
| :---------------------------------- | :-------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **ブラウザ CMS（3 種）**            | `src/cms/`            | `Dashboard.svelte`, `CmsArticleEditor.svelte`, `CmsSettingsPanel.svelte`                                                                                                                                                           |
| **閲覧側デフォルトテーマ（10 種）** | `src/themes/default/` | `SiteShell.svelte`, `SiteHeader.svelte`, `SiteFooter.svelte`, `ArticleCard.svelte`, `ArticleListView.svelte`, `ArticleDetailView.svelte`, `PaginationNav.svelte`, `TagList.svelte`, `SearchBox.svelte`, `ReaderThemeToggle.svelte` |

### 必須検証ポイント

1. **全 13 コンポーネントの型・テンプレート・A11y 検査**: `bun --bun svelte-check --tsconfig ./tsconfig.json` がエラー・警告ゼロで通過すること。
2. **Svelte 5 コンパイル・単体テスト**: `bun test` にて純粋コアロジック（`themeEngine`, `themeRegistry`, `markdown`, `githubClient`, `draftStorage`, `blogHelpers`, `feedSeo`, `uraraCompat`, `cmsState`）および全コンポーネントのコンパイル検証が通過すること。
3. **Astro 境界隔離の維持**: `tests/astroBoundary.test.ts` により、`src/astro.ts` 以外のモジュールから `astro:content` を参照していないことを常時検証します。

---

## 3. ブランチ・Worktree 開発フロー

第 4 次作戦規約（`1 変更 1 ブランチ 1 PR`・`prime` 直コミット／直 push 禁止）に従って作業します。

1. **作業ブランチの作成**: `prime` から目的別の作業ブランチ（`feat/*`, `fix/*`, `sec/*`, `docs/*`）を切ります。
2. **並列作業時の `git worktree` 分離**:
   - 同一リポジトリ内で独立タスクを並列実装する場合は、`.worktrees/<branch-name>`（`.gitignore` 登録済み）へ物理ディレクトリを分離します。
   - 並列着手前に共通型・変更ファイル境界を確定させ、Worktree 間で編集対象ファイルが重複しないようにします。
   - PR マージ後は不要になった Worktree を `git worktree remove` で整理します。
3. **コミット規約**:
   - 先頭に `Add: ` / `Change: ` / `Fix: ` / `Remove: ` / `Dev: ` のいずれかを付け、日本語 1 行で簡潔に記述します。
   - 論理単位ごとにコミットを分割し、すべての検証ゲート（`bun run check:ci`・`bun test`）通過後に作業ブランチを push して `prime` 向け Pull Request を作成します。

---

## 4. リリース運用フロー

### プレリリース（推奨：PR 同梱バンプ＆自動公開）

1. 機能・修正ブランチで実装および `bun run check:ci`・`bun test` を通過させ、変更をコミットします。
2. クリーンな作業ツリーでプレリリースバージョンを更新します：
   ```bash
   bun run release:pre -- --no-push
   ```
   これにより `package.json` のバージョン更新（`X.Y.Z-pre.N`）と `README/CHANGELOG.md` の更新コミットが作業ブランチへ追加されます。
3. 作業ブランチを `origin` へ push し、`prime` 向け Pull Request を作成・マージします。
4. `prime` へのマージ時に `.github/workflows/release.yml` が自動起動し、以下を完走します：
   - `package.json` の未タグ `-pre.*` バージョンを検知
   - `bun run check:ci` と `bun test` を実行
   - ワンショット認証（`GIT_CONFIG_COUNT=1`、`persist-credentials: false`）で注釈付きタグ `vX.Y.Z-pre.N` を作成・push
   - `ank-release-notes` でリリースノートを生成し、GitHub Release（`--prerelease`）を公開

### 安定版リリース（承認後の明示実行）

安定版（`vX.Y.Z`）は `prime` マージ時に自動公開されません。承認を得た上で以下を実行します：

1. `bun run release:patch`（または `minor` / `major`）で安定版バージョンへ更新
2. `bun run release:r` で注釈付きタグ `vX.Y.Z` を作成・push（`release.yml` の `tags: ["v*"]` トリガーで安定版 GitHub Release を公開）

### 手動再生成（`workflow_dispatch`）

GitHub Actions の `Release` ワークフローを手動実行する場合、`prerelease` 入力に `auto`（既定）／`true`／`false` を指定できます。既定の `auto` では直近タグ名からチャネルを自動判定するため、プレリリースタグを誤って安定版へ昇格させる事故を防げます。
