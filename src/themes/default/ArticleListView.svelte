<script lang="ts">
  import { sanitizeHrefUrl } from "../../core/markdown.ts";
  import type { WeBlogArticleListViewProps } from "../../core/themeRegistry.ts";
  import DefaultArticleCard from "./ArticleCard.svelte";

  const {
    articles,
    articleBasePath = "/article",
    tagBasePath = "/tags",
    categoryBasePath = "/categories",
    showReadingTime = true,
    emptyMessage = "公開されている記事はまだありません。",
    enableMicroformats = true,
    articleCardSlot,
  }: WeBlogArticleListViewProps = $props();

  const CardComponent = $derived(articleCardSlot ?? DefaultArticleCard);

  function buildArticleHref(id: string): string {
    const safeBase = sanitizeHrefUrl(articleBasePath) ?? "/article";
    const clean = safeBase.replace(/\/+$/, "");
    return `${clean}/${encodeURIComponent(id)}`;
  }
</script>

{#if articles.length === 0}
  <section class="we-blog-article-empty border round padding" role="status">
    <p class="no-margin">{emptyMessage}</p>
  </section>
{:else}
  <section class="we-blog-article-list" aria-label="記事一覧">
    {#each articles as article (article.id)}
      <CardComponent
        {article}
        href={buildArticleHref(article.id)}
        {tagBasePath}
        {categoryBasePath}
        {showReadingTime}
        {enableMicroformats}
      />
    {/each}
  </section>
{/if}

<style>
  .we-blog-article-list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
    gap: 1.25rem;
  }

  .we-blog-article-empty {
    text-align: center;
    opacity: 0.8;
    border-radius: var(--we-blog-radius-card, 0.75rem);
  }
</style>
