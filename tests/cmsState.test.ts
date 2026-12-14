import { describe, expect, test } from "bun:test";
import { plugin } from "bun";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { compile, compileModule } from "svelte/compiler";
import {
  DEFAULT_DRAFT_STORAGE_KEY,
  WeBlogDraftStorage,
} from "../src/core/draftStorage.ts";
import {
  encodeUtf8ToBase64,
  type KeyValueStorage,
  MAX_IMAGE_UPLOAD_BYTES,
  WeBlogGithubClient,
} from "../src/core/githubClient.ts";
import { buildArticleMarkdown } from "../src/core/markdown.ts";
import { createDefaultSiteThemeConfig } from "../src/core/themeEngine.ts";
import type { WeBlogRepoConfig } from "../src/core/types.ts";

const transpiler = new Bun.Transpiler({ loader: "ts" });

plugin({
  name: "svelte-runes-test-loader",
  setup(build) {
    build.onLoad({ filter: /\.svelte\.ts$/ }, (args) => {
      const tsSource = readFileSync(args.path, "utf8");
      const jsSource = transpiler.transformSync(tsSource);
      const compiled = compileModule(jsSource, {
        filename: args.path,
        generate: "client",
      });
      return {
        contents: compiled.js.code,
        loader: "js",
      };
    });
  },
});

function createMemoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

const TEST_REPO: WeBlogRepoConfig = {
  owner: "Ank-red",
  repo: "sample-blog",
  branch: "prime",
  contentDir: "content/article",
  mediaDir: "src/assets/blog",
  mediaPublicPath: "/media",
};

