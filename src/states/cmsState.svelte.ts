import { WeBlogGithubClient } from "../core/githubClient.ts";
import type {
  WeBlogRepoConfig,
  WeBlogThemeConfig,
  WeBlogThemeMode,
  WeBlogThemePreset,
} from "../core/types.ts";

const DEFAULT_THEME: WeBlogThemeConfig = {
  mode: "auto",
  preset: "beercss",
  primaryColor: "#6750a4",
  customCss: "",
};

/**
 * We-Blog 軽量ブラウザ CMS のリアクティブ状態管理（Svelte 5 Runes）
 */
export class CmsDashboardState {
  token = $state("");
  isSaved = $state(false);
  statusMessage = $state("");
  isSubmitting = $state(false);

  slug = $state("new-article");
  title = $state("");
  date = $state(new Date().toISOString().slice(0, 10));
  body = $state("");

  theme = $state<WeBlogThemeConfig>({ ...DEFAULT_THEME });
  repoConfig = $state<WeBlogRepoConfig>({
    owner: "",
    repo: "",
    branch: "prime",
    contentDir: "content/article",
  });

  readonly canSubmit = $derived(
    this.isSaved &&
      !this.isSubmitting &&
      this.repoConfig.owner.trim().length > 0 &&
      this.repoConfig.repo.trim().length > 0 &&
      this.slug.trim().length > 0 &&
      this.title.trim().length > 0,
  );

  private readonly client: WeBlogGithubClient;

  constructor(options?: {
    repoConfig?: WeBlogRepoConfig;
    initialTheme?: Partial<WeBlogThemeConfig>;
  }) {
    this.client = new WeBlogGithubClient();
    if (options?.repoConfig) {
      this.repoConfig = {
        branch: "prime",
        contentDir: "content/article",
        ...options.repoConfig,
      };
    }
    const mergedDefault: WeBlogThemeConfig = {
      ...DEFAULT_THEME,
      ...options?.initialTheme,
    };
    this.theme = mergedDefault;
  }

  /** 親コンポーネントから注入された初期設定を反映し、ブラウザ側ストレージから復元する */
  hydrate(options?: {
    repoConfig?: WeBlogRepoConfig;
    initialTheme?: Partial<WeBlogThemeConfig>;
  }): void {
    if (options?.repoConfig) {
      this.repoConfig = {
        branch: "prime",
        contentDir: "content/article",
        ...options.repoConfig,
      };
    }
    if (options?.initialTheme) {
      this.theme = {
        ...this.theme,
        ...options.initialTheme,
      };
    }
    const saved = this.client.loadToken();
    if (saved) {
      this.token = saved;
      this.isSaved = true;
    }
    this.theme = this.client.loadTheme(this.theme);
  }

  /** PAT を保存する */
  saveToken(): void {
    try {
      this.client.saveToken(this.token);
      this.isSaved = true;
      this.statusMessage = "GitHub トークンを保存しました";
    } catch (err) {
      this.statusMessage =
        err instanceof Error ? err.message : "トークンの保存に失敗しました";
    }
  }

  /** 保存済み PAT を削除する */
  clearToken(): void {
    this.client.clearToken();
    this.token = "";
    this.isSaved = false;
    this.statusMessage = "保存されているトークンを削除しました";
  }

  /** 管理画面テーマ設定を更新・永続化する */
  updateTheme(patch: {
    mode?: WeBlogThemeMode;
    preset?: WeBlogThemePreset;
    primaryColor?: string;
    customCss?: string;
  }): void {
    this.theme = {
      ...this.theme,
      ...patch,
    };
    this.client.saveTheme(this.theme);
  }

  /** GitHub Contents API へ記事を送信する */
  async submitArticle(): Promise<void> {
    if (!this.canSubmit) {
      this.statusMessage =
        "リポジトリ設定・トークン・ファイル名・タイトルを入力してください";
      return;
    }
    this.isSubmitting = true;
    this.statusMessage = "GitHub へ記事を送信しています...";
    try {
      const result = await this.client.publishArticle(
        this.repoConfig,
        this.token,
        {
          slug: this.slug,
          title: this.title,
          date: this.date,
          body: this.body,
        },
      );
      this.statusMessage = result.message;
    } finally {
      this.isSubmitting = false;
    }
  }
}
