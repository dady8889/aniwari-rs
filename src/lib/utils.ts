import { Anime } from "@tutkli/jikan-ts";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const getTitle = (anime: Anime) => {
  return anime.titles.length > 0
    ? anime.titles[0].title
    : (anime.title_english ?? anime.title_japanese);
};