describe("we-blog: CMS 状態・UI コンパイル・下書き/画像/未知 frontmatter", () => {
  test("CMS の全 Svelte コンポーネントが svelte/compiler でエラーゼロかつ astro:content 非依存でコンパイルできる", () => {
    const files = [
      "src/views/Dashboard.svelte",
      "src/views/DashboardArticleEditor.svelte",
      "src/views/DashboardSettingsPanel.svelte",
    ];

    for (const rel of files) {
      const abs = resolve(import.meta.dir, "..", rel);
      const source = readFileSync(abs, "utf8");
      const compiled = compile(source, {
        filename: abs,
        generate: "client",
      });
      expect(compiled.js.code).not.toContain("astro:content");
      expect(compiled.js.code.length).toBeGreaterThan(100);
    }
  });

  test("localStorage 下書きのデバウンス自動保存・復元・破棄ができ PAT は保存されない", async () => {
    const { CmsDashboardState } =
      await import("../src/states/cmsState.svelte.ts");
    const storage = createMemoryStorage();
    const session = createMemoryStorage();
    const client = new WeBlogGithubClient({ storage, sessionStorage: session });
    const draftStorage = new WeBlogDraftStorage({ storage });

    const cms = new CmsDashboardState({
      repoConfig: TEST_REPO,
      client,
      draftStorage,
      draftAutoSaveDelayMs: 15,
    });

    const secretPat = "github_pat_SUPER_SECRET_12345";
    cms.token = secretPat;
    cms.title = "下書き中のタイトル";
    cms.slug = "draft-in-progress";
    cms.body = "自動保存される本文";
    cms.scheduleDraftAutoSave();

    await new Promise((r) => setTimeout(r, 40));

    const savedJson = storage.getItem(DEFAULT_DRAFT_STORAGE_KEY) ?? "";
    expect(savedJson).toContain("下書き中のタイトル");
    expect(savedJson).toContain("自動保存される本文");
    expect(savedJson).not.toContain(secretPat);
    expect(savedJson).not.toContain('"token"');

    // リロード相当（新規インスタンスで hydrate）→ 即上書きせず復元バナー待ちになる
    const reloaded = new CmsDashboardState({
      repoConfig: TEST_REPO,
      client,
      draftStorage,
      draftAutoSaveDelayMs: 15,
    });
    reloaded.hydrate();
    expect(reloaded.hasPendingDraft).toBe(true);
    expect(reloaded.pendingDraft?.title).toBe("下書き中のタイトル");
    expect(reloaded.body).toBe("");

    await reloaded.restorePendingDraft();
    expect(reloaded.hasPendingDraft).toBe(false);
    expect(reloaded.activeTab).toBe("editor");
    expect(reloaded.title).toBe("下書き中のタイトル");
    expect(reloaded.body).toBe("自動保存される本文");

    reloaded.discardPendingDraft();
    expect(storage.getItem(DEFAULT_DRAFT_STORAGE_KEY)).toBeNull();
    cms.dispose();
    reloaded.dispose();
  });

  test("既存記事を開いて未知 frontmatter を保持したまま編集・更新送信できる", async () => {
    const { CmsDashboardState } =
      await import("../src/states/cmsState.svelte.ts");
    const storage = createMemoryStorage();
    const client = new WeBlogGithubClient({ storage });
    client.saveToken("ghp_cms_valid_token", "local");
    client.saveRepoConfig(TEST_REPO);

    const originalMd = buildArticleMarkdown({
      slug: "custom-post",
      title: "元のタイトル",
      date: "2026-12-07",
      tags: ["Astro"],
      draft: false,
      extraFrontmatter: {
        subtitle: "保持すべき副題",
        order: 7,
        seo: { noindex: true },
      },
      body: "元の本文です。",
    });

    let putBodyMarkdown = "";
    const originalFetch = globalThis.fetch;
    globalThis.fetch = Object.assign(
      async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        if (init?.method === "PUT" && url.includes("custom-post.md")) {
          const parsed = JSON.parse(String(init.body ?? "{}")) as {
            content: string;
          };
          putBodyMarkdown = Buffer.from(parsed.content, "base64").toString(
            "utf8",
          );
          return new Response(
            JSON.stringify({
              content: { path: "content/article/custom-post.md", sha: "sha-2" },
            }),
            { status: 200 },
          );
        }
        if (url.includes("custom-post.md")) {
          return new Response(
            JSON.stringify({
              path: "content/article/custom-post.md",
              sha: "sha-1",
              content: encodeUtf8ToBase64(originalMd),
            }),
            { status: 200 },
          );
        }
        if (url.includes("site-theme.json")) {
          return new Response(JSON.stringify({ message: "Not Found" }), {
            status: 404,
          });
        }
        return new Response(JSON.stringify([]), { status: 200 });
      },
      { preconnect: originalFetch.preconnect },
    );

    try {
      const cms = new CmsDashboardState({
        repoConfig: TEST_REPO,
        client,
        draftStorage: new WeBlogDraftStorage({ storage }),
      });
      cms.token = "ghp_cms_valid_token";
      cms.isSaved = true;

      await cms.openArticle({
        name: "custom-post.md",
        slug: "custom-post",
        path: "content/article/custom-post.md",
        sha: "sha-1",
        size: 100,
      });

      expect(cms.extraFrontmatter).toEqual({
        subtitle: "保持すべき副題",
        order: 7,
        seo: { noindex: true },
      });

      // 不正な JSON 編集中はエラーになり送信ブロックされる
      cms.updateExtraFrontmatterText("{ invalid json");
      expect(cms.extraFrontmatterError).not.toBe("");
      expect(cms.canSubmit).toBe(false);

      // 有効な JSON へ戻して保存すると未知フィールドが欠落せず送信される
      cms.updateExtraFrontmatterText(
        JSON.stringify({
          subtitle: "更新後の副題",
          order: 7,
          seo: { noindex: true },
        }),
      );
      expect(cms.extraFrontmatterError).toBe("");
      cms.title = "新しいタイトル";
      await cms.submitArticle();

      expect(putBodyMarkdown).toContain('title: "新しいタイトル"');
      expect(putBodyMarkdown).toContain('subtitle: "更新後の副題"');
      expect(putBodyMarkdown).toContain("order: 7");
      expect(putBodyMarkdown).toContain("noindex: true");
      cms.dispose();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("画像ファイル添付（D&D/ペースト相当）がローカルプレビュー・カーソル位置挿入・一括アップロードに対応する", async () => {
    const { CmsDashboardState } =
      await import("../src/states/cmsState.svelte.ts");
    const storage = createMemoryStorage();
    const client = new WeBlogGithubClient({ storage });
    const cms = new CmsDashboardState({
      repoConfig: TEST_REPO,
      client,
      draftStorage: new WeBlogDraftStorage({ storage }),
      draftAutoSaveDelayMs: 0,
    });

    cms.body = "導入文。\n\n結び文。";
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const imageFile = new File([pngBytes], "image.png", { type: "image/png" });

    // 未認証状態でカーソル位置 (4) へペースト添付 → ローカル下書き画像としてプレビュー挿入
    const nextCursor = await cms.attachOrUploadImageFile(imageFile, 4, 4, {
      fromPaste: true,
    });
    expect(typeof nextCursor).toBe("number");
    expect(cms.localDraftImages.length).toBe(1);
    const localPlaceholder = cms.localDraftImages[0]?.placeholderPath ?? "";
    expect(localPlaceholder).toContain("/__we-blog-draft-image__/");
    expect(cms.body).toContain(`![pasted-`);
    expect(cms.previewHtml).toContain("data:image/png;base64,");

    // 認証設定後に一括アップロードすると mediaDir / mediaPublicPath に従って本番パスへ置換される
    cms.token = "ghp_upload_token";
    cms.isSaved = true;

    let uploadedUrl = "";
    const originalFetch = globalThis.fetch;
    globalThis.fetch = Object.assign(
      async (input: string | URL | Request) => {
        uploadedUrl = String(input);
        return new Response(
          JSON.stringify({
            content: {
              path: "src/assets/blog/uploaded.png",
              sha: "img-sha-9",
            },
          }),
          { status: 201 },
        );
      },
      { preconnect: originalFetch.preconnect },
    );

    try {
      await cms.uploadLocalDraftImages();
      expect(uploadedUrl).toContain("/contents/src/assets/blog/pasted-");
      expect(cms.localDraftImages.length).toBe(0);
      expect(cms.body).not.toContain("/__we-blog-draft-image__/");
      expect(cms.body).toContain("(/media/pasted-");
      cms.dispose();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("認証済み状態で画像をカーソル位置へ添付すると即時 GitHub アップロードされ指定位置へ挿入される", async () => {
    const { CmsDashboardState } =
      await import("../src/states/cmsState.svelte.ts");
    const storage = createMemoryStorage();
    const client = new WeBlogGithubClient({ storage });
    const cms = new CmsDashboardState({
      repoConfig: TEST_REPO,
      client,
      draftStorage: new WeBlogDraftStorage({ storage }),
      draftAutoSaveDelayMs: 0,
    });
    cms.token = "ghp_direct_upload_token";
    cms.isSaved = true;
    cms.body = "前半テキスト\n後半テキスト";

    const originalFetch = globalThis.fetch;
    globalThis.fetch = Object.assign(
      async () => {
        return new Response(
          JSON.stringify({
            content: {
              path: "src/assets/blog/hero.png",
              sha: "hero-sha-1",
            },
          }),
          { status: 201 },
        );
      },
      { preconnect: originalFetch.preconnect },
    );

    try {
      const file = new File([new Uint8Array([1, 2, 3, 4])], "hero.png", {
        type: "image/png",
      });
      const nextCursor = await cms.attachOrUploadImageFile(file, 6, 6);
      expect(typeof nextCursor).toBe("number");
      expect(cms.localDraftImages.length).toBe(0);
      expect(cms.body).toBe(
        "前半テキスト\n\n![hero](/media/hero.png)\n\n後半テキスト",
      );
      cms.dispose();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("既存テーマ読込後に siteThemePath を別パスへ変更すると siteThemeSha と isSiteThemeDefault がリセットされ保存時に旧 SHA が渡らない", async () => {
    const { CmsDashboardState } =
      await import("../src/states/cmsState.svelte.ts");
    const storage = createMemoryStorage();
    const client = new WeBlogGithubClient({ storage });
    const cms = new CmsDashboardState({
      repoConfig: TEST_REPO,
      client,
      draftStorage: new WeBlogDraftStorage({ storage }),
    });
    cms.token = "ghp_site_theme_token";
    cms.isSaved = true;

    const existingTheme = {
      ...createDefaultSiteThemeConfig(),
      primaryColor: "#112233",
    };
    const putCalls: Array<{
      url: string;
      payload: Record<string, unknown>;
    }> = [];

    const originalFetch = globalThis.fetch;
    globalThis.fetch = Object.assign(
      async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        if (init?.method === "PUT") {
          const payload = JSON.parse(String(init.body ?? "{}")) as Record<
            string,
            unknown
          >;
          putCalls.push({ url, payload });
          return new Response(
            JSON.stringify({
              content: {
                path: "content/custom-site-theme.json",
                sha: "new-theme-sha-2",
              },
            }),
            { status: 201 },
          );
        }
        if (url.includes("content/site-theme.json")) {
          return new Response(
            JSON.stringify({
              path: "content/site-theme.json",
              sha: "existing-theme-sha-1",
              content: encodeUtf8ToBase64(JSON.stringify(existingTheme)),
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ message: "Not Found" }), {
          status: 404,
        });
      },
      { preconnect: originalFetch.preconnect },
    );

    try {
      await cms.fetchSiteThemeConfig();
      expect(cms.siteThemeSha).toBe("existing-theme-sha-1");
      expect(cms.isSiteThemeDefault).toBe(false);
      expect(cms.siteTheme.primaryColor).toBe("#112233");

      // 前後空白のみの変更（trim 比較で同一パス）では SHA を保持する
      cms.setSiteThemePath("  content/site-theme.json  ");
      expect(cms.siteThemeSha).toBe("existing-theme-sha-1");
      expect(cms.isSiteThemeDefault).toBe(false);

      // 別パスへ変更した瞬間に旧 SHA と既定値フラグがリセットされる
      cms.setSiteThemePath("content/custom-site-theme.json");
      expect(cms.siteThemePath).toBe("content/custom-site-theme.json");
      expect(cms.siteThemeSha).toBeUndefined();
      expect(cms.isSiteThemeDefault).toBe(true);

      // 元のパスへ戻してもリセット済みの SHA は勝手に復活しない
      cms.setSiteThemePath("content/site-theme.json");
      expect(cms.siteThemeSha).toBeUndefined();
      expect(cms.isSiteThemeDefault).toBe(true);

      // 保存先を新パスにして保存すると旧 SHA がリクエストへ渡らない
      cms.setSiteThemePath("content/custom-site-theme.json");
      await cms.saveSiteThemeConfig();

      expect(putCalls.length).toBe(1);
      expect(putCalls[0]?.url).toContain(
        "/contents/content/custom-site-theme.json",
      );
      expect("sha" in (putCalls[0]?.payload ?? {})).toBe(false);
      expect(putCalls[0]?.payload.sha).toBeUndefined();
      expect(cms.siteThemeSha).toBe("new-theme-sha-2");
      expect(cms.isSiteThemeDefault).toBe(false);
      cms.dispose();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("[WB-05][WB-06] Urara unlisted 記事の誤公開防止と .mdx 拡張子維持が機能する", async () => {
    const { CmsDashboardState } =
      await import("../src/states/cmsState.svelte.ts");
    const storage = createMemoryStorage();
    const client = new WeBlogGithubClient({ storage });

    const unlistedMdxRaw = [
      "---",
      'title: "Urara 非公開 MDX"',
      'date: "2026-12-08"',
      "flags:",
      '  - "unlisted"',
      "---",
      "",
      "非公開本文です。",
    ].join("\n");

    let putUrl = "";
    let putContent = "";
    const originalFetch = globalThis.fetch;
    globalThis.fetch = Object.assign(
      async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        if (init?.method === "PUT") {
          putUrl = url;
          const body = JSON.parse(String(init.body ?? "{}")) as {
            content: string;
          };
          putContent = Buffer.from(body.content, "base64").toString("utf8");
          return new Response(
            JSON.stringify({
              content: {
                path: "content/article/secret-note.mdx",
                sha: "mdx-sha-2",
              },
            }),
            { status: 200 },
          );
        }
        if (url.includes("secret-note.mdx")) {
          return new Response(
            JSON.stringify({
              path: "content/article/secret-note.mdx",
              sha: "mdx-sha-1",
              content: encodeUtf8ToBase64(unlistedMdxRaw),
            }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify([]), { status: 200 });
      },
      { preconnect: originalFetch.preconnect },
    );

    try {
      const cms = new CmsDashboardState({
        repoConfig: TEST_REPO,
        client,
        draftStorage: new WeBlogDraftStorage({ storage }),
      });
      cms.token = "ghp_unlisted_test_token";
      cms.isSaved = true;

      const opened = await cms.openArticle({
        name: "secret-note.mdx",
        slug: "secret-note",
        path: "content/article/secret-note.mdx",
        sha: "mdx-sha-1",
        size: 120,
      });
      expect(opened).toBe(true);
      // flags: ["unlisted"] は非公開（draft: true）として読み込まれる
      expect(cms.draft).toBe(true);
      expect(cms.editingPath).toBe("content/article/secret-note.mdx");

      cms.body = "誤字を修正した非公開本文です。";
      await cms.submitArticle();

      // .mdx 拡張子が維持され、draft: false で誤公開されないこと
      expect(putUrl).toContain("/contents/content/article/secret-note.mdx");
      expect(putContent).toContain("draft: true");
      expect(putContent).not.toContain("draft: false");
      expect(putContent).toContain("unlisted");
      cms.dispose();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("[WB-11] 未解決仮画像の送信阻止・未保存変更破棄ガード・10MB 超画像拒否が機能する", async () => {
    const { CmsDashboardState } =
      await import("../src/states/cmsState.svelte.ts");
    const storage = createMemoryStorage();
    const client = new WeBlogGithubClient({ storage });

    let confirmAllowed = false;
    let confirmCalls = 0;
    const cms = new CmsDashboardState({
      repoConfig: TEST_REPO,
      client,
      draftStorage: new WeBlogDraftStorage({ storage }),
      draftAutoSaveDelayMs: 0,
      confirmDiscard: () => {
        confirmCalls += 1;
        return confirmAllowed;
      },
    });
    cms.token = "ghp_guard_token";
    cms.isSaved = true;

    // 1. 10MB 超の画像は読み込み前に拒否
    const oversizedFile = new File(
      [new Uint8Array(MAX_IMAGE_UPLOAD_BYTES + 1)],
      "oversized.png",
      { type: "image/png" },
    );
    const rejectedCursor = await cms.attachOrUploadImageFile(oversizedFile);
    expect(rejectedCursor).toBeNull();
    expect(cms.statusKind).toBe("error");
    expect(cms.statusMessage).toContain("10 MB");

    // 2. 未解決の /__we-blog-draft-image__/ が残る記事は GitHub 送信を阻止
    cms.slug = "draft-img-post";
    cms.title = "仮画像入り記事";
    cms.body = "![仮](/__we-blog-draft-image__/local-1/a.png)";
    expect(cms.hasUnresolvedDraftImages).toBe(true);
    expect(cms.canSubmit).toBe(false);

    let fetchCalled = false;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = Object.assign(
      async () => {
        fetchCalled = true;
        return new Response("{}", { status: 200 });
      },
      { preconnect: originalFetch.preconnect },
    );
    try {
      await cms.submitArticle();
      expect(fetchCalled).toBe(false);
      expect(cms.statusKind).toBe("error");
      expect(cms.statusMessage).toContain("/__we-blog-draft-image__/");
    } finally {
      globalThis.fetch = originalFetch;
    }

    // 3. 未保存変更がある状態での破棄操作は確認ガードが働く
    expect(cms.hasUnsavedChanges).toBe(true);
    confirmAllowed = false;
    expect(await cms.startNewArticle()).toBe(false);
    expect(confirmCalls).toBe(1);
    expect(cms.title).toBe("仮画像入り記事");

    confirmAllowed = true;
    expect(await cms.startNewArticle()).toBe(true);
    expect(confirmCalls).toBe(2);
    expect(cms.title).toBe("");
    expect(cms.hasUnsavedChanges).toBe(false);

    cms.dispose();
  });

  test("破棄確認はブラウザ標準の confirm を使わず、画面内の確認ダイアログで尋ねる", async () => {
    const { CmsDashboardState } =
      await import("../src/states/cmsState.svelte.ts");
    const storage = createMemoryStorage();
    const globalWithConfirm = globalThis as { confirm?: unknown };
    const originalConfirm = globalWithConfirm.confirm;
    let nativeConfirmCalled = false;
    globalWithConfirm.confirm = () => {
      nativeConfirmCalled = true;
      return true;
    };
    try {
      const cms = new CmsDashboardState({
        repoConfig: TEST_REPO,
        client: new WeBlogGithubClient({ storage }),
        draftStorage: new WeBlogDraftStorage({ storage }),
        draftAutoSaveDelayMs: 0,
      });
      cms.title = "書きかけ";
      expect(cms.hasUnsavedChanges).toBe(true);

      // キャンセルすると編集内容を保ったまま中断する
      const cancelled = cms.startNewArticle();
      expect(cms.discardConfirm?.message).toContain("新規記事を作成");
      cms.resolveDiscardConfirm(false);
      expect(await cancelled).toBe(false);
      expect(cms.discardConfirm).toBeNull();
      expect(cms.title).toBe("書きかけ");

      // 破棄を選ぶと続行する
      const accepted = cms.startNewArticle();
      expect(cms.discardConfirm).not.toBeNull();
      cms.resolveDiscardConfirm(true);
      expect(await accepted).toBe(true);
      expect(cms.title).toBe("");

      // 閉じる（破棄）時に開いたままの確認はキャンセル扱いで解決する
      cms.title = "もう一度";
      const pending = cms.startNewArticle();
      cms.dispose();
      expect(await pending).toBe(false);

      expect(nativeConfirmCalled).toBe(false);
    } finally {
      globalWithConfirm.confirm = originalConfirm;
    }
  });
});
