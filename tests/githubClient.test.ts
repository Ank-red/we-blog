import { describe, expect, test } from "bun:test";
import {
  buildArticleFilePath,
  buildArticleMarkdown,
  buildAssetFilePath,
  buildMediaPublicPath,
  decodeBase64ToUtf8,
  encodeGitHubPath,
  encodeUtf8ToBase64,
  type FetchLike,
  isValidGitBranchName,
  isValidGitHubOwner,
  isValidGitHubRepo,
  type KeyValueStorage,
  MAX_IMAGE_UPLOAD_BYTES,
  normalizeMediaPublicPath,
  sanitizeSecretFromText,
  sanitizeSiteThemePath,
  WeBlogGithubClient,
} from "../src/core/githubClient.ts";
import type { WeBlogRepoConfig } from "../src/core/types.ts";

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
  assetsDir: "public/images",
};

describe("we-blog: githubClient utilities & storage", () => {
  test("日本語・絵文字・改行付き Base64 を双方向エンコード・デコードできる", () => {
    const raw = "これは We-Blog のテスト記事です 🚀\n2行目のテキスト";
    const encoded = encodeUtf8ToBase64(raw);
    const wrappedWithNewlines = `${encoded.slice(0, 12)}\n${encoded.slice(12)}\n`;
    expect(decodeBase64ToUtf8(wrappedWithNewlines)).toBe(raw);
  });

  test("記事・アセット保存パスを正規化しパストラバーサルを拒否する", () => {
    expect(buildArticleFilePath("content/article/", "hello")).toBe(
      "content/article/hello.md",
    );
    expect(buildArticleFilePath("/content/article", "post.md")).toBe(
      "content/article/post.md",
    );
    expect(() => buildArticleFilePath("content/article", "../evil")).toThrow();

    expect(buildAssetFilePath("public/images/", "hero.png")).toBe(
      "public/images/hero.png",
    );
    expect(() =>
      buildAssetFilePath("public/images", "../secret.png"),
    ).toThrow();
  });

  test("encodeGitHubPath がセグメントごとに URL エンコードする", () => {
    expect(encodeGitHubPath("content/article/日本語 記事#1.md")).toBe(
      "content/article/%E6%97%A5%E6%9C%AC%E8%AA%9E%20%E8%A8%98%E4%BA%8B%231.md",
    );
  });

  test("frontmatter 付き Markdown を正しく構築する", () => {
    const md = buildArticleMarkdown({
      slug: "first",
      title: 'テスト "記事"',
      date: "2026-12-06",
      body: "本文テキスト",
    });
    expect(md).toContain('title: "テスト \\"記事\\""');
    expect(md).toContain('date: "2026-12-06"');
    expect(md).toContain("本文テキスト");
  });

  test("PAT・リポジトリ設定・テーマ設定・sessionStorage 切替を永続化できる", () => {
    const local = createMemoryStorage();
    const session = createMemoryStorage();
    const client = new WeBlogGithubClient({
      storage: local,
      sessionStorage: session,
    });

    expect(client.loadToken()).toBe("");
    client.saveToken("github_pat_local", "local");
    expect(client.loadStorageMode()).toBe("local");
    expect(client.loadToken()).toBe("github_pat_local");
    expect(session.getItem(client.storageKey)).toBeNull();

    // sessionStorage へ切り替えると localStorage 側の旧 PAT は削除される
    client.saveToken("github_pat_session", "session");
    expect(client.loadStorageMode()).toBe("session");
    expect(client.loadToken()).toBe("github_pat_session");
    expect(local.getItem(client.storageKey)).toBeNull();

    client.clearToken();
    expect(client.loadToken()).toBe("");

    client.saveRepoConfig(TEST_REPO);
    const loadedRepo = client.loadRepoConfig({
      owner: "",
      repo: "",
      branch: "main",
      contentDir: "posts",
    });
    expect(loadedRepo).toEqual(TEST_REPO);

    client.saveTheme({
      mode: "dark",
      preset: "beercss",
      primaryColor: "#112233",
      customCss: ".box { color: red; }",
    });
    const loadedTheme = client.loadTheme({ mode: "auto", preset: "beercss" });
    expect(loadedTheme.mode).toBe("dark");
    expect(loadedTheme.primaryColor).toBe("#112233");
    expect(loadedTheme.customCss).toBe(".box { color: red; }");
  });
});

