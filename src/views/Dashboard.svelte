<script lang="ts">
  import { onMount, tick } from "svelte";
  import {
    applyThemeToElement,
    subscribeSystemColorScheme,
  } from "../core/themeEngine.ts";
  import type {
    WeBlogCmsThemeConfig,
    WeBlogRepoConfig,
  } from "../core/types.ts";
  import { CmsDashboardState } from "../states/cmsState.svelte.ts";
  import type { CmsSiteThemeChoice } from "../states/cmsState.svelte.ts";
  import DashboardArticleEditor from "./DashboardArticleEditor.svelte";
  import DashboardSettingsPanel from "./DashboardSettingsPanel.svelte";

  interface Props {
    repoConfig?: WeBlogRepoConfig;
    initialTheme?: Partial<WeBlogCmsThemeConfig>;
    siteThemePath?: string;
    availableSiteThemes?: readonly CmsSiteThemeChoice[];
  }

  const {
    repoConfig,
    initialTheme,
    siteThemePath,
    availableSiteThemes,
  }: Props = $props();
  const cms = new CmsDashboardState();

  let rootEl = $state<HTMLElement | null>(null);
  let deleteDialogEl = $state<HTMLDialogElement | null>(null);
  let discardDialogEl = $state<HTMLDialogElement | null>(null);
  let prefersDark = $state(false);
  let previousFocusedEl: HTMLElement | null = null;

  const FOCUSABLE_SELECTOR =
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  /** 開いている確認ダイアログ（破棄確認を優先） */
  function getOpenDialogEl(): HTMLDialogElement | null {
    if (cms.discardConfirm) return discardDialogEl;
    if (cms.deleteTarget) return deleteDialogEl;
    return null;
  }

  function getDialogFocusables(): HTMLElement[] {
    const dialogEl = getOpenDialogEl();
    if (!dialogEl) return [];
    return Array.from(
      dialogEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    );
  }

  function handleWindowKeydown(event: KeyboardEvent): void {
    const dialogEl = getOpenDialogEl();
    if (!dialogEl) return;

    if (event.key === "Escape") {
      event.preventDefault();
      if (cms.discardConfirm) {
        cms.resolveDiscardConfirm(false);
      } else {
        cms.cancelDeleteArticle();
      }
      return;
    }

    if (event.key === "Tab") {
      const focusables = getDialogFocusables();
      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active =
        typeof globalThis.document !== "undefined"
          ? (globalThis.document.activeElement as HTMLElement | null)
          : null;

      if (event.shiftKey) {
        if (!active || active === first || !dialogEl.contains(active)) {
          event.preventDefault();
          last?.focus();
        }
      } else if (!active || active === last || !dialogEl.contains(active)) {
        event.preventDefault();
        first?.focus();
      }
    }
  }

  function handleBeforeUnload(event: BeforeUnloadEvent): void {
    if (!cms.hasUnsavedChanges) return;
    event.preventDefault();
    event.returnValue = "";
  }

  onMount(() => {
    cms.hydrate({
      repoConfig,
      initialTheme,
      siteThemePath,
      availableSiteThemes,
    });
    const unsubscribe = subscribeSystemColorScheme((isDark) => {
      prefersDark = isDark;
    });
    return () => {
      unsubscribe();
      cms.dispose();
    };
  });

  $effect(() => {
    if (!rootEl) return;
    cms.resolvedMode = applyThemeToElement(rootEl, cms.theme, { prefersDark });
  });

  $effect(() => {
    const isOpen = cms.deleteTarget !== null || cms.discardConfirm !== null;
    if (isOpen) {
      previousFocusedEl =
        typeof globalThis.document !== "undefined" &&
        globalThis.document.activeElement instanceof HTMLElement
          ? globalThis.document.activeElement
          : null;
      void tick().then(() => {
        const focusables = getDialogFocusables();
        focusables[0]?.focus();
      });
    } else if (previousFocusedEl) {
      const target = previousFocusedEl;
      previousFocusedEl = null;
      target.focus();
    }
  });
</script>

<svelte:window
  onkeydown={handleWindowKeydown}
  onbeforeunload={handleBeforeUnload}
/>

