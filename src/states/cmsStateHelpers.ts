/**
 * We-Blog CMS 状態管理（`cmsState.svelte.ts`）向けの純粋ヘルパー・定数・型定義
 */
import { isDraftArticle } from "../core/blogArticle.ts";
import {
  encodeBytesToBase64,
  MAX_IMAGE_UPLOAD_BYTES,
} from "../core/githubClient.ts";
import { extractExtraFrontmatter } from "../core/markdown.ts";
import {
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SITE_THEME_ID,
} from "../core/themeEngine.ts";
import type {
  WeBlogCmsArticleDetail,
  WeBlogCmsArticleSummary,
  WeBlogCmsDraft,
  WeBlogCmsThemeConfig,
  WeBlogLocalDraftImage,
  WeBlogRepoConfig,
} from "../core/types.ts";

/** CMS 管理画面のタブ識別子 */
export type CmsTabId = "articles" | "editor" | "settings";

/** CMS 設定画面で選択候補として表示する公開サイトテーマ項目 */
export interface CmsSiteThemeChoice {
  id: string;
  name: string;
}

/** 既定の CMS 管理画面テーマ設定 */
export const DEFAULT_CMS_THEME: WeBlogCmsThemeConfig = {
  mode: "auto",
  preset: "beercss",
  primaryColor: DEFAULT_PRIMARY_COLOR,
  customCss: "",
};

/** 既定の公開サイトテーマ選択候補 */
export const DEFAULT_THEME_CHOICES: CmsSiteThemeChoice[] = [
  { id: DEFAULT_SITE_THEME_ID, name: "BeerCSS Default（内蔵デフォルト）" },
];

/** 既定のリポジトリ接続設定 */
export const DEFAULT_REPO_CONFIG: WeBlogRepoConfig = {
  owner: "",
  repo: "",
  branch: "prime",
  contentDir: "content/article",
  mediaDir: "public/images",
};

/** 未アップロード仮画像のプレースホルダパスプレフィックス */
export const DRAFT_IMAGE_PLACEHOLDER_PREFIX = "/__we-blog-draft-image__/";

/** 安全にローカルプレビュー可能な画像 MIME タイプ集合（SVG は XSS 防止のため除外） */
export const SAFE_PREVIEW_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/webp",
  "image/avif",
]);

/** 今日の UTC 日付を YYYY-MM-DD 形式で返す */
export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/** frontmatter の日付フィールド（文字列または Date）を YYYY-MM-DD 文字列へ正規化する */
export function formatDateField(value: string | Date | undefined): string {
  if (!value) return "";
  if (value instanceof Date) {
    return Number.isFinite(value.getTime())
      ? value.toISOString().slice(0, 10)
      : "";
  }
  return value.trim();
}

/** MIME タイプと元ファイル名から拡張子を推定する */
export function inferImageExtension(mimeType: string, rawName: string): string {
  const match = /\.(png|jpe?g|gif|webp|avif|svg)$/i.exec(rawName);
  if (match?.[1]) return match[1].toLowerCase();
  if (mimeType === "image/jpeg" || mimeType === "image/jpg") return "jpg";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/gif") return "gif";
  if (mimeType === "image/avif") return "avif";
  return "png";
}

/** アップロード・下書き添付用の画像ファイル名を正規化する */
export function normalizeImageFileName(
  rawName: string,
  mimeType: string,
  fromPaste: boolean,
  counter: number,
): string {
  const cleaned = rawName.trim().replace(/[\\/]+/g, "-");
  if (!fromPaste && cleaned && cleaned !== "image.png") {
    return cleaned;
  }
  const now = new Date();
  const stamp = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
    "-",
    String(now.getUTCHours()).padStart(2, "0"),
    String(now.getUTCMinutes()).padStart(2, "0"),
    String(now.getUTCSeconds()).padStart(2, "0"),
  ].join("");
  const ext = inferImageExtension(mimeType, cleaned);
  if (!cleaned || cleaned === "image.png" || fromPaste) {
    return `pasted-${stamp}-${counter}.${ext}`;
  }
  return cleaned;
}

/** カンマ／読点区切りのタグ入力文字列から重複除去済み配列を生成する */
export function parseTagsInput(tagsInput: string): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const part of tagsInput.split(/[,、]/)) {
    const cleaned = part.trim();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    list.push(cleaned);
  }
  return list;
}

/** 検索クエリで CMS 記事サマリー一覧を絞り込む */
export function filterCmsArticles(
  articles: readonly WeBlogCmsArticleSummary[],
  rawQuery: string,
): WeBlogCmsArticleSummary[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [...articles];
  return articles.filter(
    (item) =>
      item.slug.toLowerCase().includes(query) ||
      item.name.toLowerCase().includes(query) ||
      item.path.toLowerCase().includes(query),
  );
}

/** ローカル下書き画像項目を生成する */
export function createLocalDraftImage(
  fileName: string,
  mimeType: string,
  bytes: Uint8Array,
  counter: number,
): WeBlogLocalDraftImage {
  const id = `local-${Date.now()}-${counter}`;
  const alt = fileName.replace(/\.[^.]+$/, "");
  const placeholderPath = `${DRAFT_IMAGE_PLACEHOLDER_PREFIX}${id}/${encodeURIComponent(fileName)}`;
  const mimeLower = mimeType.toLowerCase();
  const previewUrl = SAFE_PREVIEW_IMAGE_MIMES.has(mimeLower)
    ? `data:${mimeLower};base64,${encodeBytesToBase64(bytes)}`
    : "";
  return {
    id,
    fileName,
    alt,
    mimeType: mimeLower || "application/octet-stream",
    size: bytes.byteLength,
    placeholderPath,
    previewUrl,
    bytes,
  };
}

