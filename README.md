# We-Blog (`@ankred/we-blog`)

Astro + Svelte 5 製の **汎用静的ブログライブラリ＋軽量ブラウザ CMS** です。
静的ブログサイト側（テンプレート／個別サイトリポジトリ）へ組み込むことで、記事一覧・静的パス生成ユーティリティと、ブラウザから GitHub Contents API 経由で記事を作成・更新できる軽量管理画面を提供します。

## インストール方法

```bash
bun install github:Ank-red/we-blog#v1.0.0-pre.1
```

## 主な提供機能

- **Astro 記事ヘルパー (`src/index.ts`)**
  - `getArticleList()`: Astro Content Collections の `article` コレクションを取得し、日付降順で返却。
  - `getArticlePaths()`: 個別記事ページの `getStaticPaths()` 用パラメータ配列を生成。
- **軽量ブラウザ CMS (`Dashboard` / `@ankred/we-blog/cms`)**
  - リポジトリ接続先（`owner` / `repo` / `branch` / `contentDir`）を props（`WeBlogRepoConfig`）で外部注入可能。
  - 個人利用前提の GitHub Fine-grained PAT をブラウザの `localStorage` へ保存し、GitHub Contents API 経由で Markdown 記事を直接コミット。
  - デフォルト UI は BeerCSS を採用し、管理画面上からテーマモード（`auto` / `light` / `dark`）やテーマカラー、カスタムテーマを切り替え可能。

## 利用側 Astro サイトのコンテンツ契約

利用側サイトの `article` コレクションには以下の frontmatter を想定します：

```yaml
---
title: "記事タイトル"
date: "2026-12-06"
---
```

## 管理画面コンポーネントの組み込み例

```svelte
<script lang="ts">
  import { Dashboard } from "@ankred/we-blog";
</script>

<Dashboard
  repoConfig={{
    owner: "Ank-red",
    repo: "my-blog",
    branch: "prime",
    contentDir: "content/article",
  }}
  initialTheme={{
    mode: "auto",
    preset: "beercss",
  }}
/>
```

## 開発コマンド

```bash
bun install
bun run check      # Svelte・型・フォーマットチェック（自動整形含む）
bun run check:ci   # CI 用チェック（書き込みなし）
bun test           # ユニットテスト実行
bun run context    # AI コンテキスト用 Markdown 出力
bun run changelog  # README/CHANGELOG.md 生成
```

## ドキュメント

- [固有コーディング規約](./README/CODING_STANDARDS.md)
- [エージェント運用ルール](./AGENTS.md)
- [更新履歴](./README/CHANGELOG.md)

## ライセンス

本プロジェクトは [GNU General Public License v3.0 (`GPL-3.0-only`)](./LICENSE) の下で公開されています。
