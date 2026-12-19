export function encodeBytesToBase64(bytes) {
  const chunkSize = 32768;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    for (const byte of chunk) {
      binary += String.fromCharCode(byte);
    }
  }
  return btoa(binary);
}
export function encodeUtf8ToBase64(text) {
  const bytes = new TextEncoder().encode(text);
  return encodeBytesToBase64(bytes);
}
export function decodeBase64ToUtf8(base64) {
  const cleaned = base64.replace(/\s+/g, "");
  if (!cleaned) return "";
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder("utf-8").decode(bytes);
}
export function encodeGitHubPath(path) {
  return path
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "")
    .split("/")
    .filter((segment) => segment.length > 0)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}
export function sanitizeSecretFromText(text, extraSecrets) {
  if (!text) return "";
  let sanitized = text;
  if (extraSecrets && extraSecrets.length > 0) {
    const ordered = [...extraSecrets]
      .map((s) => s.trim())
      .filter((s) => s.length >= 6)
      .sort((a, b) => b.length - a.length);
    for (const secret of ordered) {
      const escaped = secret.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      sanitized = sanitized.replace(new RegExp(escaped, "g"), "[REDACTED]");
    }
  }
  return sanitized
    .replace(/(?<![A-Za-z0-9])github_pat_[A-Za-z0-9_]{4,}/g, "[REDACTED]")
    .replace(
      /(?<![A-Za-z0-9])(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9_]{4,}/g,
      "[REDACTED]",
    )
    .replace(
      /\bAuthorization\s*:\s*(?:(?:Bearer|Basic|Token)\s+)?(?:\[REDACTED\]|[^\s"'`,;]+)/gi,
      "Authorization: [REDACTED]",
    )
    .replace(/\bBearer\s+(?:\[REDACTED\]|[^\s"'`,;]+)/gi, "[REDACTED]")
    .replace(
      /\bBasic\s+(?:\[REDACTED\]|(?:[A-Za-z0-9+/]{6,}={0,2}|[^\s"'`,;]*:[^\s"'`,;]+))(?=$|[\s"'`,;)])/gi,
      "[REDACTED]",
    )
    .replace(
      /\btoken\s+(?:\[REDACTED\]|(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]+|[^\s"'`,;]{8,})/gi,
      "[REDACTED]",
    )
    .replace(
      /(https?:\/\/)([^:@/\s]+):([^@/\s]+)@/gi,
      "$1[REDACTED]:[REDACTED]@",
    )
    .replace(/(https?:\/\/)([^:@/\s]+)@/gi, "$1[REDACTED]@");
}
export function isValidGitHubOwner(owner) {
  const trimmed = owner.trim();
  return /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(trimmed);
}
export function isValidGitHubRepo(repo) {
  const trimmed = repo.trim();
  if (
    !trimmed ||
    trimmed === "." ||
    trimmed === ".." ||
    trimmed.includes("..")
  ) {
    return false;
  }
  return /^[A-Za-z0-9._-]{1,100}$/.test(trimmed);
}
export function isValidGitBranchName(branch) {
  const trimmed = branch.trim();
  if (!trimmed || trimmed.length > 255) return false;
  if (/[\u0000-\u0020\u007f~^:?*[\\\]]/.test(trimmed)) return false;
  if (
    trimmed.startsWith("/") ||
    trimmed.endsWith("/") ||
    trimmed.startsWith(".") ||
    trimmed.endsWith(".") ||
    trimmed.startsWith("-") ||
    trimmed.endsWith(".lock") ||
    trimmed.includes("..") ||
    trimmed.includes("//") ||
    trimmed.includes("@{")
  ) {
    return false;
  }
  const segments = trimmed.split("/");
  return segments.every(
    (seg) =>
      seg.length > 0 &&
      seg !== "." &&
      seg !== ".." &&
      !seg.startsWith(".") &&
      !seg.endsWith(".lock"),
  );
}
function hasPathTraversalPattern(raw) {
  if (/[\u0000-\u001f\u007f]/.test(raw)) return true;
  if (/^[A-Za-z]:/.test(raw.trim())) return true;
  if (/%(?:2e|2f|5c|00)/i.test(raw)) {
    try {
      const decoded = decodeURIComponent(raw);
      const decodedSegments = decoded.replace(/\\/g, "/").split("/");
      if (decodedSegments.some((seg) => seg === "." || seg === "..")) {
        return true;
      }
    } catch {
      return true;
    }
  }
  return false;
}
export function sanitizePathSegment(raw, errorMessage) {
  if (hasPathTraversalPattern(raw)) {
    throw new Error(errorMessage);
  }
  const normalized = raw
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "");
  const segments = normalized.split("/");
  if (
    !normalized ||
    segments.some((seg) => seg === "" || seg === "." || seg === "..")
  ) {
    throw new Error(errorMessage);
  }
  return normalized;
}
export function sanitizeDirectoryPath(rawDir, fallback, errorMessage) {
  if (rawDir === undefined) {
    return sanitizePathSegment(fallback, errorMessage);
  }
  const trimmed = rawDir.trim();
  if (!trimmed) {
    return "";
  }
  return sanitizePathSegment(trimmed, errorMessage);
}
export function sanitizeSiteThemePath(rawPath) {
  const clean = sanitizePathSegment(
    rawPath,
    "有効な公開サイトテーマ設定ファイルパスを指定してください",
  );
  const lower = clean.toLowerCase();
  if (
    lower === ".git" ||
    lower.startsWith(".git/") ||
    lower === ".github" ||
    lower.startsWith(".github/")
  ) {
    throw new Error(
      "公開サイトテーマ設定ファイルパスに .git / .github 配下は指定できません",
    );
  }
  if (!lower.endsWith(".json")) {
    throw new Error(
      "公開サイトテーマ設定ファイルパスは .json 拡張子で指定してください",
    );
  }
  return clean;
}
export function buildArticleFilePath(contentDir, slug) {
  const cleanDir = sanitizeDirectoryPath(
    contentDir,
    "content/article",
    "有効な記事ディレクトリ（contentDir）を指定してください",
  );
  const cleanSlug = sanitizePathSegment(
    slug,
    "有効な記事ファイル名（slug）を指定してください",
  );
  const fileName = /\.(md|mdx)$/i.test(cleanSlug)
    ? cleanSlug
    : `${cleanSlug}.md`;
  return cleanDir ? `${cleanDir}/${fileName}` : fileName;
}
export function buildAssetFilePath(mediaDir, fileName) {
  const cleanDir = sanitizeDirectoryPath(
    mediaDir,
    "public/images",
    "有効なメディア保存ディレクトリ（mediaDir）を指定してください",
  );
  const cleanFileName = sanitizePathSegment(
    fileName,
    "有効な画像ファイル名を指定してください",
  );
  return cleanDir ? `${cleanDir}/${cleanFileName}` : cleanFileName;
}
export function normalizeMediaPublicPath(
  rawPublicPath,
  errorMessage = "有効な公開メディアパス（mediaPublicPath）を指定してください",
) {
  const trimmed = rawPublicPath.trim();
  if (!trimmed) {
    throw new Error(errorMessage);
  }
  if (
    /[\u0000-\u001f\u007f\\<>"]/.test(trimmed) ||
    hasPathTraversalPattern(trimmed) ||
    trimmed.startsWith("//") ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
  ) {
    throw new Error(errorMessage);
  }
  const stripped = trimmed.replace(/^\/+|\/+$/g, "");
  if (!stripped) {
    return "/";
  }
  const cleanRelative = sanitizePathSegment(stripped, errorMessage);
  return `/${cleanRelative}`;
}
export function buildMediaPublicPath(repoPath, mediaPublicPath) {
  if (mediaPublicPath !== undefined && mediaPublicPath.trim() !== "") {
    const cleanPrefix = normalizeMediaPublicPath(mediaPublicPath);
    const cleanRepoPath = sanitizePathSegment(
      repoPath,
      "有効なメディアパスを指定してください",
    );
    const fileName = cleanRepoPath.split("/").pop() ?? cleanRepoPath;
    return cleanPrefix === "/" ? `/${fileName}` : `${cleanPrefix}/${fileName}`;
  }
  const normalized = repoPath.replace(/^\/+/, "");
  if (normalized.startsWith("public/")) {
    return `/${normalized.slice("public/".length)}`;
  }
  return `/${normalized}`;
}
export function stripMarkdownExtension(fileName) {
  return fileName.replace(/\.(md|mdx)$/i, "");
}
