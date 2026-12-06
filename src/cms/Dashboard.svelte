<script lang="ts">
  import { onMount } from "svelte";
  import type {
    WeBlogRepoConfig,
    WeBlogThemeConfig,
    WeBlogThemeMode,
    WeBlogThemePreset,
  } from "../core/types.ts";
  import { CmsDashboardState } from "../states/cmsState.svelte.ts";

  interface Props {
    repoConfig?: WeBlogRepoConfig;
    initialTheme?: Partial<WeBlogThemeConfig>;
  }

  const { repoConfig, initialTheme }: Props = $props();
  const cms = new CmsDashboardState();

  onMount(() => {
    cms.hydrate({ repoConfig, initialTheme });
  });

  function onModeChange(event: Event): void {
    const value = (event.currentTarget as HTMLSelectElement)
      .value as WeBlogThemeMode;
    cms.updateTheme({ mode: value });
  }

  function onPresetChange(event: Event): void {
    const value = (event.currentTarget as HTMLSelectElement)
      .value as WeBlogThemePreset;
    cms.updateTheme({ preset: value });
  }

  function onPrimaryColorChange(event: Event): void {
    const value = (event.currentTarget as HTMLInputElement).value;
    cms.updateTheme({ primaryColor: value });
  }
</script>

<main
  class="we-blog-cms responsive"
  class:dark={cms.theme.mode === "dark"}
  class:light={cms.theme.mode === "light"}
  data-theme-preset={cms.theme.preset}
  style:--we-blog-primary={cms.theme.primaryColor ?? "#6750a4"}
>
  <header class="row">
    <h5 class="max">We-Blog CMS</h5>
    <span class="chip">
      {cms.isSaved ? "トークン保存済" : "未認証"}
    </span>
  </header>

  <article class="border round padding">
    <h6>GitHub 認証・リポジトリ設定</h6>
    <div class="grid">
      <div class="s12 m6 field label border">
        <input id="wb-owner" type="text" bind:value={cms.repoConfig.owner} />
        <label for="wb-owner">Owner</label>
      </div>
      <div class="s12 m6 field label border">
        <input id="wb-repo" type="text" bind:value={cms.repoConfig.repo} />
        <label for="wb-repo">Repository</label>
      </div>
      <div class="s12 m6 field label border">
        <input id="wb-branch" type="text" bind:value={cms.repoConfig.branch} />
        <label for="wb-branch">Branch</label>
      </div>
      <div class="s12 m6 field label border">
        <input
          id="wb-content-dir"
          type="text"
          bind:value={cms.repoConfig.contentDir}
        />
        <label for="wb-content-dir">Content Directory</label>
      </div>
      <div class="s12 field label border">
        <input
          id="wb-token"
          type="password"
          bind:value={cms.token}
          placeholder="Fine-grained PAT"
        />
        <label for="wb-token">GitHub Fine-grained PAT</label>
      </div>
    </div>
    <nav>
      <button type="button" onclick={() => cms.saveToken()}>保存</button>
      <button type="button" class="border" onclick={() => cms.clearToken()}>
        クリア
      </button>
    </nav>
  </article>

  <article class="border round padding">
    <h6>テーマ設定</h6>
    <div class="grid">
      <div class="s12 m4 field label border">
        <select
          id="wb-theme-mode"
          value={cms.theme.mode}
          onchange={onModeChange}
        >
          <option value="auto">自動 (Device)</option>
          <option value="light">ライト</option>
          <option value="dark">ダーク</option>
        </select>
        <label for="wb-theme-mode">カラーモード</label>
      </div>
      <div class="s12 m4 field label border">
        <select
          id="wb-theme-preset"
          value={cms.theme.preset}
          onchange={onPresetChange}
        >
          <option value="beercss">BeerCSS (既定)</option>
          <option value="custom">カスタム</option>
        </select>
        <label for="wb-theme-preset">UI プリセット</label>
      </div>
      <div class="s12 m4 field label border">
        <input
          id="wb-theme-color"
          type="color"
          value={cms.theme.primaryColor ?? "#6750a4"}
          oninput={onPrimaryColorChange}
        />
        <label for="wb-theme-color">アクセントカラー</label>
      </div>
    </div>
  </article>

  <article class="border round padding">
    <h6>記事の作成・送信</h6>
    <div class="grid">
      <div class="s12 m6 field label border">
        <input id="wb-slug" type="text" bind:value={cms.slug} />
        <label for="wb-slug">ファイル名 (slug)</label>
      </div>
      <div class="s12 m6 field label border">
        <input id="wb-date" type="date" bind:value={cms.date} />
        <label for="wb-date">日付</label>
      </div>
      <div class="s12 field label border">
        <input id="wb-title" type="text" bind:value={cms.title} />
        <label for="wb-title">タイトル</label>
      </div>
      <div class="s12 field textarea label border">
        <textarea id="wb-body" rows="8" bind:value={cms.body}></textarea>
        <label for="wb-body">本文 (Markdown)</label>
      </div>
    </div>
    <nav>
      <button
        type="button"
        disabled={!cms.canSubmit}
        onclick={() => cms.submitArticle()}
      >
        {cms.isSubmitting ? "送信中..." : "記事を送信"}
      </button>
    </nav>
    {#if cms.statusMessage}
      <p class="status-message">{cms.statusMessage}</p>
    {/if}
  </article>
</main>

<style>
  .we-blog-cms {
    display: grid;
    gap: 1rem;
    padding: 1.5rem;
    max-width: 960px;
    margin: 0 auto;
  }

  .status-message {
    margin-top: 0.75rem;
    font-size: 0.95rem;
  }
</style>