<main class="we-blog-cms responsive surface" bind:this={rootEl}>
  <header class="cms-header row">
    <div class="max cms-title-wrap">
      <h5 class="no-margin">We-Blog CMS</h5>
      {#if cms.hasRepoConfig}
        <small class="cms-repo-label">
          {cms.repoConfig.owner}/{cms.repoConfig.repo}
          ({cms.repoConfig.branch ?? "prime"})
        </small>
      {/if}
    </div>
    <span class="chip small">
      {cms.theme.preset === "custom" ? "Custom" : "BeerCSS"} · {cms.resolvedMode}
    </span>
    <span class="chip">
      {cms.isSaved ? "認証済" : "未認証"}
    </span>
  </header>

  <nav class="tabs left-align">
    <button
      type="button"
      class={["transparent", cms.activeTab === "articles" && "active"]}
      onclick={() => cms.selectTab("articles")}
    >
      記事一覧 ({cms.articles.length})
    </button>
    <button
      type="button"
      class={["transparent", cms.activeTab === "editor" && "active"]}
      onclick={() => cms.selectTab("editor")}
    >
      {cms.isEditingExisting ? "エディタ（編集中）" : "エディタ（新規）"}
    </button>
    <button
      type="button"
      class={["transparent", cms.activeTab === "settings" && "active"]}
      onclick={() => cms.selectTab("settings")}
    >
      設定
    </button>
  </nav>

  {#if cms.pendingDraft}
    <article
      class="border round padding cms-draft-banner"
      role="region"
      aria-label="未保存の下書き通知"
    >
      <div class="row cms-toolbar no-margin">
        <div class="max cms-title-wrap">
          <strong>未保存の下書きが見つかりました</strong>
          <small class="cms-repo-label">
            タイトル: {cms.pendingDraft.title || "（無題）"} · slug: {cms
              .pendingDraft.slug}
            · 保存日時: {cms.pendingDraft.savedAt
              .slice(0, 19)
              .replace("T", " ")}
          </small>
        </div>
        <button
          type="button"
          class="small"
          onclick={() => cms.restorePendingDraft()}
        >
          下書きを復元
        </button>
        <button
          type="button"
          class="small border"
          onclick={() => cms.discardPendingDraft()}
        >
          破棄
        </button>
      </div>
    </article>
  {/if}

  {#if cms.statusMessage}
    <article
      class="border round padding cms-status"
      data-status-kind={cms.statusKind}
      role="status"
    >
      <p class="no-margin">{cms.statusMessage}</p>
    </article>
  {/if}

  {#if cms.activeTab === "articles"}
    <article class="border round padding">
      <div class="row cms-toolbar">
        <label for="wb-list-search" class="cms-sr-only">
          記事をスラグ・ファイル名で検索
        </label>
        <div class="field border round max cms-search-field">
          <input
            id="wb-list-search"
            type="search"
            bind:value={cms.listQuery}
            placeholder="スラグ・ファイル名で検索"
          />
        </div>
        <button
          type="button"
          class="border"
          disabled={cms.isLoadingList || !cms.isSaved}
          onclick={() => cms.fetchArticleList()}
        >
          {cms.isLoadingList ? "読込中..." : "一覧を更新"}
        </button>
        <button type="button" onclick={() => cms.startNewArticle()}>
          新規作成
        </button>
      </div>

      {#if !cms.isSaved || !cms.hasRepoConfig}
        <p class="cms-empty-note">
          まず「設定」タブからリポジトリ情報と GitHub Fine-grained PAT
          を保存してください。
        </p>
      {:else if cms.filteredArticles.length === 0}
        <p class="cms-empty-note">
          {cms.isLoadingList
            ? "記事一覧を読み込んでいます..."
            : "条件に一致する記事がありません。"}
        </p>
      {:else}
        <ul class="list border cms-article-list">
          {#each cms.filteredArticles as item (item.path)}
            <li class="cms-article-row">
              <div class="max cms-article-meta">
                <strong class="cms-ellipsis">{item.slug}</strong>
                <small class="cms-ellipsis">{item.path} · {item.size} B</small>
              </div>
              <nav class="cms-row-actions">
                <button
                  type="button"
                  class="small border"
                  disabled={cms.isLoadingArticle}
                  onclick={() => cms.openArticle(item)}
                >
                  編集
                </button>
                <button
                  type="button"
                  class="small border error-text"
                  onclick={() => cms.requestDeleteArticle(item)}
                >
                  削除
                </button>
              </nav>
            </li>
          {/each}
        </ul>
      {/if}
    </article>
  {:else if cms.activeTab === "editor"}
    <DashboardArticleEditor {cms} />
  {:else}
    <DashboardSettingsPanel {cms} />
  {/if}

  {#if cms.deleteTarget}
    <button
      type="button"
      class="overlay active cms-dialog-backdrop"
      aria-label="削除確認ダイアログを閉じる"
      tabindex="-1"
      disabled={cms.isDeleting}
      onclick={() => cms.cancelDeleteArticle()}
    ></button>
    <dialog
      bind:this={deleteDialogEl}
      class="active cms-delete-dialog"
      open
      aria-modal="true"
      aria-labelledby="wb-delete-dialog-title"
      aria-describedby="wb-delete-dialog-desc"
    >
      <h6 id="wb-delete-dialog-title">記事の削除確認</h6>
      <p id="wb-delete-dialog-desc">
        記事 <strong>{cms.deleteTarget.path}</strong> をリポジトリから削除しますか？この操作は
        Git コミットとして記録されます。
      </p>
      <nav class="right-align">
        <button
          type="button"
          class="border"
          disabled={cms.isDeleting}
          onclick={() => cms.cancelDeleteArticle()}
        >
          キャンセル
        </button>
        <button
          type="button"
          disabled={cms.isDeleting}
          onclick={() => cms.confirmDeleteArticle()}
        >
          {cms.isDeleting ? "削除中..." : "削除する"}
        </button>
      </nav>
    </dialog>
  {/if}

  {#if cms.discardConfirm}
    <button
      type="button"
      class="overlay active cms-dialog-backdrop"
      aria-label="破棄確認ダイアログを閉じる"
      tabindex="-1"
      onclick={() => cms.resolveDiscardConfirm(false)}
    ></button>
    <dialog
      bind:this={discardDialogEl}
      class="active cms-delete-dialog"
      open
      aria-modal="true"
      aria-labelledby="wb-discard-dialog-title"
      aria-describedby="wb-discard-dialog-desc"
    >
      <h6 id="wb-discard-dialog-title">未保存の変更があります</h6>
      <p id="wb-discard-dialog-desc">{cms.discardConfirm.message}</p>
      <nav class="right-align">
        <button
          type="button"
          class="border"
          onclick={() => cms.resolveDiscardConfirm(false)}
        >
          キャンセル
        </button>
        <button type="button" onclick={() => cms.resolveDiscardConfirm(true)}>
          破棄して続ける
        </button>
      </nav>
    </dialog>
  {/if}
</main>

<style>
  .we-blog-cms {
    display: grid;
    gap: 1rem;
    padding: 1.5rem;
    max-width: 1080px;
    margin: 0 auto;
    background-color: var(--surface, inherit);
    color: var(--on-surface, inherit);
    border-radius: 0.75rem;
  }

  .cms-title-wrap,
  .cms-article-meta {
    min-width: 0;
  }

  .cms-repo-label {
    display: block;
    opacity: 0.78;
    font-size: 0.85rem;
  }

  .cms-ellipsis {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .we-blog-cms :global(.tabs > button) {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-block-size: 3rem;
    padding: 0.5rem 1rem;
    font-size: 0.875rem;
    font-weight: 500;
    color: var(--on-surface-variant, inherit);
    border-radius: 0;
  }

  .we-blog-cms :global(.tabs > button.active) {
    color: var(--primary, currentColor) !important;
  }

  .we-blog-cms :global(.tabs > button.active::before) {
    content: "";
    position: absolute;
    inset: auto 0 0 0;
    block-size: 0.125rem;
    background-color: var(--primary, currentColor);
  }

  .cms-draft-banner {
    background: var(--primary-container, rgba(103, 80, 164, 0.12));
    color: var(--on-primary-container, inherit);
    border-color: var(--primary, #6750a4);
  }

  .cms-status[data-status-kind="error"] {
    border-color: var(--error, #b3261e);
    background: var(--error-container, rgba(179, 38, 30, 0.08));
    color: var(--on-error-container, inherit);
  }

  .cms-status[data-status-kind="success"] {
    border-color: var(--primary, #6750a4);
  }

  .cms-toolbar {
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-bottom: 1rem;
  }

  .cms-toolbar.no-margin {
    margin-bottom: 0;
  }

  .cms-search-field {
    margin: 0;
    min-width: min(100%, 200px);
  }

  .cms-sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .cms-dialog-backdrop {
    border: 0;
    padding: 0;
    margin: 0;
    border-radius: 0;
  }

  .cms-article-list {
    margin-top: 0.5rem;
  }

  .cms-article-row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 0.75rem;
  }

  .cms-row-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .cms-empty-note {
    margin-top: 0.5rem;
    margin-bottom: 0.75rem;
    opacity: 0.85;
  }

  .cms-delete-dialog {
    max-width: 440px;
    width: calc(100% - 2rem);
  }
</style>
