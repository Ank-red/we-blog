<script lang="ts">
  import { onMount } from "svelte";
  import {
    applyThemeToElement,
    DEFAULT_PRIMARY_COLOR,
    DEFAULT_SECONDARY_COLOR,
    subscribeSystemColorScheme,
  } from "../core/themeEngine.ts";
  import type {
    WeBlogCmsThemeConfig,
    WeBlogRepoConfig,
    WeBlogStorageMode,
    WeBlogThemeMode,
    WeBlogThemePreset,
  } from "../core/types.ts";
  import {
    CmsDashboardState,
    type CmsSiteThemeChoice,
  } from "../states/cmsState.svelte.ts";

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
  let prefersDark = $state(false);

  onMount(() => {
    cms.hydrate({
      repoConfig,
      initialTheme,
      siteThemePath,
      availableSiteThemes,
    });
    return subscribeSystemColorScheme((isDark) => {
      prefersDark = isDark;
    });
  });

  $effect(() => {
    if (!rootEl) return;
    cms.resolvedMode = applyThemeToElement(rootEl, cms.theme, { prefersDark });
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

  function onCustomCssChange(event: Event): void {
    const value = (event.currentTarget as HTMLTextAreaElement).value;
    cms.updateTheme({ customCss: value });
  }

  function onSiteThemeIdChange(event: Event): void {
    const value = (event.currentTarget as HTMLInputElement).value;
    cms.updateSiteTheme({ activeThemeId: value });
  }

  function onSiteThemeModeChange(event: Event): void {
    const value = (event.currentTarget as HTMLSelectElement)
      .value as WeBlogThemeMode;
    cms.updateSiteTheme({ mode: value });
  }

  function onSitePrimaryColorChange(event: Event): void {
    const value = (event.currentTarget as HTMLInputElement).value;
    cms.updateSiteTheme({ primaryColor: value });
  }

  function onSiteSecondaryColorChange(event: Event): void {
    const value = (event.currentTarget as HTMLInputElement).value;
    cms.updateSiteTheme({ secondaryColor: value });
  }

  function onSiteCustomCssChange(event: Event): void {
    const value = (event.currentTarget as HTMLTextAreaElement).value;
    cms.updateSiteTheme({ customCss: value });
  }

  function onSitePostsPerPageChange(event: Event): void {
    const parsed = Number.parseInt(
      (event.currentTarget as HTMLInputElement).value,
      10,
    );
    if (Number.isFinite(parsed) && parsed > 0) {
      cms.updateSiteThemeLayout({ postsPerPage: parsed });
    }
  }

  function onSiteUraraThemeNameChange(event: Event): void {
    const value = (event.currentTarget as HTMLInputElement).value;
    cms.updateSiteThemeUrara({ themeName: value.trim() || undefined });
  }

  function onStorageModeChange(event: Event): void {
    const value = (event.currentTarget as HTMLSelectElement)
      .value as WeBlogStorageMode;
    cms.setStorageMode(value);
  }

  function onImageFileChange(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      void cms.uploadImageFile(file);
    }
    input.value = "";
  }
</script>

<main class="we-blog-cms responsive" bind:this={rootEl}>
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
    <span class="chip">
      {cms.isSaved ? "認証済" : "未認証"}
    </span>
  </header>

  <nav class="tabs left-align">
    <button
      type="button"
      class="transparent"
      class:active={cms.activeTab === "articles"}
      onclick={() => cms.selectTab("articles")}
    >
      記事一覧 ({cms.articles.length})
    </button>
    <button
      type="button"
      class="transparent"
      class:active={cms.activeTab === "editor"}
      onclick={() => cms.selectTab("editor")}
    >
      {cms.isEditingExisting ? "エディタ（編集中）" : "エディタ（新規）"}
    </button>
    <button
      type="button"
      class="transparent"
      class:active={cms.activeTab === "settings"}
      onclick={() => cms.selectTab("settings")}
    >
      設定
    </button>
  </nav>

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
    <article class="border round padding">
      <div class="row cms-editor-head">
        <div class="max cms-title-wrap">
          <h6 class="no-margin">
            {cms.isEditingExisting ? "既存記事の編集" : "新規記事の作成"}
          </h6>
          {#if cms.editingSha}
            <small class="cms-repo-label">
              SHA: {cms.editingSha.slice(0, 8)} · 読了目安 約 {cms.readingTimeMinutes}
              分
            </small>
          {:else}
            <small class="cms-repo-label">
              読了目安 約 {cms.readingTimeMinutes} 分
            </small>
          {/if}
        </div>
        <button
          type="button"
          class="small border"
          onclick={() => {
            cms.showPreview = !cms.showPreview;
          }}
        >
          {cms.showPreview ? "プレビューを隠す" : "プレビューを表示"}
        </button>
        {#if cms.isEditingExisting}
          <button
            type="button"
            class="small border"
            onclick={() => cms.startNewArticle()}
          >
            新規に切替
          </button>
        {/if}
      </div>

      <div class="grid">
        <div class="s12 m6 field label border">
          <input
            id="wb-slug"
            type="text"
            bind:value={cms.slug}
            readonly={cms.isEditingExisting}
          />
          <label for="wb-slug">
            {cms.isEditingExisting
              ? "ファイル名 (slug・編集中は固定)"
              : "ファイル名 (slug)"}
          </label>
        </div>
        <div class="s12 m3 field label border">
          <input id="wb-date" type="date" bind:value={cms.date} />
          <label for="wb-date">公開日</label>
        </div>
        <div class="s12 m3 field label border">
          <input id="wb-updated-at" type="date" bind:value={cms.updatedAt} />
          <label for="wb-updated-at">更新日（任意）</label>
        </div>

        <div class="s12 field label border">
          <input id="wb-title" type="text" bind:value={cms.title} />
          <label for="wb-title">タイトル</label>
        </div>

        <div class="s12 field label border">
          <input id="wb-description" type="text" bind:value={cms.description} />
          <label for="wb-description">概要（省略時は本文から自動抜粋）</label>
        </div>

        <div class="s12 m4 field label border">
          <input id="wb-category" type="text" bind:value={cms.category} />
          <label for="wb-category">カテゴリ</label>
        </div>
        <div class="s12 m8 field label border">
          <input
            id="wb-tags"
            type="text"
            bind:value={cms.tagsInput}
            placeholder="Astro, Svelte, 開発メモ"
          />
          <label for="wb-tags">タグ（カンマ区切り）</label>
        </div>

        <div class="s12 m6 field label border">
          <input id="wb-cover" type="text" bind:value={cms.cover} />
          <label for="wb-cover">カバー画像パス（任意）</label>
        </div>
        <div class="s12 m6 field label border">
          <input id="wb-author" type="text" bind:value={cms.author} />
          <label for="wb-author">著者名（任意）</label>
        </div>
      </div>

      {#if cms.parsedTags.length > 0}
        <div class="cms-tag-chips">
          {#each cms.parsedTags as tag (tag)}
            <span class="chip small">{tag}</span>
          {/each}
        </div>
      {/if}

      <div class="row cms-editor-options">
        <label class="checkbox">
          <input type="checkbox" bind:checked={cms.draft} />
          <span>下書き（draft）として保存</span>
        </label>
        <div class="max"></div>
        <label class="button small border cms-upload-btn">
          <span
            >{cms.isUploadingImage ? "送信中..." : "画像をアップロード"}</span
          >
          <input
            type="file"
            accept="image/*"
            disabled={cms.isUploadingImage || !cms.isSaved}
            onchange={onImageFileChange}
          />
        </label>
      </div>

      <div class="cms-editor-panes" class:with-preview={cms.showPreview}>
        <div class="cms-pane">
          <div class="field textarea label border">
            <textarea id="wb-body" rows="14" bind:value={cms.body}></textarea>
            <label for="wb-body">本文 (Markdown)</label>
          </div>
        </div>

        {#if cms.showPreview}
          <section class="cms-pane border round padding cms-preview">
            <header class="cms-preview-head">
              <strong>安全プレビュー</strong>
              {#if cms.autoExcerpt}
                <small class="cms-ellipsis">抜粋: {cms.autoExcerpt}</small>
              {/if}
            </header>
            <div class="cms-preview-body">
              {#if cms.previewHtml}
                {@html cms.previewHtml}
              {:else}
                <p class="cms-empty-note">
                  本文を入力するとプレビューが表示されます。
                </p>
              {/if}
            </div>
          </section>
        {/if}
      </div>

      <div class="field label border">
        <input
          id="wb-commit-msg"
          type="text"
          bind:value={cms.commitMessage}
          placeholder="省略時は自動でコミットメッセージを生成します"
        />
        <label for="wb-commit-msg">コミットメッセージ（任意）</label>
      </div>

      <nav class="cms-editor-actions">
        <button
          type="button"
          disabled={!cms.canSubmit}
          onclick={() => cms.submitArticle()}
        >
          {#if cms.isSubmitting}
            送信中...
          {:else if cms.isEditingExisting}
            記事を上書き更新
          {:else}
            記事を新規投稿
          {/if}
        </button>
      </nav>
    </article>
  {:else}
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
        <div class="s12 m4 field label border">
          <input
            id="wb-branch"
            type="text"
            bind:value={cms.repoConfig.branch}
          />
          <label for="wb-branch">Branch</label>
        </div>
        <div class="s12 m4 field label border">
          <input
            id="wb-content-dir"
            type="text"
            bind:value={cms.repoConfig.contentDir}
          />
          <label for="wb-content-dir">Content Directory</label>
        </div>
        <div class="s12 m4 field label border">
          <input
            id="wb-assets-dir"
            type="text"
            bind:value={cms.repoConfig.assetsDir}
          />
          <label for="wb-assets-dir">Assets Directory</label>
        </div>
        <div class="s12 m4 field label border">
          <select
            id="wb-storage-mode"
            value={cms.storageMode}
            onchange={onStorageModeChange}
          >
            <option value="local">localStorage（永続保持）</option>
            <option value="session">sessionStorage（タブ終了で消去）</option>
          </select>
          <label for="wb-storage-mode">PAT 保存先</label>
        </div>
        <div class="s12 m8 field label border">
          <input
            id="wb-token"
            type="password"
            bind:value={cms.token}
            placeholder="Fine-grained PAT"
          />
          <label for="wb-token">GitHub Fine-grained PAT</label>
        </div>
      </div>

      <nav class="cms-settings-actions">
        <button type="button" onclick={() => cms.saveToken()}>
          設定・トークンを保存
        </button>
        <button
          type="button"
          class="border"
          disabled={cms.isCheckingConnection || !cms.hasRepoConfig}
          onclick={() => cms.testConnection()}
        >
          {cms.isCheckingConnection ? "接続確認中..." : "接続テスト"}
        </button>
        <button
          type="button"
          class="border"
          onclick={() => cms.saveRepoSettings()}
        >
          リポジトリ設定のみ保存
        </button>
        <button type="button" class="border" onclick={() => cms.clearToken()}>
          トークンをクリア
        </button>
      </nav>

      {#if cms.connectionMessage}
        <p class="cms-connection-note" data-connection={cms.connectionStatus}>
          {cms.connectionMessage}
        </p>
      {/if}
    </article>

    <article class="border round padding">
      <h6>管理画面のテーマ設定（このブラウザのみ）</h6>
      <p class="cms-section-note">
        この設定は編集者個人のブラウザストレージにのみ保存され、公開サイトの見た目には影響しません。
      </p>
      <div class="grid">
        <div class="s12 m4 field label border">
          <select
            id="wb-theme-mode"
            value={cms.theme.mode}
            onchange={onModeChange}
          >
            <option value="auto">自動 (OS 連動: {cms.resolvedMode})</option>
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
            value={cms.theme.primaryColor ?? DEFAULT_PRIMARY_COLOR}
            oninput={onPrimaryColorChange}
          />
          <label for="wb-theme-color">アクセントカラー</label>
        </div>
        <div class="s12 field textarea label border">
          <textarea
            id="wb-custom-css"
            rows="4"
            value={cms.theme.customCss ?? ""}
            oninput={onCustomCssChange}
            placeholder=".we-blog-cms &#123; max-width: 1120px; &#125;"
          ></textarea>
          <label for="wb-custom-css">
            管理画面カスタム CSS（@import 等は自動除去）
          </label>
        </div>
      </div>
    </article>

    <article class="border round padding">
      <div class="row cms-editor-head">
        <div class="max cms-title-wrap">
          <h6 class="no-margin">
            公開サイトのテーマ設定（GitHub リポジトリへ保存・閲覧側へ反映）
          </h6>
          <small class="cms-repo-label">
            保存先: {cms.siteThemePath}
            {#if cms.siteThemeSha}
              · SHA: {cms.siteThemeSha.slice(0, 8)}
            {:else if cms.isSiteThemeDefault}
              · 未作成（既定値）
            {/if}
          </small>
        </div>
        <button
          type="button"
          class="small border"
          disabled={cms.isLoadingSiteTheme ||
            !cms.isSaved ||
            !cms.hasRepoConfig}
          onclick={() => cms.fetchSiteThemeConfig()}
        >
          {cms.isLoadingSiteTheme ? "読込中..." : "GitHub から再読込"}
        </button>
      </div>

      <p class="cms-section-note">
        公開ブログ閲覧側のテーマパッケージ・カラー・レイアウト表示項目をリポジトリ内
        JSON ファイルへコミットして反映します。
      </p>

      <div class="grid">
        <div class="s12 m6 field label border">
          <input
            id="wb-site-theme-path"
            type="text"
            bind:value={cms.siteThemePath}
          />
          <label for="wb-site-theme-path">設定ファイルパス</label>
        </div>
        <div class="s12 m6 field label border">
          <input
            id="wb-site-theme-id"
            type="text"
            list="wb-site-theme-choices"
            value={cms.siteTheme.activeThemeId}
            oninput={onSiteThemeIdChange}
          />
          <label for="wb-site-theme-id">公開テーマ ID (activeThemeId)</label>
          <datalist id="wb-site-theme-choices">
            {#each cms.availableSiteThemes as choice (choice.id)}
              <option value={choice.id}>{choice.name}</option>
            {/each}
          </datalist>
        </div>

        <div class="s12 m4 field label border">
          <select
            id="wb-site-theme-mode"
            value={cms.siteTheme.mode}
            onchange={onSiteThemeModeChange}
          >
            <option value="auto">自動 (閲覧者 OS 連動)</option>
            <option value="light">ライト</option>
            <option value="dark">ダーク</option>
          </select>
          <label for="wb-site-theme-mode">既定カラーモード</label>
        </div>
        <div class="s12 m4 field label border">
          <input
            id="wb-site-primary-color"
            type="color"
            value={cms.siteTheme.primaryColor ?? DEFAULT_PRIMARY_COLOR}
            oninput={onSitePrimaryColorChange}
          />
          <label for="wb-site-primary-color">プライマリカラー</label>
        </div>
        <div class="s12 m4 field label border">
          <input
            id="wb-site-secondary-color"
            type="color"
            value={cms.siteTheme.secondaryColor ?? DEFAULT_SECONDARY_COLOR}
            oninput={onSiteSecondaryColorChange}
          />
          <label for="wb-site-secondary-color">セカンダリカラー</label>
        </div>

        <div class="s12 m4 field label border">
          <input
            id="wb-site-posts-per-page"
            type="number"
            min="1"
            max="100"
            value={cms.siteTheme.layout.postsPerPage ?? 10}
            oninput={onSitePostsPerPageChange}
          />
          <label for="wb-site-posts-per-page">1 ページあたりの記事件数</label>
        </div>
        <div class="s12 m8 field label border">
          <input
            id="wb-site-urara-theme"
            type="text"
            value={cms.siteTheme.urara?.themeName ?? ""}
            oninput={onSiteUraraThemeNameChange}
            placeholder="例: cupcake / dracula（Urara 互換テーマ使用時）"
          />
          <label for="wb-site-urara-theme">
            Urara テーマ名（任意・将来互換）
          </label>
        </div>
      </div>

      <div class="cms-checkbox-group">
        <label class="checkbox">
          <input
            type="checkbox"
            checked={cms.siteTheme.allowReaderToggle}
            onchange={(e) =>
              cms.updateSiteTheme({
                allowReaderToggle: (e.currentTarget as HTMLInputElement)
                  .checked,
              })}
          />
          <span>閲覧者によるライト/ダーク切替を許可</span>
        </label>
        <label class="checkbox">
          <input
            type="checkbox"
            checked={cms.siteTheme.layout.showReadingTime !== false}
            onchange={(e) =>
              cms.updateSiteThemeLayout({
                showReadingTime: (e.currentTarget as HTMLInputElement).checked,
              })}
          />
          <span>読了目安時間を表示</span>
        </label>
        <label class="checkbox">
          <input
            type="checkbox"
            checked={cms.siteTheme.layout.showToc !== false}
            onchange={(e) =>
              cms.updateSiteThemeLayout({
                showToc: (e.currentTarget as HTMLInputElement).checked,
              })}
          />
          <span>目次 (TOC) を表示</span>
        </label>
        <label class="checkbox">
          <input
            type="checkbox"
            checked={cms.siteTheme.layout.showAuthorCard !== false}
            onchange={(e) =>
              cms.updateSiteThemeLayout({
                showAuthorCard: (e.currentTarget as HTMLInputElement).checked,
              })}
          />
          <span>著者カードを表示</span>
        </label>
        <label class="checkbox">
          <input
            type="checkbox"
            checked={cms.siteTheme.layout.showRelatedArticles !== false}
            onchange={(e) =>
              cms.updateSiteThemeLayout({
                showRelatedArticles: (e.currentTarget as HTMLInputElement)
                  .checked,
              })}
          />
          <span>関連記事を表示</span>
        </label>
        <label class="checkbox">
          <input
            type="checkbox"
            checked={cms.siteTheme.urara?.enableMicroformats !== false}
            onchange={(e) =>
              cms.updateSiteThemeUrara({
                enableMicroformats: (e.currentTarget as HTMLInputElement)
                  .checked,
              })}
          />
          <span>Microformats2 (h-entry / e-content) を出力</span>
        </label>
      </div>

      <div class="field textarea label border">
        <textarea
          id="wb-site-custom-css"
          rows="4"
          value={cms.siteTheme.customCss ?? ""}
          oninput={onSiteCustomCssChange}
          placeholder=".we-blog-site &#123; --we-blog-radius-card: 1rem; &#125;"
        ></textarea>
        <label for="wb-site-custom-css">
          公開サイトカスタム CSS（@import 等は自動除去）
        </label>
      </div>

      <div class="field label border">
        <input
          id="wb-site-theme-commit-msg"
          type="text"
          bind:value={cms.siteThemeCommitMessage}
          placeholder="省略時は自動でコミットメッセージを生成します"
        />
        <label for="wb-site-theme-commit-msg">コミットメッセージ（任意）</label>
      </div>

      <nav class="cms-settings-actions">
        <button
          type="button"
          disabled={cms.isSavingSiteTheme || !cms.isSaved || !cms.hasRepoConfig}
          onclick={() => cms.saveSiteThemeConfig()}
        >
          {cms.isSavingSiteTheme
            ? "保存中..."
            : "公開サイトテーマを GitHub へ保存"}
        </button>
      </nav>

      {#if cms.siteThemeStatusMessage}
        <p
          class="cms-connection-note"
          data-status-kind={cms.siteThemeStatusKind}
        >
          {cms.siteThemeStatusMessage}
        </p>
      {/if}
    </article>
  {/if}

  {#if cms.deleteTarget}
    <div class="overlay active" role="presentation"></div>
    <dialog class="active cms-delete-dialog" open>
      <h6>記事の削除確認</h6>
      <p>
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
</main>

<style>
  .we-blog-cms {
    display: grid;
    gap: 1rem;
    padding: 1.5rem;
    max-width: 1080px;
    margin: 0 auto;
  }

  .cms-title-wrap,
  .cms-article-meta,
  .cms-pane {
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

  .cms-status[data-status-kind="error"] {
    border-color: var(--error, #b3261e);
  }

  .cms-status[data-status-kind="success"] {
    border-color: var(--primary, #6750a4);
  }

  .cms-toolbar,
  .cms-editor-head,
  .cms-editor-options {
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-bottom: 1rem;
  }

  .cms-search-field {
    margin: 0;
    min-width: 200px;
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

  .cms-row-actions,
  .cms-settings-actions,
  .cms-editor-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .cms-tag-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0.5rem 0 0.75rem;
  }

  .cms-upload-btn {
    position: relative;
    overflow: hidden;
    cursor: pointer;
  }

  .cms-upload-btn input[type="file"] {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }

  .cms-editor-panes {
    display: grid;
    gap: 1rem;
    grid-template-columns: 1fr;
    margin-bottom: 1rem;
  }

  .cms-editor-panes.with-preview {
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  }

  .cms-preview {
    display: grid;
    gap: 0.5rem;
    align-content: start;
    max-height: 28rem;
    overflow-y: auto;
  }

  .cms-preview-head {
    display: grid;
    gap: 0.25rem;
    padding-bottom: 0.5rem;
    border-bottom: 1px solid var(--outline-variant, rgba(128, 128, 128, 0.3));
  }

  .cms-preview-body :global(pre) {
    overflow-x: auto;
    padding: 0.75rem;
    border-radius: 0.5rem;
    background: var(--surface-variant, rgba(128, 128, 128, 0.14));
  }

  .cms-preview-body :global(img) {
    max-width: 100%;
    height: auto;
    border-radius: 0.5rem;
  }

  .cms-empty-note,
  .cms-connection-note,
  .cms-section-note {
    margin-top: 0.5rem;
    margin-bottom: 0.75rem;
    opacity: 0.85;
  }

  .cms-checkbox-group {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem 1.25rem;
    margin: 0.75rem 0 1rem;
  }

  .cms-delete-dialog {
    max-width: 440px;
    width: calc(100% - 2rem);
  }
</style>
