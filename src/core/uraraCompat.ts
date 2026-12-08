import { formatArticleDate } from "./blogHelpers.ts";
import { sanitizeCssTokenValue } from "./themeEngine.ts";
import type {
  WeBlogThemePackage,
  WeBlogThemeSlots,
  WeBlogThemeTokens,
} from "./themeRegistry.ts";
import type { WeBlogArticleData, WeBlogArticleEntry } from "./types.ts";

/** UraraCMS で非掲載・下書き相当として扱う `flags` 値（小文字比較） */
const URARA_UNPUBLISHED_FLAGS = new Set(["unlisted", "draft", "hidden"]);

/** UraraCMS 標準の Markdown Frontmatter 契約 */
export interface UraraFrontmatter {
  /** 記事タイトル */
  title?: string;
  /** 作成日時（ISO 文字列または Date） */
  created?: string | Date;
  /** 更新日時（ISO 文字列または Date） */
  updated?: string | Date;
  /** 公開日時（指定時は `created` より優先） */
  published?: string | Date;
  /** 記事要約 */
  summary?: string;
  /** カバー画像パス・URL */
  image?: string;
  /** カバー画像代替テキスト */
  alt?: string;
  /** タグ一覧 */
  tags?: string[];
  /** 状態フラグ（例: `["unlisted"]`, `["draft"]`） */
  flags?: string[];
  /** IndieWeb 返信先 URL */
  in_reply_to?: string;
  /** 目次表示の有効/無効 */
  toc?: boolean;
  /** カテゴリ（拡張互換） */
  category?: string;
  /** 著者名（拡張互換） */
  author?: string;
  /** その他拡張フィールド */
  [key: string]: unknown;
}

/** Urara / DaisyUI 系テーマトークン定義 */
export interface UraraDaisyUiTokens {
  primary?: string;
  primaryContent?: string;
  secondary?: string;
  secondaryContent?: string;
  accent?: string;
  accentContent?: string;
  neutral?: string;
  neutralContent?: string;
  base100?: string;
  base200?: string;
  base300?: string;
  baseContent?: string;
  info?: string;
  success?: string;
  warning?: string;
  error?: string;
  roundedBox?: string;
  roundedBtn?: string;
  roundedBadge?: string;
  fontSans?: string;
  fontMono?: string;
  [key: string]: string | undefined;
}

/** UraraCMS / DaisyUI テーマ変換用マニフェスト */
export interface UraraThemeManifest {
  /** テーマパッケージ識別子（例: `"urara-cupcake"`） */
  id: string;
  /** テーマ表示名 */
  name: string;
  /** バージョン（既定: `"1.0.0"`） */
  version?: string;
  /** テーマ説明文 */
  description?: string;
  /** 既定カラーモード想定（任意） */
  colorScheme?: "light" | "dark";
  /** DaisyUI / Urara トークン定義 */
  tokens: UraraDaisyUiTokens;
}

/** 文字列配列から空白・重複を除去して正規化する */
function normalizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    const cleaned = String(item).trim();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
  }
  return result;
}

/** `flags` に下書き・非掲載フラグが含まれるかを判定する */
function hasUnpublishedUraraFlag(flags: readonly string[]): boolean {
  return flags.some((flag) => URARA_UNPUBLISHED_FLAGS.has(flag.toLowerCase()));
}

/**
 * UraraCMS 形式の Frontmatter を We-Blog 標準の `WeBlogArticleData` へ変換する
 */
