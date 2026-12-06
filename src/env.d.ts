/// <reference types="svelte" />

declare module "astro:content" {
  export interface AstroCollectionEntry<TData = Record<string, unknown>> {
    id: string;
    data: TData;
    body?: string;
  }

  export function getCollection(
    collection: string,
  ): Promise<AstroCollectionEntry[]>;
}
