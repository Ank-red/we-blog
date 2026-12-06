import type {
  WeBlogPublishInput,
  WeBlogPublishResult,
  WeBlogRepoConfig,
  WeBlogThemeConfig,
} from "./types.ts";

/** PAT 保存用の既定 localStorage キー */
export const DEFAULT_PAT_STORAGE_KEY = "we_blog_pat";

/** テーマ設定保存用の既定 localStorage キー */
export const DEFAULT_THEME_STORAGE_KEY = "we_blog_theme";

/**
 * UTF-8 文字列（日本語を含む）を安全に Base64 エンコードする
 */
export function encodeUtf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

/**
 * 記事スラグと格納ディレクトリからパストラバーサルを除外した安全な保存パスを構築する
 */
export function buildArticleFilePath(contentDir: string, slug: string): string {
  const cleanDir = contentDir.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  const cleanSlug = slug
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "");

  if (!cleanSlug || cleanSlug.includes("..")) {
    throw new Error("有効な記事ファイル名（slug）を指定してください");
  }

  const fileName = cleanSlug.endsWith(".md") ? cleanSlug : `${cleanSlug}.md`;
  return cleanDir ? `${cleanDir}/${fileName}` : fileName;
}

/**
 * frontmatter 付きの Markdown 記事文字列を組み立てる
 */
export function buildArticleMarkdown(input: WeBlogPublishInput): string {
  const safeTitle = input.title.replace(/"/g, '\\"').trim();
  const safeDate = input.date.trim();
  const body = input.body.trimEnd();
  return `---\ntitle: "${safeTitle}"\ndate: "${safeDate}"\n---\n\n${body}\n`;
}

/** Storage 抽象（ブラウザ `localStorage` およびテスト用モック対応） */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * GitHub Contents API を介して記事を作成・更新するサービスクラス
 */
export class WeBlogGithubClient {
  readonly storageKey: string;
  readonly themeStorageKey: string;
  private readonly storage: KeyValueStorage | null;

  constructor(options?: {
    storage?: KeyValueStorage | null;
    storageKey?: string;
    themeStorageKey?: string;
  }) {
    this.storageKey = options?.storageKey ?? DEFAULT_PAT_STORAGE_KEY;
    this.themeStorageKey =
      options?.themeStorageKey ?? DEFAULT_THEME_STORAGE_KEY;
    this.storage =
      options?.storage !== undefined
        ? options.storage
        : typeof globalThis.localStorage !== "undefined"
          ? globalThis.localStorage
          : null;
  }

  /** 保存済みの Fine-grained PAT を読み込む */
  loadToken(): string {
    return this.storage?.getItem(this.storageKey) ?? "";
  }

  /** Fine-grained PAT を保存する */
  saveToken(token: string): void {
    const trimmed = token.trim();
    if (!trimmed) {
      throw new Error("GitHub トークンが空です");
    }
    this.storage?.setItem(this.storageKey, trimmed);
  }

  /** 保存済み PAT を削除する */
  clearToken(): void {
    this.storage?.removeItem(this.storageKey);
  }

  /** 管理画面テーマ設定を読み込む */
  loadTheme(fallback: WeBlogThemeConfig): WeBlogThemeConfig {
    const raw = this.storage?.getItem(this.themeStorageKey);
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw) as Partial<WeBlogThemeConfig>;
      return {
        mode:
          parsed.mode === "light" ||
          parsed.mode === "dark" ||
          parsed.mode === "auto"
            ? parsed.mode
            : fallback.mode,
        preset:
          parsed.preset === "custom" || parsed.preset === "beercss"
            ? parsed.preset
            : fallback.preset,
        primaryColor: parsed.primaryColor ?? fallback.primaryColor,
        customCss: parsed.customCss ?? fallback.customCss,
      };
    } catch {
      return fallback;
    }
  }

  /** 管理画面テーマ設定を保存する */
  saveTheme(theme: WeBlogThemeConfig): void {
    this.storage?.setItem(this.themeStorageKey, JSON.stringify(theme));
  }

  /**
   * 指定リポジトリへ Markdown 記事を作成（または上書き更新）する
   */
  async publishArticle(
    repoConfig: WeBlogRepoConfig,
    token: string,
    input: WeBlogPublishInput,
    fetchImpl: typeof fetch = fetch,
  ): Promise<WeBlogPublishResult> {
    const owner = repoConfig.owner.trim();
    const repo = repoConfig.repo.trim();
    if (!owner || !repo) {
      return {
        ok: false,
        path: "",
        message: "リポジトリの owner / repo が設定されていません",
      };
    }
    const cleanToken = token.trim();
    if (!cleanToken) {
      return {
        ok: false,
        path: "",
        message: "先に GitHub トークンを保存してください",
      };
    }

    const filePath = buildArticleFilePath(
      repoConfig.contentDir ?? "content/article",
      input.slug,
    );
    const markdown = buildArticleMarkdown(input);
    const encodedContent = encodeUtf8ToBase64(markdown);
    const commitMessage =
      input.commitMessage?.trim() || `Add: 記事「${input.title.trim()}」を投稿`;

    const payload: Record<string, string> = {
      message: commitMessage,
      content: encodedContent,
    };
    if (repoConfig.branch?.trim()) {
      payload.branch = repoConfig.branch.trim();
    }

    try {
      const response = await fetchImpl(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${filePath}`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${cleanToken}`,
            "Content-Type": "application/json",
            Accept: "application/vnd.github+json",
          },
          body: JSON.stringify(payload),
        },
      );

      if (response.ok) {
        return {
          ok: true,
          path: filePath,
          message: `記事 (${filePath}) の送信に成功しました`,
        };
      }

      const errorData = (await response.json().catch(() => ({}))) as {
        message?: string;
      };
      return {
        ok: false,
        path: filePath,
        message: `GitHub API エラー (${response.status}): ${errorData.message ?? response.statusText}`,
      };
    } catch (err) {
      return {
        ok: false,
        path: filePath,
        message: `通信エラーが発生しました: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }
}
