import type { AnimeInfo } from "@/services/anime/types";

type Tagged = Pick<AnimeInfo, "genres" | "tags">;

/** Most tags shown on a card or a schedule row. */
export const MAX_CARD_TAGS = 5;
/** Most tags shown on the page of an anime. */
export const MAX_DETAIL_TAGS = 25;

/** Tags of an anime, or just its genres when it was cached without tags. */
export const getAnimeTags = (anime: Tagged): string[] =>
  anime.tags ?? anime.genres;

/** Whether an anime has every one of the given tags. */
export const hasAllTags = (anime: Tagged, tags: string[]): boolean => {
  const animeTags = getAnimeTags(anime);
  return tags.every((tag) => animeTags.includes(tag));
};
