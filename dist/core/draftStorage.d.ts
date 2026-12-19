/**
 * CMS エディタ下書きの `localStorage` 自動保存・復元・秘密情報マスク管理
 */
import { type KeyValueStorage } from "./githubClient.js";
import type { WeBlogCmsDraft } from "./types.js";
/** エディタ下書き自動保存用の既定ストレージキー */
export declare const DEFAULT_DRAFT_STORAGE_KEY = "we_blog_editor_draft";
/**
 * 下書き入力に保存する価値のある編集内容が含まれているか判定する
 */
export declare function hasMeaningfulDraftContent(
  draft: Partial<WeBlogCmsDraft> | null | undefined,
): boolean;
/**
 * 任意入力から PAT を一切含まない安全な `WeBlogCmsDraft` を構築する
 */
export declare function buildSafeCmsDraft(
  input: Omit<WeBlogCmsDraft, "version" | "savedAt"> & {
    savedAt?: string;
  },
  activeSecrets?: readonly string[],
): WeBlogCmsDraft;
/**
 * CMS エディタの下書きをブラウザストレージへ保存・復元・破棄するヘルパークラス
 * （PAT は保存対象外とし、誤混入も確実に除外する）
 */
export declare class WeBlogDraftStorage {
  readonly storageKey: string;
  private readonly storageRef;
  constructor(options?: {
    storage?: KeyValueStorage | null;
    storageKey?: string;
  });
  /** 保存済みの下書きを読み込む（不正・空データ・ストレージ例外時は `null`） */
  load(): WeBlogCmsDraft | null;
  /** 編集中の下書きを保存する（PAT 文字列は除外） */
  save(
    input: Omit<WeBlogCmsDraft, "version" | "savedAt"> & {
      savedAt?: string;
    },
    activeSecrets?: readonly string[],
  ): WeBlogCmsDraft | null;
  /** 保存済みの下書きを削除する */
  clear(): void;
}
