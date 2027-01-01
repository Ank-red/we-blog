<script lang="ts">
  import CardArticle from "../components/CardArticle.svelte";
  import ChipTagList from "../components/ChipTagList.svelte";
  import { formatArticleDate } from "../core/blogArticle.ts";
  import {
    estimateReadingTimeMinutes,
    renderSafeMarkdownPreview,
    sanitizeArticleHtml,
    sanitizeHrefUrl,
    sanitizeImageUrl,
  } from "../core/markdown.ts";
  import type { WeBlogArticleDetailViewProps } from "../core/themeRegistry.ts";

  const {
    article,
    bodyHtml,
    children,
    adjacent,
    relatedArticles = [],
    articleBasePath = "/article",
    tagBasePath = "/tags",
    categoryBasePath = "/categories",
    showReadingTime = true,
    showAuthorCard = true,
    showRelatedArticles = true,
    enableMicroformats = true,
    tagListSlot,
    articleCardSlot,
  }: WeBlogArticleDetailViewProps = $props();

  const TagListComponent = $derived(tagListSlot ?? ChipTagList);
  const CardComponent = $derived(articleCardSlot ?? CardArticle);

  const title = $derived(
    typeof article.data.title === "string" && article.data.title.trim()
      ? article.data.title.trim()
      : article.id,
  );
  const description = $derived(
    typeof article.data.description === "string"
      ? article.data.description.trim()
      : "",
  );
  const publishedDate = $derived(formatArticleDate(article.data.date));
  const updatedDate = $derived(formatArticleDate(article.data.updatedAt));
  const category = $derived(
    typeof article.data.category === "string"
      ? article.data.category.trim()
      : "",
  );
  const author = $derived(
    typeof article.data.author === "string" ? article.data.author.trim() : "",
  );
  const cover = $derived(
    typeof article.data.cover === "string"
      ? (sanitizeImageUrl(article.data.cover) ?? "")
      : "",
  );
  const coverAlt = $derived.by(() => {
    const rawAlt = article.data["alt"];
    return typeof rawAlt === "string" && rawAlt.trim() ? rawAlt.trim() : title;
  });
  const tags = $derived(
    Array.isArray(article.data.tags)
      ? article.data.tags.map((t) => String(t).trim()).filter(Boolean)
      : [],
  );
  const readingTime = $derived(
    showReadingTime ? estimateReadingTimeMinutes(article.body ?? "") : 0,
  );
  function computeFallbackHtml(): string {
    if (children) {
      return "";
    }
    if (bodyHtml !== undefined) {
      return sanitizeArticleHtml(bodyHtml);
    }
    return renderSafeMarkdownPreview(article.body ?? "");
  }

  const fallbackHtml = $derived(computeFallbackHtml());

  function buildArticleHref(id: string): string {
    const safeBase = sanitizeHrefUrl(articleBasePath) ?? "/article";
    const clean = safeBase.replace(/\/+$/, "");
    return `${clean}/${encodeURIComponent(id)}`;
  }

  function buildCategoryHref(name: string): string {
    const safeBase = sanitizeHrefUrl(categoryBasePath) ?? "/categories";
    const clean = safeBase.replace(/\/+$/, "");
    return `${clean}/${encodeURIComponent(name)}`;
  }
</script>

