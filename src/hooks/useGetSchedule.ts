import type {
  AnimeInfo,
  Paginated,
  Season,
  SeasonListEntry,
} from "@/services/anime/types";
import { useInjection } from "brandi-react";
import { TOKENS } from "@/services/tokens";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useScheduleTimeZone } from "@/hooks/useScheduleTimeZone";
import { useUserStore } from "@/hooks/useUserStore";
import { getBroadcastDay, type ScheduleTimeZone } from "@/lib/broadcast";

export const DAYS_OF_WEEK = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];

export function getCurrentSeason(): { year: number; season: Season } {
  const now = new Date();
  const month = now.getMonth();
  const year = now.getFullYear();
  const season: Season =
    month <= 2
      ? "winter"
      : month <= 5
        ? "spring"
        : month <= 8
          ? "summer"
          : "fall";
  return { year, season };
}

const EMPTY_SCHEDULE = new Map<DayOfWeek, AnimeInfo[]>(
  DAYS_OF_WEEK.map((day) => [day, []]),
);

function groupByDay(
  animeList: AnimeInfo[],
  timeZone: ScheduleTimeZone,
): Map<DayOfWeek, AnimeInfo[]> {
  const grouped = new Map<DayOfWeek, AnimeInfo[]>(
    DAYS_OF_WEEK.map((day) => [day, []]),
  );

  for (const anime of animeList) {
    const broadcastDay = getBroadcastDay(anime, timeZone) as
      DayOfWeek | undefined;
    if (!broadcastDay) continue;
    grouped.get(broadcastDay)?.push(anime);
  }

  return grouped;
}

async function fetchAllPages(
  fetcher: (page: number) => Promise<Paginated<AnimeInfo>>,
  delayMs: number,
): Promise<AnimeInfo[]> {
  const all: AnimeInfo[] = [];
  let page = 1;
  let hasNext = true;
  while (hasNext) {
    if (page > 1 && delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    const result = await fetcher(page);
    all.push(...result.items);
    hasNext = result.hasNextPage;
    page++;
  }
  return all;
}

export const useGetSchedule = (
  selectedYear?: number,
  selectedSeason?: Season,
) => {
  const animeService = useInjection(TOKENS.animeService);
  const cacheService = useInjection(TOKENS.cacheService);
  const { userStore, isLoaded, offlineMode } = useUserStore();
  const provider = userStore?.apiProvider ?? "jikan";
  const current = getCurrentSeason();
  const year = selectedYear ?? current.year;
  const season = selectedSeason ?? current.season;
  const isCurrentSeason = year === current.year && season === current.season;

  const scheduleQuery = useQuery({
    queryKey: ["schedule", provider, "current"] as const,
    queryFn: () => {
      const key = ["schedule", provider, "current"];
      // offline mode falls back to whatever was cached before, if anything
      if (offlineMode) {
        return cacheService.get<AnimeInfo[]>(key) ?? [];
      }
      return cacheService.fetch(key, async () => {
        const delayMs = await animeService.getPageDelayMs();
        return fetchAllPages((page) => animeService.getSchedule(page), delayMs);
      });
    },
    // shown until fresh data arrives, instead of a loading state
    placeholderData: () =>
      cacheService.get<AnimeInfo[]>(["schedule", provider, "current"]),
    enabled: isCurrentSeason && isLoaded,
    staleTime: 5 * 60 * 1000,
  });

  const seasonQuery = useQuery({
    queryKey: ["schedule", provider, "season", year, season] as const,
    queryFn: () => {
      const key = ["schedule", provider, "season", year, season];
      if (offlineMode) {
        return cacheService.get<AnimeInfo[]>(key) ?? [];
      }
      return cacheService.fetch(key, async () => {
        const delayMs = await animeService.getPageDelayMs();
        return fetchAllPages(
          (page) => animeService.getSeasonAnime(year, season, page),
          delayMs,
        );
      });
    },
    placeholderData: () =>
      cacheService.get<AnimeInfo[]>([
        "schedule",
        provider,
        "season",
        year,
        season,
      ]),
    enabled: !isCurrentSeason && isLoaded,
    staleTime: 5 * 60 * 1000,
  });

  const timeZone = useScheduleTimeZone();
  const activeQuery = isCurrentSeason ? scheduleQuery : seasonQuery;

  const schedule = useMemo(() => {
    if (!activeQuery.data) return EMPTY_SCHEDULE;
    return groupByDay(activeQuery.data, timeZone);
  }, [activeQuery.data, timeZone]);

  return {
    schedule,
    isLoading: activeQuery.isLoading,
    isFetching: activeQuery.isFetching,
    isFetchingMore: false,
    error: activeQuery.error ?? undefined,
    retry: () => void activeQuery.refetch(),
  };
};

export const useGetSeasonsList = () => {
  const animeService = useInjection(TOKENS.animeService);
  const cacheService = useInjection(TOKENS.cacheService);
  const { userStore, isLoaded, offlineMode } = useUserStore();
  const provider = userStore?.apiProvider ?? "jikan";
  return useQuery({
    queryKey: ["seasonsList", provider] as const,
    queryFn: () => {
      const key = ["seasonsList", provider];
      if (offlineMode) {
        return cacheService.get<SeasonListEntry[]>(key) ?? [];
      }
      return cacheService.fetch(key, () => animeService.getSeasonsList());
    },
    enabled: isLoaded,
    staleTime: 60 * 60 * 1000,
  });
};

export const useGetTags = () => {
  const animeService = useInjection(TOKENS.animeService);
  const cacheService = useInjection(TOKENS.cacheService);
  const { userStore, isLoaded, offlineMode } = useUserStore();
  const provider = userStore?.apiProvider ?? "jikan";
  return useQuery({
    queryKey: ["tags", provider] as const,
    queryFn: () => {
      const key = ["tags", provider];
      if (offlineMode) {
        return cacheService.get<string[]>(key) ?? [];
      }
      return cacheService.fetch(key, () => animeService.getTags());
    },
    enabled: isLoaded,
    staleTime: 60 * 60 * 1000,
  });
};
