# We-Blog (`@ankred/we-blog`) — 開発者向けガイド

本ドキュメントは、`@ankred/we-blog` ライブラリ本体の開発・検証・リリース運用手順をまとめた内部開発者向けリファレンスです。
導入者・CMS 利用者向けのガイドはルート [`README.md`](../README.md)、固有設計ルールは [`CODING_STANDARDS.md`](./CODING_STANDARDS.md)、エージェント行動境界は [`AGENTS.md`](../AGENTS.md) を参照してください。

---

## 1. 開発環境と検証コマンド

パッケージ管理・テスト・フォーマットはすべて Bun を使用します（外部 Linter / Formatter は導入しません）。

```bash
bun install           # 依存関係のインストール
bun update            # 依存パッケージの更新
bun run build:exports # 公開用 dist/ を再生成（ESM / Runes / TS 除去済み .svelte / .d.ts）
bun run check         # dist 再生成 + Svelte 検査 + 型チェック + 自動フォーマット
bun run check:ci      # CI 同等検証（書き込みなし：svelte-check + bun check + bun fmt --check）
bun test              # ユニットテスト・dist/ 同期検証・全コンポーネントコンパイル検証
bun run changelog     # README/CHANGELOG.md 生成
bun run release pre --no-push # プレリリースバージョン更新（現在プレリリース限定運用）
```

### Bun ランタイム固定と `build` 非実行の理由

- **Bun ランタイム固定 (`bun --bun`)**: Node.js が同居する CI 環境での `svelte-check` 起動差異を防ぐため、Svelte 検査は `bun --bun svelte-check --tsconfig ./tsconfig.json` で実行します。
- **`bun run build` を CI 検証に含めない理由**: 本リポジトリは他サイトからインポートされる純粋なライブラリであり、スタンドアロンの Astro `src/pages/` を持ちません。公開成果物は `scripts/buildExports.ts` で `dist/` へ出力・Git 追跡し、CI（`.github/workflows/ci.yml`）の検証ゲートは `bun run check:ci` と `bun test`（`tests/exportsSync.test.ts` 含む）で完結させます。

---

## 2. 全 13 `.svelte` コンポーネントと境界検証

本ライブラリが提供する Svelte 5 コンポーネントは全 13 種です。

| 区分                   | ディレクトリ      | コンポーネント一覧                                                                                                                                                                            |
| :--------------------- | :---------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **画面ビュー（5 種）** | `src/views/`      | `Dashboard.svelte`, `DashboardArticleEditor.svelte`, `DashboardSettingsPanel.svelte`, `ArticleList.svelte`, `ArticleDetail.svelte`                                                            |
| **再利用部品（8 種）** | `src/components/` | `BarSiteShell.svelte`, `BarSiteHeader.svelte`, `BarSiteFooter.svelte`, `NavPagination.svelte`, `FieldSearchBox.svelte`, `FieldThemeToggle.svelte`, `CardArticle.svelte`, `ChipTagList.svelte` |

### 必須検証ポイント

1. **全 13 コンポーネントの型・テンプレート・A11y 検査**: `bun --bun svelte-check --tsconfig ./tsconfig.json` がエラー・警告ゼロで通過すること。
2. **Svelte 5 コンパイル・単体テスト**: `bun test` にて純粋コアロジック（`themeEngine`, `themeRegistry`, `markdown`, `githubClient`, `draftStorage`, `blogArticle`, `feedSeo`, `cmsState`）および全コンポーネントのコンパイル検証が通過すること。
3. **Astro 境界隔離の維持**: `tests/astroBoundary.test.ts` により、`src/astro.ts` 以外のモジュールから `astro:content` を参照していないことを常時検証します。

---

## 3. ブランチ・開発フロー

1. **統合開発ブランチ**: 日常の開発・修正は `develop` ブランチへ集約し、全検証ゲート（`bun run check`・`bun run check:ci`・`bun test`）通過後に `origin/develop` へ push し、`develop` → `prime` の Pull Request を作成します。
2. **コミット規約**:
   - 先頭に `Add: ` / `Change: ` / `Fix: ` / `Remove: ` / `Dev: ` のいずれかを付け、日本語 1 行で簡潔に記述します。
   - 論理単位ごとにコミットを分割し、すべての検証ゲート通過後に PR を作成します。

---

## 4. リリース運用フロー（統合 CI / プレリリース限定運用）

本リポジトリは現在プレリリース限定運用中であり、`package.json` の `"private": true` を維持したままプレリリースのみを実施します（正式な npm 公開への昇格は承認後）。

1. `develop` ブランチで実装・`bun run check`・`bun run check:ci`・`bun test` を通過させ、変更をコミットします。
2. クリーンな作業ツリーでプレリリースバージョンを更新します：
   ```bash
   bun run release pre --no-push
   ```
   これにより `package.json` のバージョン更新（`X.Y.Z-pre.N`）と `README/CHANGELOG.md` の更新コミットが追加されます。
3. `develop` → `prime` 向け Pull Request を作成・マージします。
4. `prime` へのマージ時に統合ワークフロー（`.github/workflows/ci.yml`）が自動起動し、`verify` 通過後に `ci-release --npm` を実行します：
   - プレリリース版（`-pre.*`）は注釈付きタグ `vX.Y.Z-pre.N` の作成・push・GitHub Pre-release 公開のみを行い、**npm 公開は強制遮断**されます（加えて `"private": true` および `prepublishOnly` の `assert-stable` でも多層保護）。
   - 将来的に正式版へ昇格（`"private": false` + 安定版 `1.0.0` + npmjs.com Trusted Publisher 登録）した際は、同じ `.github/workflows/ci.yml` のまま自動で npm 公開へ移行できます。
