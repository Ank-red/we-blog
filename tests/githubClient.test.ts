import { describe, expect, test } from "bun:test";
import {
  buildArticleFilePath,
  buildArticleMarkdown,
  encodeUtf8ToBase64,
  type KeyValueStorage,
  WeBlogGithubClient,
} from "../src/core/githubClient.ts";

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

describe("we-blog: githubClient utilities", () => {
  test("日本語を含む文字列を Base64 エンコード・デコード往復できる", () => {
    const raw = "これは We-Blog のテスト記事です 🚀";
    const encoded = encodeUtf8ToBase64(raw);
    const decoded = Buffer.from(encoded, "base64").toString("utf8");
    expect(decoded).toBe(raw);
  });

  test("記事保存パスを正規化しパストラバーサルを拒否する", () => {
    expect(buildArticleFilePath("content/article/", "hello")).toBe(
      "content/article/hello.md",
    );
    expect(buildArticleFilePath("/content/article", "post.md")).toBe(
      "content/article/post.md",
    );
    expect(() => buildArticleFilePath("content/article", "../evil")).toThrow();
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

  test("PAT とテーマ設定をストレージへ保存・復元・削除できる", () => {
    const client = new WeBlogGithubClient({ storage: createMemoryStorage() });
    expect(client.loadToken()).toBe("");
    client.saveToken("github_pat_example");
    expect(client.loadToken()).toBe("github_pat_example");
    client.clearToken();
    expect(client.loadToken()).toBe("");

    client.saveTheme({
      mode: "dark",
      preset: "beercss",
      primaryColor: "#112233",
    });
    const loaded = client.loadTheme({ mode: "auto", preset: "beercss" });
    expect(loaded.mode).toBe("dark");
    expect(loaded.primaryColor).toBe("#112233");
  });
});