<article class={["we-blog-article-detail", enableMicroformats && "h-entry"]}>
  <header class="we-blog-detail-header">
    <div class="we-blog-detail-meta">
      {#if publishedDate}
        <time
          class={[enableMicroformats && "dt-published"]}
          datetime={publishedDate}
        >
          公開: {publishedDate}
        </time>
      {/if}
      {#if updatedDate && updatedDate !== publishedDate}
        <time
          class={[enableMicroformats && "dt-updated"]}
          datetime={updatedDate}
        >
          更新: {updatedDate}
        </time>
      {/if}
      {#if category}
        <a
          class={["chip small", enableMicroformats && "p-category"]}
          href={buildCategoryHref(category)}
        >
          {category}
        </a>
      {/if}
      {#if showReadingTime && readingTime > 0}
        <span>読了目安: 約 {readingTime} 分</span>
      {/if}
    </div>

    <h1 class={["we-blog-detail-title", enableMicroformats && "p-name"]}>
      {title}
    </h1>

    {#if description}
      <p class={["we-blog-detail-summary", enableMicroformats && "p-summary"]}>
        {description}
      </p>
    {/if}

    {#if showAuthorCard && author}
      <p
        class={[
          "we-blog-detail-author",
          enableMicroformats && "p-author",
          enableMicroformats && "h-card",
        ]}
      >
        著者: <span class={[enableMicroformats && "p-name"]}>{author}</span>
      </p>
    {/if}

    {#if tags.length > 0}
      <TagListComponent {tags} basePath={tagBasePath} {enableMicroformats} />
    {/if}

    {#if cover}
      <img
        class={["we-blog-detail-cover", enableMicroformats && "u-photo"]}
        src={cover}
        alt={coverAlt}
      />
    {/if}
  </header>

  <div class={["we-blog-article-body", enableMicroformats && "e-content"]}>
    {#if children}
      {@render children()}
    {:else if fallbackHtml}
      {@html fallbackHtml}
    {/if}
  </div>

  {#if adjacent && (adjacent.prev || adjacent.next)}
    <nav class="we-blog-adjacent-nav" aria-label="前後の記事">
      <div class="we-blog-adjacent-slot">
        {#if adjacent.prev}
          <a
            class="border round padding we-blog-adjacent-link"
            href={buildArticleHref(adjacent.prev.id)}
            rel="prev"
          >
            <small>前の記事</small>
            <strong>{adjacent.prev.data.title ?? adjacent.prev.id}</strong>
          </a>
        {/if}
      </div>
      <div class="we-blog-adjacent-slot right">
        {#if adjacent.next}
          <a
            class="border round padding we-blog-adjacent-link"
            href={buildArticleHref(adjacent.next.id)}
            rel="next"
          >
            <small>次の記事</small>
            <strong>{adjacent.next.data.title ?? adjacent.next.id}</strong>
          </a>
        {/if}
      </div>
    </nav>
  {/if}

  {#if showRelatedArticles && relatedArticles.length > 0}
    <section class="we-blog-related-section" aria-label="関連記事">
      <h2 class="we-blog-related-heading">関連記事</h2>
      <div class="we-blog-related-grid">
        {#each relatedArticles as related (related.id)}
          <CardComponent
            article={related}
            href={buildArticleHref(related.id)}
            {tagBasePath}
            {categoryBasePath}
            {showReadingTime}
            {enableMicroformats}
          />
        {/each}
      </div>
    </section>
  {/if}
</article>

<style>
  .we-blog-article-detail {
    display: grid;
    gap: 1.5rem;
    max-width: 820px;
    margin: 0 auto;
  }

  .we-blog-detail-header {
    display: grid;
    gap: 0.75rem;
    padding-bottom: 1rem;
    border-bottom: 1px solid var(--we-blog-outline, rgba(128, 128, 128, 0.35));
  }

  .we-blog-detail-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.9rem;
    font-size: 0.88rem;
    opacity: 0.82;
  }

  .we-blog-detail-title {
    margin: 0;
    font-size: clamp(1.5rem, 3vw, 2.2rem);
    line-height: 1.3;
  }

  .we-blog-detail-summary,
  .we-blog-detail-author {
    margin: 0;
    opacity: 0.85;
  }

  .we-blog-detail-cover {
    width: 100%;
    max-height: 440px;
    object-fit: cover;
    border-radius: var(--we-blog-radius-card, 0.75rem);
  }

  .we-blog-article-body {
    min-width: 0;
    line-height: 1.8;
  }

  .we-blog-article-body :global(pre) {
    padding: 0.85rem 1rem;
    overflow-x: auto;
    font-family: var(--we-blog-font-mono, monospace);
    background: var(--we-blog-surface-variant, rgba(128, 128, 128, 0.14));
    border-radius: 0.5rem;
  }

  .we-blog-article-body :global(img) {
    max-width: 100%;
    height: auto;
    border-radius: 0.5rem;
  }

  .we-blog-adjacent-nav {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
    gap: 0.9rem;
    padding-top: 1rem;
    border-top: 1px solid var(--we-blog-outline, rgba(128, 128, 128, 0.35));
  }

  .we-blog-adjacent-slot {
    min-width: 0;
  }

  .we-blog-adjacent-link {
    display: grid;
    gap: 0.25rem;
    text-decoration: none;
    color: inherit;
    border-radius: var(--we-blog-radius-card, 0.75rem);
  }

  .we-blog-adjacent-slot.right .we-blog-adjacent-link {
    text-align: right;
  }

  .we-blog-related-section {
    display: grid;
    gap: 0.9rem;
    padding-top: 1rem;
    border-top: 1px solid var(--we-blog-outline, rgba(128, 128, 128, 0.35));
  }

  .we-blog-related-heading {
    margin: 0;
    font-size: 1.25rem;
  }

  .we-blog-related-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
    gap: 1rem;
  }
</style>
