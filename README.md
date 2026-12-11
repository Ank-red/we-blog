# We-Blog (`@ankred/we-blog`)

![We-Blog 概要](./README/img/overview.svg)

Astro + Svelte 5 製の **汎用静的ブログライブラリ＋軽量ブラウザ CMS** です。
任意の Astro 静的ブログサイトへ組み込むだけで、記事・タグ・カテゴリ集計、RSS / SEO 生成、BeerCSS v5 ベースの内蔵デフォルトテーマ（10 種）、WordPress 式のテンプレート優先オーバーライド、UraraCMS 互換レイヤー、および GitHub Contents API 経由で記事・公開テーマを更新できるブラウザ CMS をすぐ利用できます。

---

## 導入手順（クイックスタート）

### 1. パッケージの追加

導入先サイトの `package.json` へ `@ankred/we-blog` と peer 依存（Astro / Svelte 5）を追加してインストールします。

```json
{
  "dependencies": {
    "@ankred/we-blog": "github:Ank-red/we-blog#prime",
    "@astrojs/svelte": "^9.1.6",
    "astro": "^7.4.14",
    "beercss": "^5.0.3",
    "svelte": "^5.60.2"
  },
  "devDependencies": {
    "typescript": "^6.0.3"
  }
}
```

```bash
bun install
```

Astro 設定ファイル（`astro.config.mjs`）に Svelte インテグレーションを登録します。

```js
import svelte from "@astrojs/svelte";
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "static",
  integrations: [svelte()],
});
```

### 2. BeerCSS v5 スタイルのインポート（必須）

`@ankred/we-blog` は利用側サイトのグローバル CSS 汚染を避けるため、BeerCSS のスタイルシートを自動インポートしません。
閲覧側内蔵デフォルトテーマ（`beercss-default`）およびブラウザ CMS（`@ankred/we-blog/cms`）を正しく描画するため、利用側サイトの共通レイアウトまたはクライアントエントリで **BeerCSS v5** を読み込んでください。

**クライアント側スクリプト（CMS ページや動的カラー併用時）:**

```ts
import "beercss";
import "material-dynamic-colors";
```

**Astro 共通レイアウト（静的ページで CSS のみ先に読み込む場合）:**

```astro
---
import "beercss/dist/cdn/beer.min.css";
---
```

> [!TIP]
> 閲覧側サイトでカラーモードのちらつき（FOUC）を防ぐ場合は、`buildReaderThemeInitScript()` が生成するインライン初期化スクリプトを `<head>` 内に配置してください。

---

## 提供サブパス早見表

| サブパス                        | 用途・特徴                                                                                     | Astro 依存 |
| :------------------------------ | :--------------------------------------------------------------------------------------------- | :--------: |
| `@ankred/we-blog`               | コアヘルパー・CMS `Dashboard`・内蔵テーマ 10 種の一括エクスポート                              |    なし    |
| `@ankred/we-blog/astro`         | `astro:content` 連携（`getArticleList`, `getArticlePaths`, `getTagPaths`, `getCategoryPaths`） |  **あり**  |
| `@ankred/we-blog/core`          | Astro / Svelte 非依存の純粋ロジック・型定義一式                                                |    なし    |
| `@ankred/we-blog/cms`           | 軽量ブラウザ管理画面（`Dashboard.svelte`）                                                     |    なし    |
| `@ankred/we-blog/themes`        | 内蔵デフォルトテーマ `beercss-default` の 10 コンポーネントと既定レジストリ                    |    なし    |
| `@ankred/we-blog/themeEngine`   | BeerCSS v5 M3 パレット生成、カラーモード解決、カスタム CSS サニタイズ                          |    なし    |
| `@ankred/we-blog/themeRegistry` | 3 層優先オーバーライド機構（`WeBlogThemeRegistry` / `resolveTheme`）                           |    なし    |
| `@ankred/we-blog/urara`         | UraraCMS Frontmatter 双方向変換および DaisyUI テーマトークン変換                               |    なし    |
| `@ankred/we-blog/helpers`       | 記事フィルタ・タグ/カテゴリ集計・ページネーション・前後記事・関連記事・クライアント検索        |    なし    |
| `@ankred/we-blog/feedSeo`       | RSS 2.0 XML・OGP・JSON-LD（`<script>` 脱出防御付き）生成                                       |    なし    |
| `@ankred/we-blog/markdown`      | Frontmatter 非破壊往復パース／シリアライズ・XSS 安全 Markdown プレビュー                       |    なし    |
| `@ankred/we-blog/githubClient`  | GitHub Contents API クライアント（PAT マスク・衝突防止・パストラバーサル防御）                 |    なし    |
| `@ankred/we-blog/types`         | TypeScript 型定義のみのエントリ                                                                |    なし    |

`astro:content` への依存は `@ankred/we-blog/astro` に完全隔離しているため、Bun 単体テストや Vite SPA 等からも安全にインポートできます。

---

## 利用側 Astro サイトのコンテンツ契約

`article` コレクション（`.md` / `.mdx`）では以下の標準 Frontmatter を想定します。標準以外のカスタムキーも CMS で編集・再保存した際に非破壊でそのまま保持されます。

```yaml
---
title: "記事タイトル"
date: "2026-12-08"
description: "記事の概要"
tags:
  - "Astro"
  - "Svelte"
category: "開発メモ"
cover: "/images/cover.webp"
draft: false
---
```

