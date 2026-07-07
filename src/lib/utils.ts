import { AnimeInfo } from "@/services/anime/types";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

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
