<script>
  import { onMount } from "svelte";
  import {
    DEFAULT_READER_THEME_STORAGE_KEY,
    resolveThemeMode,
    subscribeSystemColorScheme,
  } from "../core/themeEngine.js";
  const {
    defaultMode = "auto",
    storageKey = DEFAULT_READER_THEME_STORAGE_KEY,
    targetSelector,
    onChange,
  } = $props();
  let mode = $state("auto");
  let prefersDark = $state(false);
  let initialized = $state(false);
  function formatThemeModeLabel(current, resolved) {
    if (current === "auto") {
      return `自動 (${resolved === "dark" ? "ダーク" : "ライト"})`;
    }
    return current === "dark" ? "ダーク" : "ライト";
  }
  const NEXT_THEME_MODE = {
    auto: "light",
    light: "dark",
    dark: "auto",
  };
  const resolvedMode = $derived(resolveThemeMode(mode, prefersDark));
  const modeLabel = $derived(formatThemeModeLabel(mode, resolvedMode));
  function applyToTarget(nextMode, resolved) {
    if (typeof globalThis.document === "undefined") return;
    const apply = (el) => {
      if (!el) return;
      el.classList.toggle("dark", resolved === "dark");
      el.classList.toggle("light", resolved === "light");
      el.dataset["weBlogThemeMode"] = nextMode;
    };
    if (targetSelector) {
      apply(globalThis.document.querySelector(targetSelector));
      return;
    }
    apply(globalThis.document.documentElement);
    apply(globalThis.document.body);
  }
  onMount(() => {
    mode = defaultMode;
    try {
      const saved = globalThis.localStorage?.getItem(storageKey);
      if (saved === "auto" || saved === "light" || saved === "dark") {
        mode = saved;
      }
    } catch {}
    initialized = true;
    return subscribeSystemColorScheme((isDark) => {
      prefersDark = isDark;
    });
  });
  $effect(() => {
    if (!initialized) return;
    const resolved = resolveThemeMode(mode, prefersDark);
    applyToTarget(mode, resolved);
    onChange?.(mode, resolved);
  });
  function cycleMode() {
    const next = NEXT_THEME_MODE[mode];
    mode = next;
    try {
      globalThis.localStorage?.setItem(storageKey, next);
    } catch {}
  }
</script>

<button
  type="button"
  class="we-blog-theme-toggle small border round"
  aria-label={`カラーモード切替（現在: ${modeLabel}）`}
  title={`カラーモード切替（現在: ${modeLabel}）`}
  onclick={cycleMode}
>
  <span>{modeLabel}</span>
</button>

<style>
  .we-blog-theme-toggle {
    white-space: nowrap;
    border-radius: var(--we-blog-radius-button, 9999px);
  }
</style>
