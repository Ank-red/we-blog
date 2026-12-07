# We-Blog (`@ankred/we-blog`)

Astro + Svelte 5 製の **汎用静的ブログライブラリ＋軽量ブラウザ CMS** です。
静的ブログサイト側（テンプレート／個別サイトリポジトリ）へ組み込むことで、記事ヘルパー、閲覧側内蔵デフォルトテーマ、WordPress 式テンプレート優先オーバーライド機構、UraraCMS 互換レイヤー、および GitHub Contents API 経由で記事・公開サイトテーマを更新できる軽量ブラウザ管理画面を提供します。

## インストール方法

```bash
bun install github:Ank-red/we-blog#v1.0.0-pre.2
```

## 主な提供機能

- **Astro Content Collections 隔離エントリ (`@ankred/we-blog/astro`)**
  - `astro:content` に依存する `getArticleList()` / `getArticlePaths()` / `getTagPaths()` / `getCategoryPaths()` はすべて `@ankred/we-blog/astro` (`src/astro.ts`) へ完全隔離しています。
  - これにより、`@ankred/we-blog` 本体・`@ankred/we-blog/core`・`@ankred/we-blog/cms` は Astro 非導入環境（Bun 単体／Vite SPA 等）でも `astro:content` エラーなしで安全にインポートできます。
  - `getTagPaths()` 等すべての公開ビルド向けヘルパーで既定値として `draft: true` 記事および下書き限定タグが自動的に除外されます。
- **記事・SEO/RSS ヘルパー (`@ankred/we-blog/core`, `@ankred/we-blog/helpers`, `@ankred/we-blog/feedSeo`)**
  - タグ一覧集計（件数付き `getAllTags`）・タグ別記事抽出（`getArticlesByTag`）・カテゴリ集計/抽出・ページネーション・前後記事ナビゲーション（`getAdjacentArticles` / `getAdjacentPosts`）・関連記事、軽量クライアント検索（`buildSearchIndex` / `searchArticles`）、RSS 2.0・OGP・JSON-LD 生成。
- **軽量ブラウザ CMS とセキュリティ硬化 (`@ankred/we-blog/cms`, `@ankred/we-blog/githubClient`, `@ankred/we-blog/markdown`)**
  - **画像ドラッグ＆ドロップ / クリップボードペースト添付**: 本文エリアへの画像 D&D・ペーストにより、認証時は `githubClient` 経由アップロード、未認証時はローカル下書きプレビューとして保持し、Markdown 画像記法をカーソル位置へ自動挿入します。
  - **外部メディアディレクトリ・公開パス注入**: `WeBlogRepoConfig` の `mediaDir`（後方互換 `assetsDir`）と `mediaPublicPath` により画像保存先と記事内 URL プレフィックスを柔軟に設定できます（パストラバーサル検証付き）。
  - **`localStorage` 下書き自動保存＆復元**: 編集中タイトル・frontmatter・本文をデバウンス自動保存し、再訪問時に「下書きを復元／破棄」を選択できます（**PAT は `localStorage` 下書きデータへ一切保存しません**）。
  - **未知 frontmatter 非破壊往復**: 標準スキーマ以外のカスタム frontmatter（スカラー・配列・ネストオブジェクト）をパース時に保持し、CMS 編集・再保存しても欠落させません。
  - **新規作成衝突防止 & PAT マスク & XSS 防止**: 新規作成（`sha` 未指定時）に既存ファイルを事前確認して意図しない上書きを防止（409 衝突エラー）、エラー/ログ生成前に `sanitizeSecretFromText` で GitHub PAT（`ghp_*`, `github_pat_*`, `gho_*`, `Bearer ...`）を `[REDACTED]` へ完全マスク、`sanitizePreviewUrl` でプロトコル相対 URL（`//evil.com`）・`javascript:`・`vbscript:`・危険な `data:`・生 HTML を遮断します。
- **管理画面テーマと公開サイトテーマの完全分離 (`@ankred/we-blog/themeEngine`)**
  - **管理画面テーマ (`WeBlogCmsThemeConfig`)**: BeerCSS 5 の M3 カラー変数・カラーモード（`auto` / `light` / `dark`）・UI プリセット（`beercss` / `custom`）・カスタム CSS を編集者個人のブラウザストレージにのみ保存・反映し、公開サイトには影響しません。
  - **公開サイトテーマ (`WeBlogSiteThemeConfig`)**: リポジトリ内 JSON ファイル（既定 `content/site-theme.json`）へ GitHub Contents API 経由で保存・同期され、閲覧側テーマ選択・カラー・レイアウト表示・Urara 互換オプション・カスタム CSS を制御します。
- **閲覧側内蔵デフォルトテーマ (`@ankred/we-blog/themes`)**
  - BeerCSS ＋ Microformats2 (`h-entry` / `e-content`) 準拠の Svelte 5 コンポーネント 10 種（`SiteShell`, `SiteHeader`, `SiteFooter`, `ArticleCard`, `ArticleListView`, `ArticleDetailView`, `PaginationNav`, `TagList`, `SearchBox`, `ReaderThemeToggle`）を `beercss-default` テーマとして内蔵。
