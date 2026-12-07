# We-Blog (`@ankred/we-blog`)

Astro + Svelte 5 製の **汎用静的ブログライブラリ＋軽量ブラウザ CMS** です。
静的ブログサイト側（テンプレート／個別サイトリポジトリ）へ組み込むことで、記事ヘルパー、閲覧側内蔵デフォルトテーマ、WordPress 式テンプレート優先オーバーライド機構、UraraCMS 互換レイヤー、および GitHub Contents API 経由で記事・公開サイトテーマを更新できる軽量ブラウザ管理画面を提供します。

## インストール方法

```bash
bun install github:Ank-red/we-blog#v1.0.0-pre.2
```

## 主な提供機能

- **Astro 記事・SEO/RSS ヘルパー (`@ankred/we-blog`, `@ankred/we-blog/helpers`, `@ankred/we-blog/feedSeo`)**
  - `getArticleList()` / `getArticlePaths()` / `getTagPaths()` による静的ルーティング構築。
  - タグ・カテゴリ集計、ページネーション、前後記事・関連記事、軽量クライアント検索（`buildSearchIndex` / `searchArticles`）、RSS 2.0・OGP・JSON-LD 生成。
- **管理画面テーマと公開サイトテーマの完全分離 (`@ankred/we-blog/cms`, `@ankred/we-blog/githubClient`)**
  - **管理画面テーマ (`WeBlogCmsThemeConfig`)**: 編集者個人のブラウザストレージ（`localStorage` / `sessionStorage`）にのみ保存され、公開サイトには影響しません。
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
    assetsDir: "public/images",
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
