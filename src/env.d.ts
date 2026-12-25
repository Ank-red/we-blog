/// <reference types="svelte" />

declare module "astro:content" {
  /** Astro コンテンツコレクションの単一エントリ契約 */
  export interface AstroCollectionEntry<TData = Record<string, unknown>> {
    id: string;
    data: TData;
    body?: string;
  }

  /** コレクション名ごとのエントリマップ型 */
  export type DataEntryMap = Record<
    string,
    Record<string, AstroCollectionEntry>
  >;

  /** 指定コレクションの全エントリ（またはフィルタ通過エントリ）を取得する */
  export function getCollection<C extends keyof DataEntryMap = string>(
    collection: C,
    filter?: (entry: AstroCollectionEntry) => unknown,
  ): Promise<AstroCollectionEntry[]>;
}
