<script lang="ts">
  import { sanitizeHrefUrl } from "../../core/markdown.ts";
  import type { WeBlogSiteHeaderProps } from "../../core/themeRegistry.ts";
  import DefaultReaderThemeToggle from "./ReaderThemeToggle.svelte";

  const {
    siteTitle,
    siteDescription,
    homeHref = "/",
    navLinks = [],
    currentPath,
    allowReaderToggle = true,
    defaultMode = "auto",
    onThemeModeChange,
    readerThemeToggleSlot,
  }: WeBlogSiteHeaderProps = $props();

  const ToggleComponent = $derived(
    readerThemeToggleSlot ?? DefaultReaderThemeToggle,
  );
  const safeHomeHref = $derived(sanitizeHrefUrl(homeHref) ?? "/");
  const safeNavLinks = $derived(
    navLinks.map((link, index) => ({
      key: `${index}:${link.label}:${link.href}`,
      label: link.label,
      external: link.external,
      safeHref: sanitizeHrefUrl(link.href, { allowMailto: true }),
    })),
  );
</script>

<header class="we-blog-site-header">
  <nav class="we-blog-header-nav">
    <div class="we-blog-brand max">
      <a class="we-blog-brand-title" href={safeHomeHref}>{siteTitle}</a>
      {#if siteDescription}
        <small class="we-blog-brand-desc">{siteDescription}</small>
      {/if}
    </div>

    {#if safeNavLinks.length > 0}
      <ul class="we-blog-nav-links">
        {#each safeNavLinks as link (link.key)}
          <li>
            {#if link.safeHref}
              <a
                href={link.safeHref}
                aria-current={currentPath === link.safeHref
                  ? "page"
                  : undefined}
                target={link.external ? "_blank" : undefined}
                rel={link.external ? "noopener noreferrer" : undefined}
              >
                {link.label}
              </a>
            {:else}
              <span class="we-blog-nav-disabled">{link.label}</span>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}

    {#if allowReaderToggle}
      <ToggleComponent {defaultMode} onChange={onThemeModeChange} />
    {/if}
  </nav>
</header>

<style>
  .we-blog-site-header {
    border-bottom: 1px solid var(--we-blog-outline, rgba(128, 128, 128, 0.35));
    background: var(--we-blog-surface, var(--surface, inherit));
  }

  .we-blog-header-nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem 1.25rem;
    max-width: 1080px;
    margin: 0 auto;
    padding: 0.85rem 1.25rem;
  }

  .we-blog-brand {
    min-width: 0;
    display: grid;
    gap: 0.15rem;
  }

  .we-blog-brand-title {
    font-size: 1.25rem;
    font-weight: 700;
    text-decoration: none;
    color: inherit;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .we-blog-brand-desc {
    opacity: 0.78;
    font-size: 0.85rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .we-blog-nav-links {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .we-blog-nav-links a {
    text-decoration: none;
    color: inherit;
    font-weight: 500;
  }

  .we-blog-nav-links a[aria-current="page"] {
    color: var(--we-blog-primary, var(--primary, currentColor));
    text-decoration: underline;
    text-underline-offset: 0.25rem;
  }

  .we-blog-nav-disabled {
    opacity: 0.6;
  }
</style>
