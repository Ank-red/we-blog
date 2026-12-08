<script lang="ts">
  import { buildPaginationItems } from "../../core/blogHelpers.ts";
  import { sanitizeHrefUrl } from "../../core/markdown.ts";
  import type { WeBlogPaginationNavProps } from "../../core/themeRegistry.ts";

  const {
    page,
    totalPages,
    hasPrev,
    hasNext,
    buildPageHref,
    onPageChange,
    ariaLabel = "ページネーション",
  }: WeBlogPaginationNavProps = $props();

  const safeTotal = $derived(Math.max(1, Math.floor(totalPages)));
  const safePage = $derived(Math.min(Math.max(1, Math.floor(page)), safeTotal));
  const canGoPrev = $derived(hasPrev ?? safePage > 1);
  const canGoNext = $derived(hasNext ?? safePage < safeTotal);
  const paginationItems = $derived(buildPaginationItems(safePage, safeTotal));

  function resolveSafePageHref(targetPage: number): string | null {
    if (!buildPageHref) return null;
    return sanitizeHrefUrl(buildPageHref(targetPage));
  }
</script>

{#if safeTotal > 1}
  <nav class="we-blog-pagination" aria-label={ariaLabel}>
    {#if buildPageHref}
      {@const prevHref = canGoPrev ? resolveSafePageHref(safePage - 1) : null}
      {@const nextHref = canGoNext ? resolveSafePageHref(safePage + 1) : null}
      {#if prevHref}
        <a
          class="button small border we-blog-page-btn"
          href={prevHref}
          rel="prev"
        >
          前へ
        </a>
      {:else}
        <span class="button small border we-blog-page-btn is-disabled">
          前へ
        </span>
      {/if}

      {#each paginationItems as item (item.type === "page" ? `p-${item.page}` : `e-${item.id}`)}
        {#if item.type === "ellipsis"}
          <span class="we-blog-page-ellipsis" aria-hidden="true">…</span>
        {:else}
          {@const itemHref = resolveSafePageHref(item.page)}
          {#if itemHref}
            <a
              class="button small we-blog-page-btn"
              class:border={item.page !== safePage}
              href={itemHref}
              aria-current={item.page === safePage ? "page" : undefined}
            >
              {item.page}
            </a>
          {:else}
            <span
              class="button small border we-blog-page-btn is-disabled"
              aria-current={item.page === safePage ? "page" : undefined}
            >
              {item.page}
            </span>
          {/if}
        {/if}
      {/each}

      {#if nextHref}
        <a
          class="button small border we-blog-page-btn"
          href={nextHref}
          rel="next"
        >
          次へ
        </a>
      {:else}
        <span class="button small border we-blog-page-btn is-disabled">
          次へ
        </span>
      {/if}
    {:else}
      <button
        type="button"
        class="small border we-blog-page-btn"
        disabled={!canGoPrev}
        onclick={() => onPageChange?.(safePage - 1)}
      >
        前へ
      </button>

      {#each paginationItems as item (item.type === "page" ? `p-${item.page}` : `e-${item.id}`)}
        {#if item.type === "ellipsis"}
          <span class="we-blog-page-ellipsis" aria-hidden="true">…</span>
        {:else}
          <button
            type="button"
            class="small we-blog-page-btn"
            class:border={item.page !== safePage}
            aria-current={item.page === safePage ? "page" : undefined}
            onclick={() => onPageChange?.(item.page)}
          >
            {item.page}
          </button>
        {/if}
      {/each}

      <button
        type="button"
        class="small border we-blog-page-btn"
        disabled={!canGoNext}
        onclick={() => onPageChange?.(safePage + 1)}
      >
        次へ
      </button>
    {/if}
  </nav>
{/if}

<style>
  .we-blog-pagination {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: 0.45rem;
    margin-top: 1.5rem;
  }

  .we-blog-page-btn {
    border-radius: var(--we-blog-radius-button, 9999px);
    text-decoration: none;
  }

  .we-blog-page-btn.is-disabled {
    opacity: 0.45;
    pointer-events: none;
  }

  .we-blog-page-ellipsis {
    padding: 0 0.35rem;
    opacity: 0.7;
    user-select: none;
  }
</style>
