<script lang="ts">
  import type { WeBlogSiteFooterProps } from "../../core/themeRegistry.ts";

  const {
    siteTitle = "We-Blog",
    copyright,
    rssHref,
    links = [],
  }: WeBlogSiteFooterProps = $props();

  const resolvedCopyright = $derived(
    copyright ?? `© ${new Date().getFullYear()} ${siteTitle}`,
  );
</script>

<footer class="we-blog-site-footer">
  <div class="we-blog-footer-inner">
    <p class="we-blog-copyright no-margin">{resolvedCopyright}</p>

    <nav class="we-blog-footer-links" aria-label="フッターリンク">
      {#each links as link (link.href)}
        <a
          href={link.href}
          target={link.external ? "_blank" : undefined}
          rel={link.external ? "noopener noreferrer" : undefined}
        >
          {link.label}
        </a>
      {/each}
      {#if rssHref}
        <a href={rssHref} type="application/rss+xml">RSS</a>
      {/if}
    </nav>
  </div>
</footer>

<style>
  .we-blog-site-footer {
    border-top: 1px solid var(--we-blog-outline, rgba(128, 128, 128, 0.35));
    margin-top: 2rem;
  }

  .we-blog-footer-inner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem 1.25rem;
    max-width: 1080px;
    margin: 0 auto;
    padding: 1.25rem;
    font-size: 0.9rem;
    opacity: 0.85;
  }

  .we-blog-footer-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem 1rem;
  }

  .we-blog-footer-links a {
    color: inherit;
    text-decoration: none;
  }

  .we-blog-footer-links a:hover {
    text-decoration: underline;
  }
</style>
