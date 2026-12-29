<script lang="ts">
  import { formatArticleDate } from "../core/blogArticle.ts";
  import {
    estimateReadingTimeMinutes,
    extractExcerpt,
    sanitizeHrefUrl,
    sanitizeImageUrl,
  } from "../core/markdown.ts";
  import type { WeBlogArticleCardProps } from "../core/themeRegistry.ts";

  const {
    article,
    href,
    tagBasePath = "/tags",
    categoryBasePath = "/categories",
    showReadingTime = true,
    showExcerpt = true,
    excerptMaxLength = 140,
    enableMicroformats = true,
  }: WeBlogArticleCardProps = $props();

  const fallbackArticleHref = $derived(
    `/article/${encodeURIComponent(article.id)}`,
  );
  const resolvedHref = $derived(sanitizeHrefUrl(href) ?? fallbackArticleHref);
  const title = $derived(
    typeof article.data.title === "string" && article.data.title.trim()
      ? article.data.title.trim()
      : article.id,
  );
  const publishedDate = $derived(formatArticleDate(article.data.date));
  const category = $derived(
    typeof article.data.category === "string"
      ? article.data.category.trim()
      : "",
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
  const excerpt = $derived.by(() => {
    if (!showExcerpt) return "";
    if (
      typeof article.data.description === "string" &&
      article.data.description.trim()
    ) {
      return article.data.description.trim();
    }
    return extractExcerpt(article.body ?? "", excerptMaxLength);
  });
  const readingTime = $derived(
    showReadingTime ? estimateReadingTimeMinutes(article.body ?? "") : 0,
  );

  function buildLink(base: string, slug: string, fallbackBase: string): string {
    const safeBase = sanitizeHrefUrl(base) ?? fallbackBase;
    const clean = safeBase.replace(/\/+$/, "");
    return `${clean}/${encodeURIComponent(slug)}`;
  }
</script>

<article
  class={[
    "we-blog-article-card border round padding",
    enableMicroformats && "h-entry",
  ]}
>
  {#if cover}
    <a class="we-blog-card-cover-link" href={resolvedHref}>
      <img
        class={["we-blog-card-cover", enableMicroformats && "u-photo"]}
        src={cover}
        alt={coverAlt}
        loading="lazy"
      />
    </a>
  {/if}

  <div class="we-blog-card-meta">
    {#if publishedDate}
      <time
        class={["we-blog-card-date", enableMicroformats && "dt-published"]}
        datetime={publishedDate}
      >
        {publishedDate}
      </time>
    {/if}

    {#if category}
      <a
        class={[
          "chip small we-blog-card-category",
          enableMicroformats && "p-category",
        ]}
        href={buildLink(categoryBasePath, category, "/categories")}
      >
        {category}
      </a>
    {/if}

    {#if showReadingTime && readingTime > 0}
      <span class="we-blog-card-reading-time">約 {readingTime} 分</span>
    {/if}
  </div>

  <h2 class={["we-blog-card-title", enableMicroformats && "p-name"]}>
    <a
      class={["we-blog-card-title-link", enableMicroformats && "u-url"]}
      href={resolvedHref}
    >
      {title}
    </a>
  </h2>

  {#if excerpt}
    <p class={["we-blog-card-excerpt", enableMicroformats && "p-summary"]}>
      {excerpt}
    </p>
  {/if}

  {#if tags.length > 0}
    <div class="we-blog-card-tags">
      {#each tags as tag (tag)}
        <a
          class={["chip small", enableMicroformats && "p-category"]}
          href={buildLink(tagBasePath, tag, "/tags")}
        >
          #{tag}
        </a>
      {/each}
    </div>
  {/if}
</article>

<style>
  .we-blog-article-card {
    display: grid;
    align-content: start;
    gap: 0.65rem;
    background: var(
      --we-blog-surface-variant,
      var(--surface-container, inherit)
    );
    border-radius: var(--we-blog-radius-card, 0.75rem);
  }

  .we-blog-card-cover-link {
    display: block;
    overflow: hidden;
    border-radius: calc(var(--we-blog-radius-card, 0.75rem) * 0.75);
  }

  .we-blog-card-cover {
    display: block;
    aspect-ratio: 16 / 9;
    width: 100%;
    object-fit: cover;
  }

  .we-blog-card-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem 0.75rem;
    font-size: 0.85rem;
    opacity: 0.82;
  }

  .we-blog-card-title {
    margin: 0;
    font-size: 1.2rem;
    line-height: 1.4;
  }

  .we-blog-card-title-link {
    text-decoration: none;
    color: inherit;
  }

  .we-blog-card-title-link:hover {
    text-decoration: underline;
    color: var(--we-blog-primary, var(--primary, currentColor));
  }

  .we-blog-card-excerpt {
    margin: 0;
    font-size: 0.94rem;
    line-height: 1.6;
    opacity: 0.88;
  }

  .we-blog-card-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }

  .we-blog-card-tags a,
  .we-blog-card-category {
    text-decoration: none;
  }
</style>
