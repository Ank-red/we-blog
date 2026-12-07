<script lang="ts">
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
  const pages = $derived(
    Array.from({ length: safeTotal }, (_, idx) => idx + 1),
  );
</script>

{#if safeTotal > 1}
  <nav class="we-blog-pagination" aria-label={ariaLabel}>
    {#if buildPageHref}
      {#if canGoPrev}
        <a
          class="button small border we-blog-page-btn"
          href={buildPageHref(safePage - 1)}
          rel="prev"
        >
          前へ
        </a>
      {:else}
        <span class="button small border we-blog-page-btn is-disabled">
          前へ
        </span>
      {/if}

      {#each pages as p (p)}
        <a
          class="button small we-blog-page-btn"
          class:border={p !== safePage}
          href={buildPageHref(p)}
          aria-current={p === safePage ? "page" : undefined}
        >
          {p}
        </a>
      {/each}

      {#if canGoNext}
        <a
          class="button small border we-blog-page-btn"
          href={buildPageHref(safePage + 1)}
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

      {#each pages as p (p)}
        <button
          type="button"
          class="small we-blog-page-btn"
          class:border={p !== safePage}
          aria-current={p === safePage ? "page" : undefined}
          onclick={() => onPageChange?.(p)}
        >
          {p}
        </button>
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
</style>
