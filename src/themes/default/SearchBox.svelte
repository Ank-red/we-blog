<script lang="ts">
  import { searchArticles } from "../../core/blogHelpers.ts";
  import { sanitizeHrefUrl } from "../../core/markdown.ts";
  import type { WeBlogSearchBoxProps } from "../../core/themeRegistry.ts";

  const {
    index,
    initialQuery = "",
    initialTag = "",
    placeholder = "記事を検索...",
    articleBasePath = "/article",
    maxResults = 20,
    onResultsChange,
  }: WeBlogSearchBoxProps = $props();

  let query = $state("");
  let tag = $state("");
  let lastSyncedInitialQuery: string | undefined = undefined;
  let lastSyncedInitialTag: string | undefined = undefined;

  $effect(() => {
    if (initialQuery !== lastSyncedInitialQuery) {
      query = initialQuery;
      lastSyncedInitialQuery = initialQuery;
    }
    if (initialTag !== lastSyncedInitialTag) {
      tag = initialTag;
      lastSyncedInitialTag = initialTag;
    }
  });

  const matched = $derived(searchArticles(index, query, tag || undefined));
  const visibleResults = $derived(matched.slice(0, Math.max(1, maxResults)));
  const hasFilter = $derived(query.trim().length > 0 || tag.trim().length > 0);

  $effect(() => {
    onResultsChange?.(matched, query);
  });

  function buildArticleHref(id: string): string {
    const safeBase = sanitizeHrefUrl(articleBasePath) ?? "/article";
    const clean = safeBase.replace(/\/+$/, "");
    return `${clean}/${encodeURIComponent(id)}`;
  }

  function clearSearch(): void {
    query = "";
    tag = "";
  }
</script>

<section class="we-blog-search-box" aria-label="記事検索">
  <div class="we-blog-search-controls">
    <div class="field border round max we-blog-search-field">
      <input
        type="search"
        bind:value={query}
        {placeholder}
        aria-label="記事を検索"
      />
    </div>
    {#if hasFilter}
      <button
        type="button"
        class="small border we-blog-search-clear"
        onclick={clearSearch}
      >
        クリア
      </button>
    {/if}
  </div>

  {#if hasFilter}
    <p class="we-blog-search-summary" role="status">
      {matched.length} 件の記事が見つかりました
      {#if tag}
        （タグ: #{tag}）
      {/if}
    </p>

    {#if visibleResults.length === 0}
      <p class="we-blog-search-empty">一致する記事がありませんでした。</p>
    {:else}
      <ul class="list border we-blog-search-results">
        {#each visibleResults as item (item.id)}
          <li class="we-blog-search-item">
            <a class="we-blog-search-link" href={buildArticleHref(item.id)}>
              <strong>{item.title || item.id}</strong>
              {#if item.date}
                <small>{item.date}</small>
              {/if}
              {#if item.excerpt}
                <p class="no-margin">{item.excerpt}</p>
              {/if}
            </a>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</section>

<style>
  .we-blog-search-box {
    display: grid;
    gap: 0.75rem;
  }

  .we-blog-search-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  .we-blog-search-field {
    margin: 0;
    min-width: min(100%, 220px);
  }

  .we-blog-search-clear {
    border-radius: var(--we-blog-radius-button, 9999px);
  }

  .we-blog-search-summary,
  .we-blog-search-empty {
    margin: 0;
    font-size: 0.9rem;
    opacity: 0.82;
  }

  .we-blog-search-results {
    border-radius: var(--we-blog-radius-card, 0.75rem);
  }

  .we-blog-search-item {
    padding: 0.65rem 0.85rem;
  }

  .we-blog-search-link {
    display: grid;
    gap: 0.2rem;
    color: inherit;
    text-decoration: none;
  }

  .we-blog-search-link:hover strong {
    color: var(--we-blog-primary, var(--primary, currentColor));
    text-decoration: underline;
  }
</style>