export function fromUraraFrontmatter(
  urara: UraraFrontmatter,
): WeBlogArticleData {
  const result: WeBlogArticleData = {};

  // 拡張フィールドを先に引き継ぎ、標準フィールドを明示マッピングで正規化する
  for (const [key, value] of Object.entries(urara)) {
    if (value !== undefined) {
      result[key] = value;
    }
  }

  if (typeof urara.title === "string" && urara.title.trim()) {
    result.title = urara.title.trim();
  }

  const publishedDate = formatArticleDate(urara.published);
  const createdDate = formatArticleDate(urara.created);
  const resolvedDate = publishedDate || createdDate;
  if (resolvedDate) {
    result.date = resolvedDate;
  }

  const updatedDate = formatArticleDate(urara.updated);
  if (updatedDate) {
    result.updatedAt = updatedDate;
  }

  if (typeof urara.summary === "string" && urara.summary.trim()) {
    result.description = urara.summary.trim();
  } else if (
    typeof urara.description === "string" &&
    urara.description.trim()
  ) {
    result.description = urara.description.trim();
  }

  if (typeof urara.image === "string" && urara.image.trim()) {
    result.cover = urara.image.trim();
  }

  if (typeof urara.alt === "string" && urara.alt.trim()) {
    result.alt = urara.alt.trim();
  }

  if (typeof urara.category === "string" && urara.category.trim()) {
    result.category = urara.category.trim();
  }

  if (typeof urara.author === "string" && urara.author.trim()) {
    result.author = urara.author.trim();
  }

  const tags = normalizeStringList(urara.tags);
  if (tags.length > 0) {
    result.tags = tags;
  }

  const flags = normalizeStringList(urara.flags);
  if (flags.length > 0) {
    result.flags = flags;
  }

  if (hasUnpublishedUraraFlag(flags)) {
    result.draft = true;
  } else if (typeof urara.draft === "boolean") {
    result.draft = urara.draft;
  } else if (flags.length > 0) {
    result.draft = false;
  }

  if (typeof urara.in_reply_to === "string" && urara.in_reply_to.trim()) {
    result.in_reply_to = urara.in_reply_to.trim();
  }

  if (typeof urara.toc === "boolean") {
    result.toc = urara.toc;
  }

  return result;
}

/**
 * We-Blog 標準の `WeBlogArticleData` を UraraCMS 形式の `UraraFrontmatter` へ変換する
 */
export function toUraraFrontmatter(data: WeBlogArticleData): UraraFrontmatter {
  const result: UraraFrontmatter = {};

  if (typeof data.title === "string" && data.title.trim()) {
    result.title = data.title.trim();
  }

  const mainDate = formatArticleDate(data.date);
  const existingCreated = formatArticleDate(
    data.created as string | Date | undefined,
  );
  const existingPublished = formatArticleDate(
    data.published as string | Date | undefined,
  );

  if (existingCreated || mainDate) {
    result.created = existingCreated || mainDate;
  }
  if (mainDate || existingPublished) {
    result.published = mainDate || existingPublished;
  }

  const updatedDate = formatArticleDate(
    data.updatedAt ?? (data.updated as string | Date | undefined),
  );
  if (updatedDate) {
    result.updated = updatedDate;
  }

  if (typeof data.description === "string" && data.description.trim()) {
    result.summary = data.description.trim();
  } else if (typeof data.summary === "string" && data.summary.trim()) {
    result.summary = data.summary.trim();
  }

  if (typeof data.cover === "string" && data.cover.trim()) {
    result.image = data.cover.trim();
  } else if (typeof data.image === "string" && data.image.trim()) {
    result.image = data.image.trim();
  }

  if (typeof data.alt === "string" && data.alt.trim()) {
    result.alt = data.alt.trim();
  }

  const tags = normalizeStringList(data.tags);
  if (tags.length > 0) {
    result.tags = tags;
  }

  const baseFlags = normalizeStringList(data.flags);
  if (data.draft === true) {
    const flags = hasUnpublishedUraraFlag(baseFlags)
      ? baseFlags
      : [...baseFlags, "unlisted"];
    result.flags = flags;
  } else if (data.draft === false) {
    const publicFlags = baseFlags.filter(
      (flag) => !URARA_UNPUBLISHED_FLAGS.has(flag.toLowerCase()),
    );
    if (publicFlags.length > 0) {
      result.flags = publicFlags;
    }
  } else if (baseFlags.length > 0) {
    result.flags = baseFlags;
  }

  if (typeof data.in_reply_to === "string" && data.in_reply_to.trim()) {
    result.in_reply_to = data.in_reply_to.trim();
  }

  if (typeof data.toc === "boolean") {
    result.toc = data.toc;
  }

  if (typeof data.category === "string" && data.category.trim()) {
    result.category = data.category.trim();
  }

  if (typeof data.author === "string" && data.author.trim()) {
    result.author = data.author.trim();
  }

  return result;
}