- `draft: true` および Urara 互換の `flags: ["unlisted"]` が付いた記事は、公開ビルド用ヘルパー（`getArticleList`, `getTagPaths`, `getCategoryPaths`, `generateRssXml` 等）で既定値として完全に除外されます。

---

## Astro 静的ルート・SEO / RSS の組み込み例

```ts
import {
  getArticleList,
  getArticlePaths,
  getCategoryPaths,
  getTagPaths,
} from "@ankred/we-blog/astro";
import { getAdjacentPosts, getAllTags } from "@ankred/we-blog/core";
import { buildSeoMeta, generateRssXml } from "@ankred/we-blog/feedSeo";

// 既定で draft: true / unlisted 記事および下書き専用タグを除外して静的パスを生成
export async function getStaticPaths() {
  return getTagPaths();
}

const posts = await getArticleList();
const tags = getAllTags(posts);
const adjacent = getAdjacentPosts(posts, posts[0]?.id ?? "");
const rssXml = generateRssXml(
  {
    title: "My Blog",
    description: "技術メモと日々の記録",
    siteUrl: "https://example.com",
  },
  posts,
);
```

---

## 閲覧側デフォルトテーマと 3 層優先オーバーライド

内蔵の `beercss-default` テーマには、BeerCSS v5 ＋ Microformats2（`h-entry` / `e-content`）準拠の Svelte 5 コンポーネント 10 種（`SiteShell`, `SiteHeader`, `SiteFooter`, `ArticleCard`, `ArticleListView`, `ArticleDetailView`, `PaginationNav`, `TagList`, `SearchBox`, `ReaderThemeToggle`）が含まれています。

`WeBlogThemeRegistry`（`resolveTheme()`）を使うと、WordPress の子テーマのように以下の優先順位で任意のコンポーネントや CSS トークンだけを差し替えられます：

1. **最優先 (`"template"`)**: 利用側サイトが渡した `templateOverrides`
2. **第 2 優先 (`"theme"`)**: `siteThemeConfig.activeThemeId` で選択された登録テーマ（カスタムテーマ／Urara 変換テーマ）
3. **フォールバック (`"default"`)**: 内蔵デフォルトテーマ（`beercss-default`）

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

---

## UraraCMS 互換レイヤー

既存の UraraCMS 記事（`created` / `published` / `summary` / `image` / `flags: ["unlisted"]`）の移行や DaisyUI テーマトークンの取り込みにも対応しています。

```ts
import {
  createDefaultThemeRegistry,
  createUraraCompatTheme,
  fromUraraFrontmatter,
} from "@ankred/we-blog";

const article = fromUraraFrontmatter({
  title: "Urara からの移行記事",
  created: "2026-12-01",
  summary: "Urara 形式の要約",
  image: "/images/cover.png",
  tags: ["Astro", "Urara"],
  flags: ["unlisted"],
});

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

---

## ブラウザ CMS の組み込みと使い方

### Astro / Svelte ページへの配置

```svelte
<script lang="ts">
  import "beercss";
  import "material-dynamic-colors";
  import Dashboard from "@ankred/we-blog/cms";
</script>

<Dashboard
  repoConfig={{
    owner: "your-org",
    repo: "your-blog",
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

### CMS でできることと安全設計

- **記事の作成・編集・削除**: `.md` / `.mdx` 記事の読み込み、新規作成時の既存ファイル衝突防止（409 検出）、未知 Frontmatter の非破壊保持、Urara `unlisted` 非公開状態の維持に対応しています。
- **画像ドラッグ＆ドロップ / クリップボード貼り付け**: 認証時は `mediaDir` へ直接アップロードし `mediaPublicPath` ベースの Markdown 画像記法をカーソル位置へ自動挿入します。
- **下書き自動保存＆復元**: 編集中の内容を `localStorage` へ自動保存し、再訪問時に復元・破棄を選べます（GitHub PAT は下書きデータへ一切保存しません）。
- **管理画面テーマと公開サイトテーマの分離**:
  - **管理画面テーマ (`WeBlogCmsThemeConfig`)**: 編集者個人のブラウザ内にのみ保存され、公開サイトには影響しません。
  - **公開サイトテーマ (`WeBlogSiteThemeConfig`)**: リポジトリ内 `content/site-theme.json` へ保存・同期され、公開サイトの見た目やレイアウト表示を制御します。
- **セキュリティ防御**: GitHub Fine-grained PAT はログ・エラー生成前に `[REDACTED]` へ自動マスクされ、カスタム CSS・Markdown プレビュー・閲覧側リンクでは外部通信や XSS につながる構文を遮断します。

> [!NOTE]
> GitHub Fine-grained PAT には対象ブログリポジトリに対する `Contents: Read and write` のみを付与することを推奨します。共用端末では設定タブの保存先を `sessionStorage` に切り替えるとタブ閉鎖時に自動消去されます。

---

## ドキュメント

- ライブラリ開発者向けガイド（ローカル検証・全 13 コンポーネント検査・Worktree / リリース手順）: [`README/DEVELOPMENT.md`](./README/DEVELOPMENT.md)
- 固有コーディング規約・ディレクトリ責務: [`README/CODING_STANDARDS.md`](./README/CODING_STANDARDS.md)
- 更新履歴: [`README/CHANGELOG.md`](./README/CHANGELOG.md)

---

## ライセンス

本プロジェクトは [GNU General Public License v3.0 (`GPL-3.0-only`)](./LICENSE) の下で公開されています。

Copyleft 🄯 ANKRED All Rights Reversed.
