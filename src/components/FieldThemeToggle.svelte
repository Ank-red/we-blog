<script lang="ts">
  import { onMount } from "svelte";
  import {
    DEFAULT_READER_THEME_STORAGE_KEY,
    resolveThemeMode,
    subscribeSystemColorScheme,
  } from "../core/themeEngine.ts";
  import type { WeBlogReaderThemeToggleProps } from "../core/themeRegistry.ts";
  import type { WeBlogThemeMode } from "../core/types.ts";

  const {
    defaultMode = "auto",
    storageKey = DEFAULT_READER_THEME_STORAGE_KEY,
    targetSelector,
    onChange,
  }: WeBlogReaderThemeToggleProps = $props();

  let mode = $state<WeBlogThemeMode>("auto");
  let prefersDark = $state(false);
  let initialized = $state(false);

  function formatThemeModeLabel(
    current: WeBlogThemeMode,
    resolved: "light" | "dark",
  ): string {
    if (current === "auto") {
      return `自動 (${resolved === "dark" ? "ダーク" : "ライト"})`;
    }
    return current === "dark" ? "ダーク" : "ライト";
  }

  const NEXT_THEME_MODE: Record<WeBlogThemeMode, WeBlogThemeMode> = {
    auto: "light",
    light: "dark",
    dark: "auto",
  };

  const resolvedMode = $derived(resolveThemeMode(mode, prefersDark));
  const modeLabel = $derived(formatThemeModeLabel(mode, resolvedMode));

  function applyToTarget(
    nextMode: WeBlogThemeMode,
    resolved: "light" | "dark",
  ): void {
    if (typeof globalThis.document === "undefined") return;
    const apply = (el: HTMLElement | null) => {
      if (!el) return;
      el.classList.toggle("dark", resolved === "dark");
      el.classList.toggle("light", resolved === "light");
      el.dataset["weBlogThemeMode"] = nextMode;
    };
    if (targetSelector) {
      apply(globalThis.document.querySelector<HTMLElement>(targetSelector));
      return;
    }
    // BeerCSS 5 の body.dark / body.light と html.dark / html.light の双方へ一貫適用する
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
    } catch {
      // ストレージ利用不可環境では既定値を使用
    }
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

  function cycleMode(): void {
    const next = NEXT_THEME_MODE[mode];
    mode = next;
    try {
      globalThis.localStorage?.setItem(storageKey, next);
    } catch {
      // ストレージ書き込み不可時は画面内状態のみ更新
    }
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
