import { describe, expect, test } from "bun:test";
import {
  buildSafeCmsDraft,
  DEFAULT_DRAFT_STORAGE_KEY,
  hasMeaningfulDraftContent,
  WeBlogDraftStorage,
} from "../src/core/draftStorage.ts";
import type { KeyValueStorage } from "../src/core/githubClient.ts";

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

describe("we-blog: draftStorage", () => {
  test("下書きの保存・復元・破棄ができ未知 frontmatter も保持される", () => {
    const storage = createMemoryStorage();
    const draftStore = new WeBlogDraftStorage({ storage });

    expect(draftStore.storageKey).toBe(DEFAULT_DRAFT_STORAGE_KEY);
    expect(draftStore.load()).toBeNull();

    const saved = draftStore.save({
      slug: "draft-slug",
      title: "執筆中タイトル",
      date: "2026-12-07",
      updatedAt: "",
      description: "下書き概要",
      category: "メモ",
      tagsInput: "Astro, CMS",
      draft: true,
      cover: "",
      author: "ANKRED",
      body: "下書き本文テキスト",
      commitMessage: "",
      extraFrontmatter: {
        subtitle: "副題",
        toc: true,
        seo: { noindex: true },
      },
    });

    expect(saved).not.toBeNull();
    const loaded = draftStore.load();
    expect(loaded).not.toBeNull();
    expect(loaded?.slug).toBe("draft-slug");
    expect(loaded?.title).toBe("執筆中タイトル");
    expect(loaded?.body).toBe("下書き本文テキスト");
    expect(loaded?.extraFrontmatter).toEqual({
      subtitle: "副題",
      toc: true,
      seo: { noindex: true },
    });

    draftStore.clear();
    expect(draftStore.load()).toBeNull();
  });

  test("PAT や秘密キーが下書き保存データへ絶対に保存されない", () => {
    const storage = createMemoryStorage();
    const draftStore = new WeBlogDraftStorage({ storage });
    const secretPat = "github_pat_11AAABBBCCC_SECRET_TOKEN";

    const poisonedInput = {
      slug: "security-check",
      title: `メモ ${secretPat}`,
      date: "2026-12-07",
      updatedAt: "",
      description: "",
      category: "",
      tagsInput: "",
      draft: false,
      cover: "",
      author: "",
      body: `本文中に誤混入したトークン ${secretPat}`,
      commitMessage: "",
      token: secretPat,
      pat: "ghp_another_secret",
      extraFrontmatter: {
        token: secretPat,
        password: "super_password",
        customSafe: "ok",
      },
    } as Parameters<WeBlogDraftStorage["save"]>[0];

    draftStore.save(poisonedInput, [secretPat]);

    const rawJson = storage.getItem(DEFAULT_DRAFT_STORAGE_KEY) ?? "";
    expect(rawJson).not.toContain(secretPat);
    expect(rawJson).not.toContain("ghp_another_secret");
    expect(rawJson).not.toContain("super_password");
    expect(rawJson).not.toContain('"token"');
    expect(rawJson).not.toContain('"pat"');
    expect(rawJson).toContain('"customSafe":"ok"');
  });

  test("初期空状態では無意味な下書き保存を行わず既存空データも復元対象にしない", () => {
    const storage = createMemoryStorage();
    const draftStore = new WeBlogDraftStorage({ storage });

    const emptyResult = draftStore.save({
      slug: "new-article",
      title: "",
      date: "2026-12-07",
      updatedAt: "",
      description: "",
      category: "",
      tagsInput: "",
      draft: false,
      cover: "",
      author: "",
      body: "",
      commitMessage: "",
    });
    expect(emptyResult).toBeNull();
    expect(storage.getItem(DEFAULT_DRAFT_STORAGE_KEY)).toBeNull();

    expect(
      hasMeaningfulDraftContent(
        buildSafeCmsDraft({
          slug: "new-article",
          title: "",
          date: "2026-12-07",
          updatedAt: "",
          description: "",
          category: "",
          tagsInput: "",
          draft: false,
          cover: "",
          author: "",
          body: "",
          commitMessage: "",
        }),
      ),
    ).toBe(false);
  });

  test("[WB-07][WB-11] 配列・ネスト内の PAT / Bearer / Basic トークンを activeSecrets 無しでも再帰マスクし Storage 例外に耐える", () => {
    const storage = createMemoryStorage();
    const draftStore = new WeBlogDraftStorage({ storage });

    draftStore.save({
      slug: "nested-secrets",
      title: "Authorization: Basic dXNlcjpwYXNz",
      date: "2026-12-08",
      updatedAt: "",
      description: "",
      category: "",
      tagsInput: "",
      draft: false,
      cover: "",
      author: "",
      body: "gho_bodySecret1234 / Basic YWRtaW46c2VjcmV0",
      commitMessage: "",
      extraFrontmatter: {
        notes: [
          "ghp_arraySecret9999",
          "github_pat_nestedArray_1234",
          ["ghu_deepNested_5678", { secret: "drop", label: "Bearer deep_tok" }],
        ],
        headers: {
          raw: "Authorization: Basic dGVzdDp0ZXN0",
        },
      },
    });

    const rawJson = storage.getItem(DEFAULT_DRAFT_STORAGE_KEY) ?? "";
    expect(rawJson).not.toContain("dXNlcjpwYXNz");
    expect(rawJson).not.toContain("YWRtaW46c2VjcmV0");
    expect(rawJson).not.toContain("gho_bodySecret1234");
    expect(rawJson).not.toContain("ghp_arraySecret9999");
    expect(rawJson).not.toContain("github_pat_nestedArray_1234");
    expect(rawJson).not.toContain("ghu_deepNested_5678");
    expect(rawJson).not.toContain("deep_tok");
    expect(rawJson).not.toContain("dGVzdDp0ZXN0");
    expect(rawJson).not.toContain('"secret"');
    expect(rawJson).toContain("[REDACTED]");

    // QuotaExceededError / SecurityError を投げる Storage でもクラッシュしない
    const throwingStorage: KeyValueStorage = {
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
    const fragileStore = new WeBlogDraftStorage({ storage: throwingStorage });
    expect(fragileStore.load()).toBeNull();
    expect(
      fragileStore.save({
        slug: "x",
        title: "t",
        date: "2026-12-08",
        updatedAt: "",
        description: "",
        category: "",
        tagsInput: "",
        draft: false,
        cover: "",
        author: "",
        body: "b",
        commitMessage: "",
      }),
    ).toBeNull();
    expect(() => fragileStore.clear()).not.toThrow();
  });
});
