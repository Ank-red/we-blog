/// <reference types="svelte" />

declare module "astro:content" {
  export interface AstroCollectionEntry<TData = Record<string, unknown>> {
    id: string;
    data: TData;
    body?: string;
  }

  export type DataEntryMap = Record<
    string,
    Record<string, AstroCollectionEntry>
  >;

  export function getCollection<C extends keyof DataEntryMap = string>(
    collection: C,
    filter?: (entry: AstroCollectionEntry) => unknown,
  ): Promise<AstroCollectionEntry[]>;
}