/** 添付画像ファイルのサイズを検証しつつバイト列と正規化ファイル名を取り出す */
export async function readValidatedImageFile(
  file: File,
  fromPaste: boolean,
  counter: number,
): Promise<
  | { ok: true; fileName: string; alt: string; bytes: Uint8Array }
  | { ok: false; message: string }
> {
  if (file.size === 0) {
    return { ok: false, message: "空の画像ファイルは添付できません" };
  }
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return {
      ok: false,
      message:
        "画像ファイルサイズが上限（10 MB）を超えているため添付できません",
    };
  }
  const fileName = normalizeImageFileName(
    file.name,
    file.type,
    fromPaste,
    counter,
  );
  const alt = fileName.replace(/\.[^.]+$/, "");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength === 0) {
    return { ok: false, message: "空の画像ファイルは添付できません" };
  }
  if (bytes.byteLength > MAX_IMAGE_UPLOAD_BYTES) {
    return {
      ok: false,
      message:
        "画像ファイルサイズが上限（10 MB）を超えているため添付できません",
    };
  }
  return { ok: true, fileName, alt, bytes };
}

/** エディタフォームへ反映する記事フィールド構造 */
export interface CmsEditorFormFields {
  slug: string;
  title: string;
  date: string;
  updatedAt: string;
  description: string;
  category: string;
  tagsInput: string;
  draft: boolean;
  cover: string;
  author: string;
  body: string;
  extraFrontmatter: Record<string, unknown>;
  extraFrontmatterText: string;
}

/** GitHub から取得した記事詳細をエディタフォーム値へ変換する */
export function mapArticleToFormFields(
  article: WeBlogCmsArticleDetail,
): CmsEditorFormFields {
  const extra = extractExtraFrontmatter(article.data);
  return {
    slug: article.slug,
    title: typeof article.data.title === "string" ? article.data.title : "",
    date: formatDateField(article.data.date) || getTodayIsoDate(),
    updatedAt: formatDateField(article.data.updatedAt),
    description:
      typeof article.data.description === "string"
        ? article.data.description
        : "",
    category:
      typeof article.data.category === "string" ? article.data.category : "",
    tagsInput: Array.isArray(article.data.tags)
      ? article.data.tags.join(", ")
      : "",
    // flags: ["unlisted"] 等の非公開記事を誤って公開化しないよう isDraftArticle で判定
    draft: isDraftArticle({
      id: article.slug,
      data: article.data,
      body: article.body,
    }),
    cover: typeof article.data.cover === "string" ? article.data.cover : "",
    author: typeof article.data.author === "string" ? article.data.author : "",
    body: article.body,
    extraFrontmatter: extra,
    extraFrontmatterText: JSON.stringify(extra, null, 2),
  };
}

/** 新規記事エディタの初期フォームフィールド群を生成する */
export function createEmptyEditorFields() {
  return {
    slug: "new-article",
    title: "",
    date: getTodayIsoDate(),
    updatedAt: "",
    description: "",
    category: "",
    tagsInput: "",
    draft: false,
    cover: "",
    author: "",
    body: "",
    extraFrontmatter: {} as Record<string, unknown>,
    extraFrontmatterText: "{}",
  };
}

/** 保存済み下書きをエディタフォーム用のフィールド群へ変換する */
export function mapDraftToFormFields(pending: WeBlogCmsDraft) {
  const extra = pending.extraFrontmatter
    ? extractExtraFrontmatter(pending.extraFrontmatter)
    : {};
  const slug = pending.slug || "new-article";
  return {
    slug,
    title: pending.title,
    date: pending.date || getTodayIsoDate(),
    updatedAt: pending.updatedAt,
    description: pending.description,
    category: pending.category,
    tagsInput: pending.tagsInput,
    draft:
      pending.draft ||
      isDraftArticle({ id: slug, data: { ...extra }, body: pending.body }),
    cover: pending.cover,
    author: pending.author,
    body: pending.body,
    extraFrontmatter: extra,
    extraFrontmatterText: JSON.stringify(extra, null, 2),
  };
}

/** 拡張 frontmatter JSON テキストを検証・パースする */
export function parseExtraFrontmatterText(
  rawText: string,
  slug: string,
):
  | { ok: true; extra: Record<string, unknown>; shouldForceDraft: boolean }
  | { ok: false; message: string } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: true, extra: {}, shouldForceDraft: false };
  }
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ok: false,
        message: "拡張 frontmatter は JSON オブジェクト形式で記述してください",
      };
    }
    const nextExtra = extractExtraFrontmatter(
      parsed as Record<string, unknown>,
    );
    const shouldForceDraft = isDraftArticle({
      id: slug,
      data: { ...nextExtra },
    });
    return { ok: true, extra: nextExtra, shouldForceDraft };
  } catch {
    return {
      ok: false,
      message: "拡張 frontmatter の JSON 構文が正しくありません",
    };
  }
}