/**
 * 記事エントリの frontmatter が We-Blog 形式でも UraraCMS 形式でも統一的に扱えるよう正規化する
 */
export function normalizeArticleWithUrara(
  entry: WeBlogArticleEntry,
): WeBlogArticleEntry {
  const fromUrara = fromUraraFrontmatter(entry.data as UraraFrontmatter);
  const merged: WeBlogArticleData = {
    ...fromUrara,
    ...entry.data,
  };

  // We-Blog 標準項目が未設定の箇所のみ Urara 変換結果で補完する
  if (!merged.date && fromUrara.date) {
    merged.date = fromUrara.date;
  }
  if (!merged.updatedAt && fromUrara.updatedAt) {
    merged.updatedAt = fromUrara.updatedAt;
  }
  if (!merged.description && fromUrara.description) {
    merged.description = fromUrara.description;
  }
  if (!merged.cover && fromUrara.cover) {
    merged.cover = fromUrara.cover;
  }
  if (merged.draft === undefined && fromUrara.draft !== undefined) {
    merged.draft = fromUrara.draft;
  }
  if (
    fromUrara.tags &&
    (!Array.isArray(merged.tags) || merged.tags.length === 0)
  ) {
    merged.tags = fromUrara.tags;
  }

  return {
    ...entry,
    data: merged,
  };
}

/**
 * Urara / DaisyUI 系テーママニフェストを We-Blog の CSS 変数トークンマップへ変換する
 */
export function convertUraraThemeTokens(
  manifest: UraraThemeManifest,
): WeBlogThemeTokens {
  const src = manifest.tokens;
  const tokens: WeBlogThemeTokens = {};

  const setIfPresent = (
    cssVar: `--${string}`,
    rawValue: string | undefined,
  ) => {
    const safeVal = sanitizeCssTokenValue(rawValue);
    if (!safeVal) return;
    tokens[cssVar] = safeVal;
  };

  setIfPresent("--we-blog-primary", src.primary);
  setIfPresent("--primary", src.primary);

  setIfPresent("--we-blog-on-primary", src.primaryContent);
  setIfPresent("--on-primary", src.primaryContent);

  setIfPresent("--we-blog-secondary", src.secondary);
  setIfPresent("--secondary", src.secondary);

  setIfPresent("--we-blog-accent", src.accent);
  setIfPresent("--tertiary", src.accent);

  setIfPresent("--we-blog-surface", src.base100);
  setIfPresent("--surface", src.base100);
  setIfPresent("--background", src.base100);

  setIfPresent("--we-blog-surface-variant", src.base200);
  setIfPresent("--surface-container", src.base200);

  setIfPresent("--we-blog-on-surface", src.baseContent);
  setIfPresent("--on-surface", src.baseContent);

  const outline = src.base300 ?? src.neutral;
  setIfPresent("--we-blog-outline", outline);
  setIfPresent("--outline-variant", outline);

  setIfPresent("--we-blog-radius-card", src.roundedBox);
  setIfPresent("--we-blog-radius-button", src.roundedBtn);
  setIfPresent("--we-blog-radius-badge", src.roundedBadge);

  setIfPresent("--we-blog-font-sans", src.fontSans);
  setIfPresent("--we-blog-font-mono", src.fontMono);

  setIfPresent("--we-blog-info", src.info);
  setIfPresent("--we-blog-success", src.success);
  setIfPresent("--we-blog-warning", src.warning);
  setIfPresent("--we-blog-error", src.error);

  return tokens;
}

/**
 * Urara / DaisyUI テーママニフェストから `WeBlogThemeRegistry` へ直接登録可能なテーマパッケージを生成する
 */
export function createUraraCompatTheme(
  manifest: UraraThemeManifest,
  componentOverrides?: Partial<WeBlogThemeSlots>,
): WeBlogThemePackage {
  const id = manifest.id.trim();
  if (!id) {
    throw new Error("Urara テーママニフェストの id が空です");
  }

  return {
    id,
    name: manifest.name.trim() || id,
    version: manifest.version?.trim() || "1.0.0",
    description: manifest.description,
    sourceFormat: "urara",
    tokens: convertUraraThemeTokens(manifest),
    components: { ...(componentOverrides ?? {}) },
  };
}
