import { getBroadcastDay, type ScheduleTimeZone } from "@/lib/broadcast";
import type { AnimeInfo } from "@/services/anime/types";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Longest run that is estimated from the premiere date, in episodes. Breaks add
 * up, so the estimate for a show running for years would be far off.
 */
const MAX_ESTIMATED_EPISODES = 26;

export interface AiredEpisodes {
  count: number;
  /** The provider does not tell, so weekly episodes are assumed. */
  isEstimated: boolean;
}

/** How many episodes have aired so far, or undefined if there is no telling. */
export const getAiredEpisodes = (
  anime: AnimeInfo,
  now = Date.now(),
): AiredEpisodes | undefined => {
  if (anime.status === "upcoming") return { count: 0, isEstimated: false };
  if (anime.airedEpisodes !== undefined) {
    return { count: anime.airedEpisodes, isEstimated: false };
  }
  if (anime.status === "finished") {
    return anime.episodes
      ? { count: anime.episodes, isEstimated: false }
      : undefined;
  }
  if (anime.status !== "airing" || !anime.airedFrom) return undefined;

  const airedFrom = new Date(anime.airedFrom).getTime();
  if (Number.isNaN(airedFrom) || airedFrom > now) return undefined;
  const count = Math.floor((now - airedFrom) / (7 * DAY_MS)) + 1;
  if (count > MAX_ESTIMATED_EPISODES) return undefined;
  return {
    count: Math.min(count, anime.episodes ?? count),
    isEstimated: true,
  };
};

/** E.g. "Fall 2026", or just the year if the season is not known. */
export const formatSeason = ({
  season,
  year,
}: Pick<AnimeInfo, "season" | "year">): string | undefined => {
  if (!year) return undefined;
  return season
    ? `${season.charAt(0).toUpperCase()}${season.slice(1)} ${year}`
    : String(year);
};

/** E.g. "Mon". Only while there are episodes to come. */
export const formatAiringDay = (
  anime: Pick<AnimeInfo, "status" | "broadcastDay" | "broadcastTime">,
  timeZone: ScheduleTimeZone,
): string | undefined =>
  anime.status === "airing" || anime.status === "upcoming"
    ? getBroadcastDay(anime, timeZone)?.slice(0, 3)
    : undefined;

/** E.g. "~8 of 12 aired", "12 episodes" or "Not aired yet". */
export const formatEpisodes = (
  anime: AnimeInfo,
  total = anime.episodes,
  now?: number,
): string | undefined => {
  if (anime.status === "upcoming") return "Not aired yet";
  const aired = getAiredEpisodes(anime, now);
  if (aired && (total === undefined || aired.count < total)) {
    const count = `${aired.isEstimated ? "~" : ""}${aired.count}`;
    return total === undefined ? `${count} aired` : `${count} of ${total} aired`;
  }
  if (!total) return undefined;
  return total === 1 ? "1 episode" : `${total} episodes`;
};
