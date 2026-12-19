import { isDraftArticle } from "../core/blogArticle.js";
import {
  encodeBytesToBase64,
  MAX_IMAGE_UPLOAD_BYTES,
} from "../core/githubClient.js";
import { extractExtraFrontmatter } from "../core/markdown.js";
import {
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_SITE_THEME_ID,
} from "../core/themeEngine.js";
export const DEFAULT_CMS_THEME = {
  mode: "auto",
  preset: "beercss",
  primaryColor: DEFAULT_PRIMARY_COLOR,
  customCss: "",
};
export const DEFAULT_THEME_CHOICES = [
  { id: DEFAULT_SITE_THEME_ID, name: "BeerCSS Default（内蔵デフォルト）" },
];
export const DEFAULT_REPO_CONFIG = {
  owner: "",
  repo: "",
  branch: "prime",
  contentDir: "content/article",
  mediaDir: "public/images",
};
export const DRAFT_IMAGE_PLACEHOLDER_PREFIX = "/__we-blog-draft-image__/";
export const SAFE_PREVIEW_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/webp",
  "image/avif",
]);
export function getTodayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}
export function formatDateField(value) {
  if (!value) return "";
  if (value instanceof Date) {
    return Number.isFinite(value.getTime())
      ? value.toISOString().slice(0, 10)
      : "";
  }
  return value.trim();
}
export function inferImageExtension(mimeType, rawName) {
  const match = /\.(png|jpe?g|gif|webp|avif|svg)$/i.exec(rawName);
  if (match?.[1]) return match[1].toLowerCase();
  if (mimeType === "image/jpeg" || mimeType === "image/jpg") return "jpg";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/gif") return "gif";
  if (mimeType === "image/avif") return "avif";
  return "png";
}
export function normalizeImageFileName(rawName, mimeType, fromPaste, counter) {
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
export function parseTagsInput(tagsInput) {
  const seen = new Set();
  const list = [];
  for (const part of tagsInput.split(/[,、]/)) {
    const cleaned = part.trim();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    list.push(cleaned);
  }
  return list;
}
export function filterCmsArticles(articles, rawQuery) {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [...articles];
  return articles.filter(
    (item) =>
      item.slug.toLowerCase().includes(query) ||
      item.name.toLowerCase().includes(query) ||
      item.path.toLowerCase().includes(query),
  );
}
export function createLocalDraftImage(fileName, mimeType, bytes, counter) {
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
export async function readValidatedImageFile(file, fromPaste, counter) {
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
export function mapArticleToFormFields(article) {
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
    extraFrontmatter: {},
    extraFrontmatterText: "{}",
  };
}
export function mapDraftToFormFields(pending) {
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
export function parseExtraFrontmatterText(rawText, slug) {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: true, extra: {}, shouldForceDraft: false };
  }
  try {
    const parsed = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ok: false,
        message: "拡張 frontmatter は JSON オブジェクト形式で記述してください",
      };
    }
    const nextExtra = extractExtraFrontmatter(parsed);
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
