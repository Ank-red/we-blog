<script lang="ts">
  import { tick } from "svelte";
  import type { CmsDashboardState } from "../states/cmsState.svelte.ts";

  interface Props {
    cms: CmsDashboardState;
  }

  const { cms }: Props = $props();

  let bodyTextarea = $state<HTMLTextAreaElement | null>(null);

  function getSelectionRange(): { start: number; end: number } {
    if (!bodyTextarea) {
      return { start: cms.body.length, end: cms.body.length };
    }
    return {
      start: bodyTextarea.selectionStart ?? cms.body.length,
      end: bodyTextarea.selectionEnd ?? cms.body.length,
    };
  }

  async function applyCursorPosition(cursor: number): Promise<void> {
    await tick();
    if (!bodyTextarea) return;
    bodyTextarea.focus();
    bodyTextarea.setSelectionRange(cursor, cursor);
  }

  async function insertToolbarSnippet(
    snippet: string,
    ensureNewlines = false,
  ): Promise<void> {
    const { start, end } = getSelectionRange();
    const nextCursor = cms.insertSnippetAtCursor(snippet, start, end, {
      ensureNewlines,
    });
    await applyCursorPosition(nextCursor);
  }

  async function handleImageFiles(
    files: readonly File[],
    fromPaste = false,
  ): Promise<void> {
    const imageFiles = files.filter(
      (file) =>
        file.type.startsWith("image/") ||
        /\.(png|jpe?g|gif|webp|avif|svg)$/i.test(file.name),
    );
    if (imageFiles.length === 0) return;

    let { start, end } = getSelectionRange();
    for (const file of imageFiles) {
      const nextCursor = await cms.attachOrUploadImageFile(file, start, end, {
        fromPaste,
      });
      if (typeof nextCursor === "number") {
        start = nextCursor;
        end = nextCursor;
      }
    }
    await applyCursorPosition(start);
  }

  function onImageFileChange(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const files = input.files ? Array.from(input.files) : [];
    if (files.length > 0) {
      void handleImageFiles(files, false);
    }
    input.value = "";
  }

  function onEditorDragOver(event: DragEvent): void {
    if (!event.dataTransfer) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    cms.isDraggingOverEditor = true;
  }

  function onEditorDragLeave(event: DragEvent): void {
    const current = event.currentTarget as HTMLElement | null;
    const related = event.relatedTarget as Node | null;
    if (current && related && current.contains(related)) {
      return;
    }
    cms.isDraggingOverEditor = false;
  }

  function onEditorDrop(event: DragEvent): void {
    event.preventDefault();
    cms.isDraggingOverEditor = false;
    const files = event.dataTransfer?.files
      ? Array.from(event.dataTransfer.files)
      : [];
    if (files.length > 0) {
      void handleImageFiles(files, false);
    }
  }

  function onEditorPaste(event: ClipboardEvent): void {
    const clipboard = event.clipboardData;
    if (!clipboard) return;

    const files: File[] = [];
    if (clipboard.items) {
      for (const item of Array.from(clipboard.items)) {
        if (item.kind === "file" && item.type.startsWith("image/")) {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
    }
    if (files.length === 0 && clipboard.files) {
      for (const f of Array.from(clipboard.files)) {
        if (f.type.startsWith("image/")) {
          files.push(f);
        }
      }
    }

    if (files.length > 0) {
      event.preventDefault();
      void handleImageFiles(files, true);
    }
  }

  function onDraftFieldInput(): void {
    cms.scheduleDraftAutoSave();
  }

  function handleEditorKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      cms.saveDraftNow();
    }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<article
  class="border round padding cms-editor-card"
  onkeydown={handleEditorKeydown}
>
  <div class="row cms-editor-head">
    <div class="max cms-title-wrap">
      <h6 class="no-margin">
        {cms.isEditingExisting ? "既存記事の編集" : "新規記事の作成"}
      </h6>
      <small class="cms-repo-label">
        {#if cms.editingSha}
          SHA: {cms.editingSha.slice(0, 8)} ·
        {/if}
        読了目安 約 {cms.readingTimeMinutes} 分
        {#if cms.draftSavedAt}
          · ローカル自動保存: {cms.draftSavedAt.slice(11, 19)} (Ctrl+S で即時保存)
        {:else}
          · 入力内容はブラウザへ自動一時保存されます (Ctrl+S)
        {/if}
      </small>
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
        placeholder=" "
        bind:value={cms.slug}
        readonly={cms.isEditingExisting}
        oninput={onDraftFieldInput}
      />
      <label for="wb-slug" class={[cms.slug.length > 0 && "active"]}>
        {cms.isEditingExisting
          ? "ファイル名 (slug・編集中は固定)"
          : "ファイル名 (slug)"}
      </label>
    </div>
    <div class="s12 m3 field label border">
      <input
        id="wb-date"
        type="date"
        placeholder=" "
        bind:value={cms.date}
        oninput={onDraftFieldInput}
      />
      <label for="wb-date" class="active">公開日</label>
    </div>
    <div class="s12 m3 field label border">
      <input
        id="wb-updated-at"
        type="date"
        placeholder=" "
        bind:value={cms.updatedAt}
        oninput={onDraftFieldInput}
      />
      <label for="wb-updated-at" class="active">更新日（任意）</label>
    </div>

    <div class="s12 field label border">
      <input
        id="wb-title"
        type="text"
        placeholder=" "
        bind:value={cms.title}
        oninput={onDraftFieldInput}
      />
      <label for="wb-title" class={[cms.title.length > 0 && "active"]}
        >タイトル</label
      >
    </div>

    <div class="s12 field label border">
      <input
        id="wb-description"
        type="text"
        placeholder=" "
        bind:value={cms.description}
        oninput={onDraftFieldInput}
      />
      <label
        for="wb-description"
        class={[cms.description.length > 0 && "active"]}
      >
        概要（省略時は本文から自動抜粋）
      </label>
    </div>

    <div class="s12 m4 field label border">
      <input
        id="wb-category"
        type="text"
        placeholder=" "
        bind:value={cms.category}
        oninput={onDraftFieldInput}
      />
      <label for="wb-category" class={[cms.category.length > 0 && "active"]}>
        カテゴリ
      </label>
    </div>
    <div class="s12 m8 field label border">
      <input
        id="wb-tags"
        type="text"
        bind:value={cms.tagsInput}
        placeholder="Astro, Svelte, 開発メモ"
        oninput={onDraftFieldInput}
      />
      <label for="wb-tags" class="active">タグ（カンマ区切り）</label>
    </div>

    <div class="s12 m6 field label border">
      <input
        id="wb-cover"
        type="text"
        placeholder=" "
        bind:value={cms.cover}
        oninput={onDraftFieldInput}
      />
      <label for="wb-cover" class={[cms.cover.length > 0 && "active"]}>
        カバー画像パス（任意）
      </label>
    </div>
    <div class="s12 m6 field label border">
      <input
        id="wb-author"
        type="text"
        placeholder=" "
        bind:value={cms.author}
        oninput={onDraftFieldInput}
      />
      <label for="wb-author" class={[cms.author.length > 0 && "active"]}>
        著者名（任意）
      </label>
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
      <input
        type="checkbox"
        bind:checked={cms.draft}
        onchange={onDraftFieldInput}
      />
      <span>非公開記事（draft: true）にする</span>
    </label>
    <div class="max"></div>
    <label class="button small border cms-upload-btn">
      <span>
        {cms.isUploadingImage
          ? "送信中..."
          : cms.isSaved && cms.hasRepoConfig
            ? "画像をアップロード"
            : "画像をローカル添付"}
      </span>
      <input
        type="file"
        accept="image/*"
        multiple
        disabled={cms.isUploadingImage}
        onchange={onImageFileChange}
      />
    </label>
  </div>

  <details
    class="border round padding cms-extra-frontmatter"
    open={cms.extraFrontmatterCount > 0 || Boolean(cms.extraFrontmatterError)}
  >
    <summary class="cms-extra-summary">
      拡張 frontmatter（未知フィールド保持: {cms.extraFrontmatterCount} 件）
    </summary>
    <p class="cms-section-note">
      標準スキーマ以外のカスタム frontmatter（例: <code>flags</code>,
      <code>toc</code>,
      <code>subtitle</code>）を非破壊のまま保持・編集できます。
    </p>
    <div class="field textarea label border">
      <textarea
        id="wb-extra-frontmatter"
        rows="4"
        placeholder=" "
        value={cms.extraFrontmatterText}
        oninput={(e) => cms.updateExtraFrontmatterText(e.currentTarget.value)}
      ></textarea>
      <label for="wb-extra-frontmatter" class="active">
        拡張 frontmatter (JSON オブジェクト)
      </label>
    </div>
    {#if cms.extraFrontmatterError}
      <p class="error-text cms-field-error" role="alert">
        {cms.extraFrontmatterError}
      </p>
    {/if}
  </details>

  <div class="cms-markdown-toolbar" role="toolbar" aria-label="Markdown 書式">
    <button
      type="button"
      class="small border"
      onclick={() => insertToolbarSnippet("## 見出し", true)}
    >
      H2
    </button>
    <button
      type="button"
      class="small border"
      onclick={() => insertToolbarSnippet("**強調**")}
    >
      太字
    </button>
    <button
      type="button"
      class="small border"
      onclick={() => insertToolbarSnippet("`code`")}
    >
      コード
    </button>
    <button
      type="button"
      class="small border"
      onclick={() => insertToolbarSnippet("[リンク](https://example.com)")}
    >
      リンク
    </button>
    <button
      type="button"
      class="small border"
      onclick={() => insertToolbarSnippet("> 引用文", true)}
    >
      引用
    </button>
    <button
      type="button"
      class="small border"
      onclick={() => insertToolbarSnippet("- リスト項目", true)}
    >
      リスト
    </button>
    <span class="cms-toolbar-hint">
      画像は本文へドラッグ＆ドロップまたは Ctrl+V でカーソル位置へ添付できます
    </span>
  </div>

  <div class={["cms-editor-panes", cms.showPreview && "with-preview"]}>
    <div
      class={[
        "cms-pane cms-dropzone",
        cms.isDraggingOverEditor && "is-dragging",
      ]}
      role="region"
      aria-label="本文エディタと画像ドロップ領域"
      ondragenter={onEditorDragOver}
      ondragover={onEditorDragOver}
      ondragleave={onEditorDragLeave}
      ondrop={onEditorDrop}
    >
      <div class="field textarea label border">
        <textarea
          id="wb-body"
          rows="14"
          placeholder=" "
          bind:this={bodyTextarea}
          bind:value={cms.body}
          oninput={onDraftFieldInput}
          onpaste={onEditorPaste}></textarea>
        <label for="wb-body" class={[cms.body.length > 0 && "active"]}>
          本文 (Markdown・画像 D&D / ペースト対応)
        </label>
      </div>
      {#if cms.isDraggingOverEditor}
        <div class="cms-drop-overlay" aria-hidden="true">
          画像をドロップしてカーソル位置へ挿入
        </div>
      {/if}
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

  {#if cms.localDraftImages.length > 0}
    <section
      class="border round padding cms-local-images"
      aria-label="ローカル下書き添付画像"
    >
      <div class="row cms-editor-head">
        <div class="max">
          <strong
            >ローカル下書き添付画像 ({cms.localDraftImages.length} 件)</strong
          >
          <small class="cms-repo-label">
            GitHub
            認証後にまとめてアップロードすると本文内の仮パスが自動で本番パスへ置換されます。
          </small>
        </div>
        <button
          type="button"
          class="small"
          disabled={cms.isUploadingImage || !cms.isSaved || !cms.hasRepoConfig}
          onclick={() => cms.uploadLocalDraftImages()}
        >
          {cms.isUploadingImage
            ? "アップロード中..."
            : "GitHub へ一括アップロード"}
        </button>
      </div>
      <div class="cms-local-image-grid">
        {#each cms.localDraftImages as img (img.id)}
          <div class="border round padding cms-local-image-card">
            {#if img.previewUrl}
              <img
                src={img.previewUrl}
                alt={img.alt}
                class="cms-local-image-thumb"
              />
            {:else}
              <div class="cms-local-image-placeholder">
                プレビュー非対応形式
              </div>
            {/if}
            <small class="cms-ellipsis">{img.fileName}</small>
            <small class="cms-repo-label">{img.size} B</small>
            <button
              type="button"
              class="small border"
              onclick={() => cms.removeLocalDraftImage(img.id)}
            >
              一覧から外す
            </button>
          </div>
        {/each}
      </div>
    </section>
  {/if}

  <div class="field label border">
    <input
      id="wb-commit-msg"
      type="text"
      bind:value={cms.commitMessage}
      placeholder="省略時は自動でコミットメッセージを生成します"
      oninput={onDraftFieldInput}
    />
    <label for="wb-commit-msg" class="active">コミットメッセージ（任意）</label>
  </div>

  {#if cms.hasUnresolvedDraftImages}
    <p class="error-text cms-field-error" role="alert">
      本文またはカバー画像に未アップロードの仮画像パス（/__we-blog-draft-image__/）が残っています。先に「GitHub
      へ一括アップロード」を実行するか仮パスを削除してください。
    </p>
  {/if}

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

<style>
  .cms-title-wrap,
  .cms-pane {
    min-width: 0;
  }

  .cms-repo-label {
    display: block;
    font-size: 0.85rem;
    opacity: 0.78;
  }

  .cms-ellipsis {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .cms-editor-head,
  .cms-editor-options {
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-bottom: 1rem;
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

  .cms-extra-frontmatter {
    margin-bottom: 1rem;
    border-color: var(--outline-variant, rgba(128, 128, 128, 0.35));
  }

  .cms-extra-summary {
    font-weight: 600;
    cursor: pointer;
  }

  .cms-section-note {
    margin: 0.5rem 0 0.75rem;
    font-size: 0.9rem;
    opacity: 0.85;
  }

  .cms-field-error {
    margin: 0.35rem 0 0;
    font-size: 0.88rem;
  }

  .cms-markdown-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
    margin-bottom: 0.75rem;
  }

  .cms-toolbar-hint {
    margin-left: auto;
    font-size: 0.82rem;
    opacity: 0.75;
  }

  .cms-editor-panes {
    display: grid;
    grid-template-columns: 1fr;
    gap: 1rem;
    margin-bottom: 1rem;
  }

  .cms-editor-panes.with-preview {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
  }

  .cms-dropzone {
    position: relative;
    border-radius: 0.5rem;
    transition: box-shadow 0.15s ease;
  }

  .cms-dropzone.is-dragging {
    outline: 2px dashed var(--primary, #6750a4);
    outline-offset: 2px;
  }

  .cms-drop-overlay {
    position: absolute;
    inset: 0;
    z-index: 5;
    display: grid;
    place-items: center;
    font-weight: 600;
    color: var(--on-primary-container, inherit);
    background: var(--primary-container, rgba(103, 80, 164, 0.16));
    border-radius: 0.5rem;
    pointer-events: none;
  }

  .cms-preview {
    display: grid;
    align-content: start;
    gap: 0.5rem;
    max-height: 28rem;
    overflow-y: auto;
    color: var(--on-surface, inherit);
    background: var(--surface-container-low, inherit);
    border-color: var(--outline-variant, rgba(128, 128, 128, 0.35));
  }

  .cms-preview-head {
    display: grid;
    gap: 0.25rem;
    padding-bottom: 0.5rem;
    border-bottom: 1px solid var(--outline-variant, rgba(128, 128, 128, 0.3));
  }

  .cms-preview-body :global(a) {
    color: var(--primary, inherit);
  }

  .cms-preview-body :global(blockquote) {
    margin: 0.5rem 0;
    padding-left: 0.75rem;
    border-left: 3px solid var(--primary, #6750a4);
    opacity: 0.9;
  }

  .cms-preview-body :global(pre) {
    padding: 0.75rem;
    overflow-x: auto;
    background: var(--surface-container-highest, rgba(128, 128, 128, 0.14));
    border-radius: 0.5rem;
  }

  .cms-preview-body :global(img) {
    max-width: 100%;
    height: auto;
    border-radius: 0.5rem;
  }

  .cms-local-images {
    margin-bottom: 1rem;
    border-color: var(--outline-variant, rgba(128, 128, 128, 0.35));
  }

  .cms-local-image-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 160px), 1fr));
    gap: 0.75rem;
  }

  .cms-local-image-card {
    display: grid;
    gap: 0.35rem;
    min-width: 0;
  }

  .cms-local-image-thumb {
    width: 100%;
    height: 96px;
    object-fit: cover;
    border-radius: 0.35rem;
  }

  .cms-local-image-placeholder {
    display: grid;
    place-items: center;
    height: 96px;
    font-size: 0.8rem;
    background: var(--surface-variant, rgba(128, 128, 128, 0.15));
    border-radius: 0.35rem;
  }

  .cms-empty-note {
    margin: 0.5rem 0;
    opacity: 0.85;
  }

  .cms-editor-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.75rem;
  }
</style>