describe("we-blog: githubClient API operations", () => {
  test("verifyConnection で認証・リポジトリ権限を確認でき PAT を露出しない", async () => {
    const client = new WeBlogGithubClient({ storage: createMemoryStorage() });
    let capturedUrl = "";
    const mockOk: FetchLike = async (input) => {
      capturedUrl = String(input);
      return new Response(
        JSON.stringify({
          default_branch: "prime",
          permissions: { push: true, pull: true, admin: false },
        }),
        { status: 200 },
      );
    };

    const ok = await client.verifyConnection(
      TEST_REPO,
      "ghp_secret_123",
      mockOk,
    );
    expect(ok.ok).toBe(true);
    expect(ok.defaultBranch).toBe("prime");
    expect(ok.permissions?.push).toBe(true);
    expect(capturedUrl).toBe(
      "https://api.github.com/repos/Ank-red/sample-blog",
    );

    const mock401: FetchLike = async () =>
      new Response(JSON.stringify({ message: "Bad credentials" }), {
        status: 401,
      });
    const fail = await client.verifyConnection(
      TEST_REPO,
      "ghp_secret_123",
      mock401,
    );
    expect(fail.ok).toBe(false);
    expect(fail.status).toBe(401);
    expect(fail.message).not.toContain("ghp_secret_123");
  });

  test("listArticles が Markdown ファイルのみを抽出して返す", async () => {
    const client = new WeBlogGithubClient({ storage: createMemoryStorage() });
    let capturedUrl = "";
    const mockFetch: FetchLike = async (input) => {
      capturedUrl = String(input);
      return new Response(
        JSON.stringify([
          {
            type: "file",
            name: "second.md",
            path: "content/article/second.md",
            sha: "sha-2",
            size: 200,
          },
          {
            type: "dir",
            name: "assets",
            path: "content/article/assets",
            sha: "sha-dir",
            size: 0,
          },
          {
            type: "file",
            name: "image.png",
            path: "content/article/image.png",
            sha: "sha-img",
            size: 1024,
          },
          {
            type: "file",
            name: "first.mdx",
            path: "content/article/first.mdx",
            sha: "sha-1",
            size: 120,
          },
        ]),
        { status: 200 },
      );
    };

    const result = await client.listArticles(TEST_REPO, "token", mockFetch);
    expect(result.ok).toBe(true);
    expect(capturedUrl).toBe(
      "https://api.github.com/repos/Ank-red/sample-blog/contents/content/article?ref=prime",
    );
    expect(result.items.map((i) => i.slug)).toEqual(["first", "second"]);
    expect(result.items[0]?.sha).toBe("sha-1");
  });

  test("getArticle が日本語スラグをエンコードして取得し frontmatter と sha を復元する", async () => {
    const client = new WeBlogGithubClient({ storage: createMemoryStorage() });
    const sampleMd = buildArticleMarkdown({
      slug: "日本語記事",
      title: "日本語テスト",
      date: "2026-12-07",
      tags: ["We-Blog"],
      draft: true,
      body: "取得された本文です。",
    });

    let capturedUrl = "";
    const mockFetch: FetchLike = async (input) => {
      capturedUrl = String(input);
      return new Response(
        JSON.stringify({
          path: "content/article/日本語記事.md",
          sha: "blob-sha-999",
          content: encodeUtf8ToBase64(sampleMd),
          encoding: "base64",
        }),
        { status: 200 },
      );
    };

    const result = await client.getArticle(
      TEST_REPO,
      "token",
      "日本語記事",
      mockFetch,
    );
    expect(result.ok).toBe(true);
    expect(capturedUrl).toContain(
      "/contents/content/article/%E6%97%A5%E6%9C%AC%E8%AA%9E%E8%A8%98%E4%BA%8B.md?ref=prime",
    );
    expect(result.article?.sha).toBe("blob-sha-999");
    expect(result.article?.data.title).toBe("日本語テスト");
    expect(result.article?.data.tags).toEqual(["We-Blog"]);
    expect(result.article?.data.draft).toBe(true);
    expect(result.article?.body).toContain("取得された本文です。");
  });

  test("publishArticle が既存更新時に sha を送信し 409 Conflict で明確な競合エラーを返す", async () => {
    const client = new WeBlogGithubClient({ storage: createMemoryStorage() });
    let capturedBody: Record<string, unknown> = {};
    let capturedUrl = "";

    const mockUpdateOk: FetchLike = async (input, init) => {
      capturedUrl = String(input);
      capturedBody = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >;
      return new Response(
        JSON.stringify({
          content: {
            path: "content/article/日本語スラグ.md",
            sha: "new-sha-222",
          },
        }),
        { status: 200 },
      );
    };

    const updated = await client.publishArticle(
      TEST_REPO,
      "token",
      {
        slug: "日本語スラグ",
        title: "更新テスト",
        date: "2026-12-07",
        body: "更新後の本文",
        sha: "old-sha-111",
      },
      mockUpdateOk,
    );

    expect(updated.ok).toBe(true);
    expect(updated.sha).toBe("new-sha-222");
    expect(capturedBody.sha).toBe("old-sha-111");
    expect(capturedBody.branch).toBe("prime");
    expect(capturedUrl).toContain(
      "/contents/content/article/%E6%97%A5%E6%9C%AC%E8%AA%9E%E3%82%B9%E3%83%A9%E3%82%B0.md",
    );

    const mockConflict: FetchLike = async () =>
      new Response(JSON.stringify({ message: "does not match" }), {
        status: 409,
      });

    const conflict = await client.publishArticle(
      TEST_REPO,
      "token",
      {
        slug: "conflict-post",
        title: "競合テスト",
        date: "2026-12-07",
        body: "本文",
        sha: "stale-sha",
      },
      mockConflict,
    );
    expect(conflict.ok).toBe(false);
    expect(conflict.status).toBe(409);
    expect(conflict.message).toContain("409 Conflict");
  });

  test("deleteArticle が DELETE メソッドで sha と branch を送信して記事を削除する", async () => {
    const client = new WeBlogGithubClient({ storage: createMemoryStorage() });
    let capturedMethod = "";
    let capturedBody: Record<string, unknown> = {};

    const mockDelete: FetchLike = async (_input, init) => {
      capturedMethod = init?.method ?? "";
      capturedBody = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >;
      return new Response(JSON.stringify({ commit: { sha: "c1" } }), {
        status: 200,
      });
    };

    const deleted = await client.deleteArticle(
      TEST_REPO,
      "token",
      "content/article/old-post.md",
      "sha-delete-1",
      undefined,
      mockDelete,
    );
    expect(deleted.ok).toBe(true);
    expect(capturedMethod).toBe("DELETE");
    expect(capturedBody.sha).toBe("sha-delete-1");
    expect(capturedBody.branch).toBe("prime");
  });

  test("uploadImage がバイナリを Base64 送信し Markdown 用パスを返す", async () => {
    const client = new WeBlogGithubClient({ storage: createMemoryStorage() });
    let capturedBody: Record<string, unknown> = {};
    let capturedUrl = "";

    const mockUpload: FetchLike = async (input, init) => {
      capturedUrl = String(input);
      capturedBody = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >;
      return new Response(
        JSON.stringify({
          content: {
            path: "public/images/スクリーンショット 1.png",
            sha: "img-sha-1",
            download_url: "https://raw.githubusercontent.com/example/pic.png",
          },
        }),
        { status: 201 },
      );
    };

    const pngBytes = new Uint8Array([137, 80, 78, 71]);
    const uploaded = await client.uploadImage(
      TEST_REPO,
      "token",
      "スクリーンショット 1.png",
      pngBytes,
      "public/images",
      undefined,
      mockUpload,
    );

    expect(uploaded.ok).toBe(true);
    expect(uploaded.markdownPath).toBe("/images/スクリーンショット 1.png");
    expect(uploaded.sha).toBe("img-sha-1");
    expect(capturedBody.content).toBe("iVBORw==");
    expect(capturedUrl).toContain(
      "/contents/public/images/%E3%82%B9%E3%82%AF%E3%83%AA%E3%83%BC%E3%83%B3%E3%82%B7%E3%83%A7%E3%83%83%E3%83%88%201.png",
    );
  });

  test("getSiteThemeConfig が site-theme.json を取得・正規化し 404 時は既定値へフォールバックする", async () => {
    const client = new WeBlogGithubClient({ storage: createMemoryStorage() });
    const themeJson = JSON.stringify({
      activeThemeId: "custom-dark",
      mode: "dark",
      allowReaderToggle: false,
      primaryColor: "#123456",
      secondaryColor: "#654321",
      layout: {
        showReadingTime: false,
        postsPerPage: 15,
      },
      // 旧形式の設定も読み込めること
      urara: {
        themeName: "cupcake",
        enableMicroformats: false,
      },
    });

    let capturedUrl = "";
    const mockOk: FetchLike = async (input) => {
      capturedUrl = String(input);
      return new Response(
        JSON.stringify({
          path: "content/site-theme.json",
          sha: "theme-sha-1",
          content: encodeUtf8ToBase64(themeJson),
          encoding: "base64",
        }),
        { status: 200 },
      );
    };

    const loaded = await client.getSiteThemeConfig(
      TEST_REPO,
      "token",
      undefined,
      mockOk,
    );
    expect(loaded.ok).toBe(true);
    expect(loaded.isDefault).toBe(false);
    expect(loaded.sha).toBe("theme-sha-1");
    expect(capturedUrl).toBe(
      "https://api.github.com/repos/Ank-red/sample-blog/contents/content/site-theme.json?ref=prime",
    );
    expect(loaded.config?.activeThemeId).toBe("custom-dark");
    expect(loaded.config?.mode).toBe("dark");
    expect(loaded.config?.allowReaderToggle).toBe(false);
    expect(loaded.config?.layout.showReadingTime).toBe(false);
    expect(loaded.config?.layout.postsPerPage).toBe(15);
    expect(loaded.config?.enableMicroformats).toBe(false);
    expect(loaded.config).not.toHaveProperty("urara");

    const mock404: FetchLike = async () =>
      new Response(JSON.stringify({ message: "Not Found" }), { status: 404 });
    const missing = await client.getSiteThemeConfig(
      TEST_REPO,
      "token",
      "content/site-theme.json",
      mock404,
    );
    expect(missing.ok).toBe(true);
    expect(missing.isDefault).toBe(true);
    expect(missing.status).toBe(404);
    expect(missing.config?.activeThemeId).toBe("beercss-default");
  });

  test("saveSiteThemeConfig が sha 付き作成・上書き更新と 409 Conflict 競合エラーを処理する", async () => {
    const client = new WeBlogGithubClient({ storage: createMemoryStorage() });
    let capturedBody: Record<string, unknown> = {};
    let capturedUrl = "";

    const mockSaveOk: FetchLike = async (input, init) => {
      capturedUrl = String(input);
      capturedBody = JSON.parse(String(init?.body ?? "{}")) as Record<
        string,
        unknown
      >;
      return new Response(
        JSON.stringify({
          content: {
            path: "content/site-theme.json",
            sha: "theme-sha-2",
          },
        }),
        { status: 200 },
      );
    };

    const saved = await client.saveSiteThemeConfig(
      TEST_REPO,
      "token",
      {
        activeThemeId: "beercss-default",
        mode: "light",
        allowReaderToggle: true,
        primaryColor: "#2255aa",
        secondaryColor: "#445566",
        customCss: ".we-blog-site { gap: 1rem; }",
        layout: {
          showReadingTime: true,
          showToc: true,
          showAuthorCard: false,
          showRelatedArticles: true,
          postsPerPage: 12,
        },
      },
      { sha: "theme-sha-1", commitMessage: "Change: サイトテーマ更新" },
      mockSaveOk,
    );

    expect(saved.ok).toBe(true);
    expect(saved.sha).toBe("theme-sha-2");
    expect(capturedUrl).toBe(
      "https://api.github.com/repos/Ank-red/sample-blog/contents/content/site-theme.json",
    );
    expect(capturedBody.sha).toBe("theme-sha-1");
    expect(capturedBody.branch).toBe("prime");
    expect(capturedBody.message).toBe("Change: サイトテーマ更新");

    const decodedJson = JSON.parse(
      decodeBase64ToUtf8(String(capturedBody.content ?? "")),
    ) as { activeThemeId: string; layout: { postsPerPage: number } };
    expect(decodedJson.activeThemeId).toBe("beercss-default");
    expect(decodedJson.layout.postsPerPage).toBe(12);

    const mockConflict: FetchLike = async () =>
      new Response(JSON.stringify({ message: "sha does not match" }), {
        status: 409,
      });
    const conflict = await client.saveSiteThemeConfig(
      TEST_REPO,
      "token",
      {
        activeThemeId: "beercss-default",
        mode: "auto",
        allowReaderToggle: true,
        layout: {},
      },
      { sha: "stale-sha" },
      mockConflict,
    );
    expect(conflict.ok).toBe(false);
    expect(conflict.status).toBe(409);
    expect(conflict.message).toContain("409 Conflict");
  });

  test("publishArticle が新規作成時の既存ファイル上書きを防止し未存在時のみ作成できる", async () => {
    const client = new WeBlogGithubClient({ storage: createMemoryStorage() });

    let putCalled = false;
    const mockExistingFile: FetchLike = async (_input, init) => {
      if (init?.method === "PUT") {
        putCalled = true;
      }
      return new Response(
        JSON.stringify({
          type: "file",
          path: "content/article/existing-post.md",
          sha: "existing-sha-777",
        }),
        { status: 200 },
      );
    };

    const blocked = await client.publishArticle(
      TEST_REPO,
      "ghp_test_token_123",
      {
        slug: "existing-post",
        title: "意図しない上書きテスト",
        date: "2026-12-07",
        body: "本文",
      },
      mockExistingFile,
    );

    expect(blocked.ok).toBe(false);
    expect(blocked.status).toBe(409);
    expect(blocked.conflict).toBe(true);
    expect(blocked.existingSha).toBe("existing-sha-777");
    expect(putCalled).toBe(false);

    // 事前 GET が 404 の場合は PUT を実行して新規作成成功
    const methods: string[] = [];
    const mockCreateOk: FetchLike = async (_input, init) => {
      const method = init?.method ?? "GET";
      methods.push(method);
      if (method === "GET") {
        return new Response(JSON.stringify({ message: "Not Found" }), {
          status: 404,
        });
      }
      return new Response(
        JSON.stringify({
          content: {
            path: "content/article/brand-new.md",
            sha: "created-sha-1",
          },
        }),
        { status: 201 },
      );
    };

    const created = await client.publishArticle(
      TEST_REPO,
      "ghp_test_token_123",
      {
        slug: "brand-new",
        title: "新規記事",
        date: "2026-12-07",
        mode: "create",
        body: "本文",
      },
      mockCreateOk,
    );

    expect(created.ok).toBe(true);
    expect(created.sha).toBe("created-sha-1");
    expect(methods).toEqual(["GET", "PUT"]);

    // update モードで sha 未指定は拒否
    const missingSha = await client.publishArticle(
      TEST_REPO,
      "ghp_test_token_123",
      {
        slug: "missing-sha",
        title: "SHA不足",
        date: "2026-12-07",
        mode: "update",
        body: "本文",
      },
      mockCreateOk,
    );
    expect(missingSha.ok).toBe(false);
  });

  test("mediaDir / mediaPublicPath 外部注入とパストラバーサル検証が正しく機能する", async () => {
    expect(() => buildArticleFilePath("../evil", "post")).toThrow();
    expect(() => buildAssetFilePath("public/../secret", "a.png")).toThrow();
    expect(() =>
      buildAssetFilePath("public/images", "..%2fsecret.png"),
    ).toThrow();
    expect(() => normalizeMediaPublicPath("//evil.com/media")).toThrow();
    expect(() => normalizeMediaPublicPath("/images/../secret")).toThrow();
    expect(() => normalizeMediaPublicPath("javascript:alert(1)")).toThrow();
    expect(normalizeMediaPublicPath("media/uploads/")).toBe("/media/uploads");
    expect(
      buildMediaPublicPath("src/assets/media/hero.png", "/assets/blog/"),
    ).toBe("/assets/blog/hero.png");

    const storage = createMemoryStorage();
    const client = new WeBlogGithubClient({
      storage,
      mediaDir: "src/assets/media",
      mediaPublicPath: "/media",
    });

    const customRepo: WeBlogRepoConfig = {
      owner: "Ank-red",
      repo: "sample-blog",
      branch: "prime",
      contentDir: "content/article",
      mediaDir: "static/uploads",
      mediaPublicPath: "/cdn-media",
    };
    client.saveRepoConfig(customRepo);
    const loaded = client.loadRepoConfig({ owner: "", repo: "" });
    expect(loaded.mediaDir).toBe("static/uploads");
    expect(loaded.mediaPublicPath).toBe("/cdn-media");

    let capturedUrl = "";
    const mockUpload: FetchLike = async (input) => {
      capturedUrl = String(input);
      return new Response(
        JSON.stringify({
          content: {
            path: "static/uploads/photo.webp",
            sha: "media-sha-1",
          },
        }),
        { status: 201 },
      );
    };

    const uploaded = await client.uploadImage(
      customRepo,
      "ghp_token_value",
      "photo.webp",
      new Uint8Array([1, 2, 3]),
      undefined,
      undefined,
      mockUpload,
    );
    expect(uploaded.ok).toBe(true);
    expect(uploaded.path).toBe("static/uploads/photo.webp");
    expect(uploaded.markdownPath).toBe("/cdn-media/photo.webp");
    expect(capturedUrl).toContain("/contents/static/uploads/photo.webp");

    // 不正な mediaDir / mediaPublicPath は API 呼び出し前に拒否する
    const badDir = await client.uploadImage(
      customRepo,
      "ghp_token_value",
      "photo.webp",
      new Uint8Array([1, 2, 3]),
      { mediaDir: "static/../../outside" },
      undefined,
      mockUpload,
    );
    expect(badDir.ok).toBe(false);

    const badPublic = await client.uploadImage(
      customRepo,
      "ghp_token_value",
      "photo.webp",
      new Uint8Array([1, 2, 3]),
      { mediaPublicPath: "//evil.com/assets" },
      undefined,
      mockUpload,
    );
    expect(badPublic.ok).toBe(false);
  });

  test("sanitizeSecretFromText とエラーレスポンスで GitHub PAT / Bearer が完全にマスクされる", async () => {
    const sampleRaw = [
      "ghp_1234567890abcdef",
      "github_pat_11AAA_secret_XYZ",
      "gho_oauthSecret999",
      "Authorization: Bearer super_secret_token_value",
      "Bearer another_token_456",
      "https://x-access-token:ghs_appSecret11@github.com/org/repo.git",
    ].join(" | ");

    const masked = sanitizeSecretFromText(sampleRaw, ["custom_secret_token"]);
    expect(masked).not.toContain("ghp_1234567890abcdef");
    expect(masked).not.toContain("github_pat_11AAA_secret_XYZ");
    expect(masked).not.toContain("gho_oauthSecret999");
    expect(masked).not.toContain("super_secret_token_value");
    expect(masked).not.toContain("another_token_456");
    expect(masked).not.toContain("ghs_appSecret11");
    expect(masked).toContain("[REDACTED]");

    const client = new WeBlogGithubClient({ storage: createMemoryStorage() });
    const leakedPat = "github_pat_99LEAKED_TOKEN_XYZ";
    const mockLeakedError: FetchLike = async () =>
      new Response(
        JSON.stringify({
          message: `Auth failed for Bearer ${leakedPat} and ghp_inlineSecret99`,
        }),
        { status: 500 },
      );

    const apiFail = await client.listArticles(
      TEST_REPO,
      leakedPat,
      mockLeakedError,
    );
    expect(apiFail.ok).toBe(false);
    expect(apiFail.message).not.toContain(leakedPat);
    expect(apiFail.message).not.toContain("ghp_inlineSecret99");
    expect(apiFail.message).toContain("[REDACTED]");

    const mockThrow: FetchLike = async () => {
      throw new Error(`Network failed using Bearer ${leakedPat}`);
    };
    const netFail = await client.verifyConnection(
      TEST_REPO,
      leakedPat,
      mockThrow,
    );
    expect(netFail.ok).toBe(false);
    expect(netFail.message).not.toContain(leakedPat);
    expect(netFail.message).toContain("[REDACTED]");
  });

  test("[WB-06][WB-07][WB-11] .mdx 拡張子維持・Basic マスク・owner/repo/branch/siteThemePath 検証・10MB 上限・Storage 例外保護", async () => {
    // [WB-07] Basic トークンと各種 PAT プレフィックスのマスク
    const basicMasked = sanitizeSecretFromText(
      "Authorization: Basic dXNlcjpwYXNz | Basic YWRtaW46c2VjcmV0 | ghr_refresh1234 | ghu_user5678",
    );
    expect(basicMasked).not.toContain("dXNlcjpwYXNz");
    expect(basicMasked).not.toContain("YWRtaW46c2VjcmV0");
    expect(basicMasked).not.toContain("ghr_refresh1234");
    expect(basicMasked).not.toContain("ghu_user5678");
    expect(basicMasked).toContain("Authorization: [REDACTED]");

    // [WB-07] owner / repo / branch / siteThemePath 検証
    expect(isValidGitHubOwner("Ank-red")).toBe(true);
    expect(isValidGitHubOwner("..")).toBe(false);
    expect(isValidGitHubOwner("-bad")).toBe(false);
    expect(isValidGitHubOwner("a/b")).toBe(false);

    expect(isValidGitHubRepo("we-blog.v2")).toBe(true);
    expect(isValidGitHubRepo("..")).toBe(false);
    expect(isValidGitHubRepo("a..b")).toBe(false);
    expect(isValidGitHubRepo("a/b")).toBe(false);

    expect(isValidGitBranchName("feat/wb-core")).toBe(true);
    expect(isValidGitBranchName("..bad")).toBe(false);
    expect(isValidGitBranchName("-flag")).toBe(false);
    expect(isValidGitBranchName("a b")).toBe(false);

    expect(sanitizeSiteThemePath("content/site-theme.json")).toBe(
      "content/site-theme.json",
    );
    expect(() => sanitizeSiteThemePath("README.md")).toThrow();
    expect(() => sanitizeSiteThemePath(".github/workflows/ci.json")).toThrow();
    expect(() => sanitizeSiteThemePath("../escape.json")).toThrow();

    const client = new WeBlogGithubClient({ storage: createMemoryStorage() });
    let fetchCalled = false;
    const guardFetch: FetchLike = async () => {
      fetchCalled = true;
      return new Response("{}", { status: 200 });
    };

    const badOwner = await client.verifyConnection(
      { ...TEST_REPO, owner: ".." },
      "ghp_valid1234",
      guardFetch,
    );
    expect(badOwner.ok).toBe(false);
    expect(fetchCalled).toBe(false);

    const badThemeSave = await client.saveSiteThemeConfig(
      TEST_REPO,
      "ghp_valid1234",
      {
        activeThemeId: "beercss-default",
        mode: "auto",
        allowReaderToggle: true,
        layout: {},
      },
      { path: ".github/workflows/ci.yml" },
      guardFetch,
    );
    expect(badThemeSave.ok).toBe(false);
    expect(fetchCalled).toBe(false);

    // [WB-06] .mdx 拡張子を path / slug 経由で維持
    let capturedMdxUrl = "";
    const mockMdxPut: FetchLike = async (input) => {
      capturedMdxUrl = String(input);
      return new Response(
        JSON.stringify({
          content: {
            path: "content/article/mdx-guide.mdx",
            sha: "mdx-sha-2",
          },
        }),
        { status: 200 },
      );
    };
    const mdxSaved = await client.publishArticle(
      TEST_REPO,
      "ghp_valid1234",
      {
        slug: "mdx-guide",
        path: "content/article/mdx-guide.mdx",
        title: "MDX 記事",
        date: "2026-12-08",
        body: "MDX 本文",
        sha: "mdx-sha-1",
      },
      mockMdxPut,
    );
    expect(mdxSaved.ok).toBe(true);
    expect(mdxSaved.path).toBe("content/article/mdx-guide.mdx");
    expect(capturedMdxUrl).toContain("/contents/content/article/mdx-guide.mdx");

    // 非 .md/.mdx の path 指定は拒否
    const invalidPath = await client.publishArticle(
      TEST_REPO,
      "ghp_valid1234",
      {
        slug: "evil",
        path: "package.json",
        title: "NG",
        date: "2026-12-08",
        body: "body",
        sha: "sha-1",
      },
      guardFetch,
    );
    expect(invalidPath.ok).toBe(false);

    // [WB-11] 10MB 超の画像アップロードを API 呼び出し前に拒否
    const oversized = new Uint8Array(MAX_IMAGE_UPLOAD_BYTES + 1);
    const overRes = await client.uploadImage(
      TEST_REPO,
      "ghp_valid1234",
      "huge.png",
      oversized,
      undefined,
      undefined,
      guardFetch,
    );
    expect(overRes.ok).toBe(false);
    expect(overRes.message).toContain("10 MB");
    expect(fetchCalled).toBe(false);

    // [WB-11] Storage 例外が発生してもクラッシュしない
    const brokenStorage: KeyValueStorage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    };
    const resilientClient = new WeBlogGithubClient({ storage: brokenStorage });
    expect(resilientClient.loadStorageMode()).toBe("local");
    expect(resilientClient.loadToken()).toBe("");
    expect(() => resilientClient.saveToken("ghp_123456")).not.toThrow();
    expect(() => resilientClient.clearToken()).not.toThrow();
  });
});
