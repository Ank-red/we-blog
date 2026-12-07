<script lang="ts">
  import {
    DEFAULT_PRIMARY_COLOR,
    DEFAULT_SECONDARY_COLOR,
    normalizeHexColor,
  } from "../core/themeEngine.ts";
  import type {
    WeBlogStorageMode,
    WeBlogThemeMode,
    WeBlogThemePreset,
  } from "../core/types.ts";
  import type { CmsDashboardState } from "../states/cmsState.svelte.ts";

  interface Props {
    cms: CmsDashboardState;
  }

  const { cms }: Props = $props();

  const cmsPrimaryHex = $derived(
    normalizeHexColor(cms.theme.primaryColor, DEFAULT_PRIMARY_COLOR),
  );
  const sitePrimaryHex = $derived(
    normalizeHexColor(cms.siteTheme.primaryColor, DEFAULT_PRIMARY_COLOR),
  );
  const siteSecondaryHex = $derived(
    normalizeHexColor(cms.siteTheme.secondaryColor, DEFAULT_SECONDARY_COLOR),
  );
  const effectiveMediaDir = $derived(
    cms.repoConfig.mediaDir ?? cms.repoConfig.assetsDir ?? "public/images",
  );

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

  function onSiteThemePathInput(event: Event): void {
    const value = (event.currentTarget as HTMLInputElement).value;
    cms.setSiteThemePath(value);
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

  function onMediaDirInput(event: Event): void {
    const value = (event.currentTarget as HTMLInputElement).value;
    cms.repoConfig.mediaDir = value;
    cms.repoConfig.assetsDir = value;
  }

  function onMediaPublicPathInput(event: Event): void {
    const value = (event.currentTarget as HTMLInputElement).value;
    cms.repoConfig.mediaPublicPath = value.trim() ? value : undefined;
  }
</script>

<article class="border round padding">
  <h6>GitHub 認証・リポジトリ設定</h6>
  <div class="grid">
    <div class="s12 m6 field label border">
      <input
        id="wb-owner"
        type="text"
        placeholder=" "
        bind:value={cms.repoConfig.owner}
      />
      <label for="wb-owner" class:active={cms.repoConfig.owner.length > 0}>
        Owner
      </label>
    </div>
    <div class="s12 m6 field label border">
      <input
        id="wb-repo"
        type="text"
        placeholder=" "
        bind:value={cms.repoConfig.repo}
      />
      <label for="wb-repo" class:active={cms.repoConfig.repo.length > 0}>
        Repository
      </label>
    </div>
    <div class="s12 m4 field label border">
      <input
        id="wb-branch"
        type="text"
        placeholder=" "
        bind:value={cms.repoConfig.branch}
      />
      <label
        for="wb-branch"
        class:active={Boolean(cms.repoConfig.branch?.length)}
      >
        Branch
      </label>
    </div>
    <div class="s12 m4 field label border">
      <input
        id="wb-content-dir"
        type="text"
        placeholder=" "
        bind:value={cms.repoConfig.contentDir}
      />
      <label
        for="wb-content-dir"
        class:active={Boolean(cms.repoConfig.contentDir?.length)}
      >
        Content Directory
      </label>
    </div>
    <div class="s12 m4 field label border">
      <input
        id="wb-media-dir"
        type="text"
        placeholder=" "
        value={effectiveMediaDir}
        oninput={onMediaDirInput}
      />
      <label for="wb-media-dir" class="active">
        Media Directory (mediaDir)
      </label>
    </div>
    <div class="s12 m4 field label border">
      <input
        id="wb-media-public-path"
        type="text"
        value={cms.repoConfig.mediaPublicPath ?? ""}
        oninput={onMediaPublicPathInput}
        placeholder="例: /images（省略時は mediaDir から自動導出）"
      />
      <label for="wb-media-public-path" class="active">
        Media Public Path (mediaPublicPath)
      </label>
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
      <label for="wb-storage-mode" class="active">PAT 保存先</label>
    </div>
    <div class="s12 m4 field label border">
      <input
        id="wb-token"
        type="password"
        bind:value={cms.token}
        placeholder="Fine-grained PAT"
      />
      <label for="wb-token" class="active">GitHub Fine-grained PAT</label>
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
    <button type="button" class="border" onclick={() => cms.saveRepoSettings()}>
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
      <select id="wb-theme-mode" value={cms.theme.mode} onchange={onModeChange}>
        <option value="auto">自動 (OS 連動: {cms.resolvedMode})</option>
        <option value="light">ライト</option>
        <option value="dark">ダーク</option>
      </select>
      <label for="wb-theme-mode" class="active">カラーモード</label>
    </div>
    <div class="s12 m4 field label border">
      <select
        id="wb-theme-preset"
        value={cms.theme.preset}
        onchange={onPresetChange}
      >
        <option value="beercss">BeerCSS 5 (既定)</option>
        <option value="custom">カスタム</option>
      </select>
      <label for="wb-theme-preset" class="active">UI プリセット</label>
    </div>
    <div class="s12 m4">
      <label class="border round cms-color-card" for="wb-theme-color">
        <span class="cms-color-meta">
          <small>アクセントカラー</small>
          <code>{cmsPrimaryHex}</code>
        </span>
        <span
          class="cms-color-swatch"
          style={`background-color: ${cmsPrimaryHex};`}
        ></span>
        <input
          id="wb-theme-color"
          class="cms-color-native"
          type="color"
          value={cmsPrimaryHex}
          oninput={onPrimaryColorChange}
        />
      </label>
    </div>
    <div class="s12 field textarea label border">
      <textarea
        id="wb-custom-css"
        rows="4"
        value={cms.theme.customCss ?? ""}
        oninput={onCustomCssChange}
        placeholder=".we-blog-cms &#123; max-width: 1120px; &#125;"></textarea>
      <label for="wb-custom-css" class="active">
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
      disabled={cms.isLoadingSiteTheme || !cms.isSaved || !cms.hasRepoConfig}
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
        placeholder=" "
        value={cms.siteThemePath}
        oninput={onSiteThemePathInput}
      />
      <label for="wb-site-theme-path" class="active">設定ファイルパス</label>
    </div>
    <div class="s12 m6 field label border">
      <input
        id="wb-site-theme-id"
        type="text"
        placeholder=" "
        list="wb-site-theme-choices"
        value={cms.siteTheme.activeThemeId}
        oninput={onSiteThemeIdChange}
      />
      <label for="wb-site-theme-id" class="active">
        公開テーマ ID (activeThemeId)
      </label>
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
      <label for="wb-site-theme-mode" class="active">既定カラーモード</label>
    </div>
    <div class="s12 m4">
      <label class="border round cms-color-card" for="wb-site-primary-color">
        <span class="cms-color-meta">
          <small>プライマリカラー</small>
          <code>{sitePrimaryHex}</code>
        </span>
        <span
          class="cms-color-swatch"
          style={`background-color: ${sitePrimaryHex};`}
        ></span>
        <input
          id="wb-site-primary-color"
          class="cms-color-native"
          type="color"
          value={sitePrimaryHex}
          oninput={onSitePrimaryColorChange}
        />
      </label>
    </div>
    <div class="s12 m4">
      <label class="border round cms-color-card" for="wb-site-secondary-color">
        <span class="cms-color-meta">
          <small>セカンダリカラー</small>
          <code>{siteSecondaryHex}</code>
        </span>
        <span
          class="cms-color-swatch"
          style={`background-color: ${siteSecondaryHex};`}
        ></span>
        <input
          id="wb-site-secondary-color"
          class="cms-color-native"
          type="color"
          value={siteSecondaryHex}
          oninput={onSiteSecondaryColorChange}
        />
      </label>
    </div>

    <div class="s12 m4 field label border">
      <input
        id="wb-site-posts-per-page"
        type="number"
        placeholder=" "
        min="1"
        max="100"
        value={cms.siteTheme.layout.postsPerPage ?? 10}
        oninput={onSitePostsPerPageChange}
      />
      <label for="wb-site-posts-per-page" class="active">
        1 ページあたりの記事件数
      </label>
    </div>
    <div class="s12 m8 field label border">
      <input
        id="wb-site-urara-theme"
        type="text"
        value={cms.siteTheme.urara?.themeName ?? ""}
        oninput={onSiteUraraThemeNameChange}
        placeholder="例: cupcake / dracula（Urara 互換テーマ使用時）"
      />
      <label for="wb-site-urara-theme" class="active">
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
            allowReaderToggle: (e.currentTarget as HTMLInputElement).checked,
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
            showRelatedArticles: (e.currentTarget as HTMLInputElement).checked,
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
            enableMicroformats: (e.currentTarget as HTMLInputElement).checked,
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
    <label for="wb-site-custom-css" class="active">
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
    <label for="wb-site-theme-commit-msg" class="active">
      コミットメッセージ（任意）
    </label>
  </div>

  <nav class="cms-settings-actions">
    <button
      type="button"
      disabled={cms.isSavingSiteTheme || !cms.isSaved || !cms.hasRepoConfig}
      onclick={() => cms.saveSiteThemeConfig()}
    >
      {cms.isSavingSiteTheme ? "保存中..." : "公開サイトテーマを GitHub へ保存"}
    </button>
  </nav>

  {#if cms.siteThemeStatusMessage}
    <p class="cms-connection-note" data-status-kind={cms.siteThemeStatusKind}>
      {cms.siteThemeStatusMessage}
    </p>
  {/if}
</article>

<style>
  .cms-title-wrap {
    min-width: 0;
  }

  .cms-repo-label {
    display: block;
    opacity: 0.78;
    font-size: 0.85rem;
  }

  .cms-editor-head {
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-bottom: 1rem;
  }

  .cms-settings-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.5rem;
  }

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

  .cms-color-card {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    min-height: 3rem;
    padding: 0.4rem 0.9rem;
    border: 1px solid var(--outline, rgba(128, 128, 128, 0.45));
    border-radius: 0.25rem;
    cursor: pointer;
    box-sizing: border-box;
  }

  .cms-color-meta {
    display: grid;
    gap: 0.1rem;
  }

  .cms-color-meta small {
    font-size: 0.75rem;
    opacity: 0.78;
  }

  .cms-color-swatch {
    width: 2rem;
    height: 2rem;
    border-radius: 0.35rem;
    border: 1px solid var(--outline, rgba(128, 128, 128, 0.5));
    flex-shrink: 0;
  }

  .cms-color-native {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    cursor: pointer;
  }
</style>