- **WordPress 式テンプレート優先オーバーライド機構 (`@ankred/we-blog/themeRegistry`)**
  - `WeBlogThemeRegistry` および純粋関数 `resolveTheme()` により、以下の 3 層優先順位で UI コンポーネントと CSS トークンを解決します：
    1. **最優先 (`"template"`)**: 利用側テンプレートが渡した `templateOverrides`
    2. **第 2 優先 (`"theme"`)**: `siteThemeConfig.activeThemeId` で選択された登録テーマパッケージ（カスタムテーマ／Urara 変換テーマ）
    3. **フォールバック (`"default"`)**: `@ankred/we-blog` 内蔵デフォルトテーマ (`beercss-default`)
- **UraraCMS 互換基盤 (`@ankred/we-blog/urara`)**
  - `fromUraraFrontmatter` / `toUraraFrontmatter` / `normalizeArticleWithUrara` による Frontmatter 双方向互換（`created` / `published` / `summary` / `image` / `flags: ["unlisted"]` 対応）。
  - `convertUraraThemeTokens` / `createUraraCompatTheme` による Urara / DaisyUI テーマトークン変換と `WeBlogThemeRegistry` への直接登録。

## 閲覧側内蔵テーマとテンプレート優先オーバーライド例

```ts
import {
  createDefaultThemeRegistry,
  type WeBlogSiteThemeConfig,
} from "@ankred/we-blog";
import CustomArticleCard from "./components/CustomArticleCard.svelte";

const registry = createDefaultThemeRegistry();

// リポジトリ内 content/site-theme.json から読み込んだ公開サイトテーマ設定
const siteThemeConfig: Partial<WeBlogSiteThemeConfig> = {
  activeThemeId: "beercss-default",
  primaryColor: "#006494",
};

// WordPress 子テーマ方式: テンプレート側で差し替えたいスロット・トークンだけ最優先上書き
const resolved = registry.resolve({
  siteThemeConfig,
  templateOverrides: {
    components: {
      ArticleCard: CustomArticleCard,
    },
    tokens: {
      "--we-blog-radius-card": "1rem",
    },
  },
});

// resolved.components.ArticleCard === CustomArticleCard
// resolved.resolvedSources.ArticleCard === "template"
// resolved.resolvedSources.SiteShell === "default"
```

## UraraCMS 互換テーマ登録・Frontmatter 変換例

```ts
import {
  createDefaultThemeRegistry,
  createUraraCompatTheme,
  fromUraraFrontmatter,
} from "@ankred/we-blog";

const uraraArticle = fromUraraFrontmatter({
  title: "Urara からの移行記事",
  created: "2026-12-01",
  summary: "Urara 形式の要約",
  image: "/images/cover.png",
  tags: ["Astro", "Urara"],
  flags: ["unlisted"],
});
// -> { title: ..., date: "2026-12-01", description: ..., cover: ..., draft: true }

const cupcakeTheme = createUraraCompatTheme({
  id: "urara-cupcake",
  name: "Urara Cupcake",
  tokens: {
    primary: "#65c3c8",
    secondary: "#ef9fbc",
    base100: "#faf7f5",
    base200: "#efeae6",
    baseContent: "#291334",
    roundedBox: "1rem",
    roundedBtn: "1.9rem",
  },
});

const registry = createDefaultThemeRegistry().register(cupcakeTheme);
const resolved = registry.resolve({ activeThemeId: "urara-cupcake" });
```

## 利用側 Astro サイトのコンテンツ契約

利用側サイトの `article` コレクションには以下の frontmatter を想定します：

```yaml
---
title: "記事タイトル"
date: "2026-12-06"
description: "記事概要"
tags:
  - "Astro"
category: "開発メモ"
draft: false
---
```

## Astro 静的ルート組み込み例 (`@ankred/we-blog/astro`)

```ts
import {
  getArticleList,
  getArticlePaths,
  getCategoryPaths,
  getTagPaths,
} from "@ankred/we-blog/astro";
import { getAdjacentPosts, getAllTags } from "@ankred/we-blog/core";

// 既定で draft: true 記事および下書き専用タグを除外して静的パスを生成
export async function getStaticPaths() {
  return getTagPaths();
}

const posts = await getArticleList();
const tags = getAllTags(posts);
const adjacent = getAdjacentPosts(posts, posts[0]?.id ?? "");
```

## 管理画面コンポーネントの組み込み例 (`@ankred/we-blog/cms`)

```svelte
<script lang="ts">
  import Dashboard from "@ankred/we-blog/cms";
</script>

<Dashboard
  repoConfig={{
    owner: "Ank-red",
    repo: "my-blog",
    branch: "prime",
    contentDir: "content/article",
    mediaDir: "public/images",
    mediaPublicPath: "/images",
  }}
  initialTheme={{
    mode: "auto",
    preset: "beercss",
  }}
  siteThemePath="content/site-theme.json"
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
