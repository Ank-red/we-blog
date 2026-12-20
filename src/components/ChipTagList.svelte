<script lang="ts">
  import { sanitizeHrefUrl } from "../core/markdown.ts";
  import type { WeBlogTagListProps } from "../core/themeRegistry.ts";

  const {
    tags,
    activeTag,
    basePath,
    onSelect,
    label,
    enableMicroformats = true,
  }: WeBlogTagListProps = $props();

  const normalizedTags = $derived(
    tags
      .map((item) =>
        typeof item === "string"
          ? { tag: item.trim(), count: undefined }
          : { tag: item.tag.trim(), count: item.count },
      )
      .filter((item) => item.tag.length > 0),
  );

  function buildTagHref(tag: string): string {
    const safeBase = sanitizeHrefUrl(basePath ?? "/tags") ?? "/tags";
    const cleanBase = safeBase.replace(/\/+$/, "");
    return `${cleanBase}/${encodeURIComponent(tag)}`;
  }
</script>

{#if normalizedTags.length > 0}
  <div class="we-blog-tag-list" aria-label={label ?? "タグ一覧"}>
    {#if label}
      <span class="we-blog-tag-label">{label}</span>
    {/if}
    {#each normalizedTags as item (item.tag)}
      {#if onSelect}
        <button
          type="button"
          class={[
            "chip small we-blog-tag-chip",
            activeTag === item.tag && "fill",
            enableMicroformats && "p-category",
          ]}
          aria-pressed={activeTag === item.tag}
          onclick={() => onSelect(item.tag)}
        >
          <span>#{item.tag}</span>
          {#if typeof item.count === "number"}
            <small class="we-blog-tag-count">{item.count}</small>
          {/if}
        </button>
      {:else if basePath}
        <a
          class={[
            "chip small we-blog-tag-chip",
            activeTag === item.tag && "fill",
            enableMicroformats && "p-category",
          ]}
          href={buildTagHref(item.tag)}
        >
          <span>#{item.tag}</span>
          {#if typeof item.count === "number"}
            <small class="we-blog-tag-count">{item.count}</small>
          {/if}
        </a>
      {:else}
        <span
          class={[
            "chip small we-blog-tag-chip",
            activeTag === item.tag && "fill",
            enableMicroformats && "p-category",
          ]}
        >
          <span>#{item.tag}</span>
          {#if typeof item.count === "number"}
            <small class="we-blog-tag-count">{item.count}</small>
          {/if}
        </span>
      {/if}
    {/each}
  </div>
{/if}

<style>
  .we-blog-tag-list {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
  }

  .we-blog-tag-label {
    font-size: 0.85rem;
    opacity: 0.78;
    margin-right: 0.25rem;
  }

  .we-blog-tag-chip {
    text-decoration: none;
    border-radius: var(--we-blog-radius-button, 9999px);
  }

  .we-blog-tag-count {
    opacity: 0.75;
    margin-left: 0.25rem;
  }
</style>
