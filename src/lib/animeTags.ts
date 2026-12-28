import type { AnimeInfo } from "@/services/anime/types";

type Tagged = Pick<AnimeInfo, "genres" | "tags">;

/** Tags of an anime, or just its genres when it was cached without tags. */
export const getAnimeTags = (anime: Tagged): string[] =>
  anime.tags ?? anime.genres;

/** Whether an anime has every one of the given tags. */
export const hasAllTags = (anime: Tagged, tags: string[]): boolean => {
  const animeTags = getAnimeTags(anime);
  return tags.every((tag) => animeTags.includes(tag));
};
