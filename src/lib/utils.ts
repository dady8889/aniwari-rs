import { AnimeInfo } from "@/services/anime/types";
import type { AnimeListStore, AnimeSettingStore } from "@/services/storeService";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Drop entries whose malId was already seen, keeping the first occurrence.
 * Providers paginate without a stable sort, so the same anime can come back
 * on more than one page of a single search.
 */
export const dedupeByMalId = (animeList: AnimeInfo[]): AnimeInfo[] => {
  const seen = new Set<number>();
  const items: AnimeInfo[] = [];
  for (const anime of animeList) {
    if (seen.has(anime.malId)) continue;
    seen.add(anime.malId);
    items.push(anime);
  }
  return items;
};

export const getTitle = (
  anime: AnimeInfo,
  options?: { type?: string; customTitle?: string },
) => {
  if (options?.type === "Custom" && options.customTitle) {
    return options.customTitle;
  }
  if (options?.type) {
    const match = anime.titles.find((t) => t.type === options.type);
    if (match) return match.title;
  }
  return anime.titles[0]?.title ?? "";
};

/** What is stored about an anime that is added to the watchlist. */
export const toWatchlistEntry = (anime: AnimeInfo): AnimeListStore => ({
  malId: anime.malId,
  title: getTitle(anime),
  imageUrl: anime.imageUrl,
  titleVariants: Object.fromEntries(anime.titles.map((t) => [t.type, t.title])),
});

/** Title of an anime in the watchlist, as preferred by the user. */
export const getStoredTitle = (
  anime: AnimeListStore,
  setting?: AnimeSettingStore,
  defaultTitleType?: string,
): string => {
  const type = setting?.preferredTitleType ?? defaultTitleType;
  if (type === "Custom" && setting?.customTitle) return setting.customTitle;
  return (type && anime.titleVariants?.[type]) || anime.title;
};
