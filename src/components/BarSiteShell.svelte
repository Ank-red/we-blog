<script lang="ts">
  import { onMount } from "svelte";
  import {
    applySiteThemeToElement,
    normalizeSiteThemeConfig,
    subscribeSystemColorScheme,
  } from "../core/themeEngine.ts";
  import { themeTokensToStyleString } from "../core/themeRegistry.ts";
  import type { WeBlogSiteShellProps } from "../core/themeRegistry.ts";
  import type { WeBlogThemeMode } from "../core/types.ts";
  import DefaultSiteFooter from "./BarSiteFooter.svelte";
  import DefaultSiteHeader from "./BarSiteHeader.svelte";

  const {
    siteMeta,
    siteTheme,
    tokens,
    navLinks = [],
    rssHref,
    copyright,
    currentPath,
    headerSlot,
    footerSlot,
    readerThemeToggleSlot,
    children,
  }: WeBlogSiteShellProps = $props();

  const normalizedTheme = $derived(normalizeSiteThemeConfig(siteTheme));
  const inlineTokenStyle = $derived(themeTokensToStyleString(tokens));
  const HeaderComponent = $derived(headerSlot ?? DefaultSiteHeader);
  const FooterComponent = $derived(footerSlot ?? DefaultSiteFooter);

  let rootEl = $state<HTMLElement | null>(null);
  let prefersDark = $state(false);
  let readerModeOverride = $state<WeBlogThemeMode | undefined>(undefined);

  onMount(() => {
    return subscribeSystemColorScheme((isDark) => {
      prefersDark = isDark;
    });
  });

  $effect(() => {
    if (!rootEl) return;
    applySiteThemeToElement(rootEl, normalizedTheme, {
      prefersDark,
      modeOverride: readerModeOverride,
      tokens,
      syncBody: true,
    });
  });

  function handleReaderModeChange(mode: WeBlogThemeMode): void {
    readerModeOverride = mode;
  }
</script>

<div
  class="we-blog-site"
  data-we-blog-theme={normalizedTheme.activeThemeId}
  style={inlineTokenStyle || undefined}
  bind:this={rootEl}
>
  <HeaderComponent
    siteTitle={siteMeta?.title ?? "We-Blog"}
    siteDescription={siteMeta?.description}
    {navLinks}
    {currentPath}
    allowReaderToggle={normalizedTheme.allowReaderToggle}
    defaultMode={normalizedTheme.mode}
    onThemeModeChange={handleReaderModeChange}
    {readerThemeToggleSlot}
  />

  <main class="we-blog-site-main">
    {#if children}
      {@render children()}
    {/if}
  </main>

  <FooterComponent
    siteTitle={siteMeta?.title ?? "We-Blog"}
    {copyright}
    {rssHref}
  />
</div>

<style>
  .we-blog-site {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    background: var(--we-blog-surface, var(--surface, inherit));
    color: var(--we-blog-on-surface, var(--on-surface, inherit));
    font-family: var(--we-blog-font-sans, inherit);
  }

  .we-blog-site-main {
    flex: 1 0 auto;
    width: 100%;
    max-width: 1080px;
    margin: 0 auto;
    padding: 1.5rem 1.25rem;
    box-sizing: border-box;
  }
</style>
