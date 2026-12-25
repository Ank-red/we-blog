import { sanitizeCustomCss as sanitizeCustomCssCore } from "@ankred/toolkit-dev/sanitizeCss";
export {
  isValidCssTokenName,
  MAX_CUSTOM_CSS_LENGTH,
  sanitizeCssTokenValue,
  serializeJsonForHtmlScript,
} from "@ankred/toolkit-dev/sanitizeCss";
export function sanitizeCustomCss(rawCss) {
  if (!rawCss || typeof rawCss !== "string") return "";
  return sanitizeCustomCssCore(rawCss, {
    allowHttpsUrls: false,
    allowSafeDataImages: true,
  });
}
