# テーマ作成ガイド

We-Blog の閲覧側テーマは **Svelte 5 コンポーネント** と **CSS 変数トークン** の組み合わせです。内蔵のデフォルトテーマ（`beercss-default`）を親テーマとして、必要な部品だけを差し替えた子テーマを作れます。

---

## 1. テーマの仕組み

閲覧側の画面は次の 10 個の部品（スロット）で構成されています。

| スロット            | 役割                                       | Props 型                       |
| :------------------ | :----------------------------------------- | :----------------------------- |
| `SiteShell`         | ページ全体の枠（ヘッダー・本文・フッター） | `WeBlogSiteShellProps`         |
| `SiteHeader`        | サイト名・ナビゲーション                   | `WeBlogSiteHeaderProps`        |
| `SiteFooter`        | 著作権表示・RSS リンク                     | `WeBlogSiteFooterProps`        |
| `ArticleCard`       | 記事一覧の 1 件分                          | `WeBlogArticleCardProps`       |
| `ArticleListView`   | 記事一覧                                   | `WeBlogArticleListViewProps`   |
| `ArticleDetailView` | 記事本文ページ                             | `WeBlogArticleDetailViewProps` |
| `PaginationNav`     | ページ送り                                 | `WeBlogPaginationNavProps`     |
| `TagList`           | タグ一覧                                   | `WeBlogTagListProps`           |
| `SearchBox`         | サイト内検索                               | `WeBlogSearchBoxProps`         |
| `ReaderThemeToggle` | 読者によるライト / ダーク切替              | `WeBlogReaderThemeToggleProps` |

Props 型はすべて `@ankred/we-blog/themeRegistry`（または `@ankred/we-blog/core`）から読み込めます。

各スロットは次の順で決まります（上ほど優先）。

1. **テンプレート（`"template"`）**: サイト側のコードで `templateOverrides` に渡した部品・トークン
2. **テーマ（`"theme"`）**: `site-theme.json` の `activeThemeId` で選んだ登録済みテーマ
3. **既定（`"default"`）**: 内蔵の `beercss-default`

子テーマで差し替えなかったスロットは、自動的に既定テーマの部品が使われます。

---

## 2. 部品を 1 つ作る

例として、記事一覧の 1 件分（`ArticleCard`）を差し替えます。

```svelte
<!-- src/theme/MyArticleCard.svelte -->
<script lang="ts">
  import {
    formatArticleDate,
    sanitizeHrefUrl,
    type WeBlogArticleCardProps,
  } from "@ankred/we-blog/core";

  const {
    article,
    href,
    showExcerpt = true,
    enableMicroformats = true,
  }: WeBlogArticleCardProps = $props();

  const title = $derived(
    typeof article.data.title === "string" && article.data.title.trim()
      ? article.data.title.trim()
      : article.id,
  );
  // 外部から渡る URL は必ず検証してから使う
  const safeHref = $derived(
    sanitizeHrefUrl(href) ?? `/article/${encodeURIComponent(article.id)}`,
  );
  const published = $derived(formatArticleDate(article.data.date));
</script>

<article class="border round" class:h-entry={enableMicroformats}>
  <h5 class:p-name={enableMicroformats}>
    <a href={safeHref} class:u-url={enableMicroformats}>{title}</a>
  </h5>
  {#if published}
    <time class:dt-published={enableMicroformats} datetime={published}>
      {published}
    </time>
  {/if}
  {#if showExcerpt && article.data.description}
    <p class:p-summary={enableMicroformats}>{article.data.description}</p>
  {/if}
</article>
```

部品を作るときの約束:

- **Svelte 5 の Runes を使う**: Props は `$props()`、算出値は `$derived` で書きます。
- **Props 型を必ず付ける**: `WeBlog…Props` を指定すると、親から渡る値の名前と型がずれません。
- **外部由来の URL・画像は検証する**: `sanitizeHrefUrl` / `sanitizeImageUrl` を通し、`{@html}` は使わないでください（記事本文 HTML は `ArticleDetailView` に渡る `bodyHtml` が既に安全化済みです）。
- **Microformats2 を保つ**: `enableMicroformats` が `true` のときは `h-entry` / `p-name` / `u-url` / `dt-published` などのクラスを付けます（公開サイト設定で無効にできます）。
- **見た目は BeerCSS の標準クラスを優先する**: `border` / `round` / `row` などを使い、独自 CSS は最小限にします。

---

## 3. テーマとして登録する

作った部品と色・角丸などのトークンをまとめ、`WeBlogThemePackage` として登録します。

```ts
// src/theme/index.ts
import {
  createDefaultThemeRegistry,
  type WeBlogThemePackage,
} from "@ankred/we-blog";
import MyArticleCard from "./MyArticleCard.svelte";

export const myTheme: WeBlogThemePackage = {
  id: "my-theme",
  name: "My Theme",
  version: "1.0.0",
  description: "記事カードと配色だけを変えた子テーマ",
  sourceFormat: "we-blog",
  tokens: {
    "--we-blog-primary": "#7c4dff",
    "--we-blog-radius-card": "1.25rem",
  },
  components: {
    ArticleCard: MyArticleCard,
  },
};

export const themeRegistry = createDefaultThemeRegistry().register(myTheme);
```

使えるトークンは `WeBlogThemeTokens` 型を参照してください（`--we-blog-primary` / `--we-blog-surface` / `--we-blog-radius-card` / `--we-blog-font-sans` など）。`--` で始まる任意の CSS 変数も追加できます。トークンの値は安全な CSS 値のみが反映され、`url(...)` や `;` を含む値などは除外されます。

---

## 4. テーマを選んで表示する

公開サイト側でテーマを解決し、得られた部品で画面を組み立てます。

```astro
---
import { getArticleList } from "@ankred/we-blog/astro";
import { themeRegistry } from "../theme";
import siteThemeConfig from "../../content/site-theme.json";

const posts = await getArticleList();
const theme = themeRegistry.resolve({ siteThemeConfig });
const { SiteShell, ArticleListView } = theme.components;
---

<SiteShell siteTheme={siteThemeConfig} tokens={theme.tokens}>
  <ArticleListView articles={posts} />
</SiteShell>
```

- `site-theme.json` の `activeThemeId` を `"my-theme"` にすると、子テーマが使われます。ブラウザ CMS の「公開サイトテーマ」設定からも切り替えられます。
- 解決結果の `theme.resolvedSources` には、各スロットがどの段（`template` / `theme` / `default`）から選ばれたかが入ります。差し替えが効かないときの確認に使えます。

サイト固有の 1 か所だけを変えたい場合は、テーマを作らずに `templateOverrides` で直接渡すこともできます。

```ts
const theme = themeRegistry.resolve({
  siteThemeConfig,
  templateOverrides: {
    components: { ArticleCard: MyArticleCard },
    tokens: { "--we-blog-radius-card": "0.5rem" },
  },
});
```

---

## 5. テーマを確認する

- `bun test` で部品の描画（SSR）と、`resolve()` が期待どおりのスロットを返すことを確認できます。`tests/svelteComponents.test.ts` と `tests/themeRegistry.test.ts` が参考になります。
- 実際の見た目は `astro dev` で、PC 幅とスマホ幅、ライト / ダークの両方で確認してください。
