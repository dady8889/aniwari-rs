import { Anime, AnimeSeason, JikanResponse } from "@tutkli/jikan-ts";
import { useInjection } from "brandi-react";
import { TOKENS } from "@/services/tokens";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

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

export function getCurrentSeason(): { year: number; season: AnimeSeason } {
  const now = new Date();
  const month = now.getMonth();
  const year = now.getFullYear();
  const season: AnimeSeason =
    month <= 2
      ? "winter"
      : month <= 5
        ? "spring"
        : month <= 8
          ? "summer"
          : "fall";
  return { year, season };
}

const EMPTY_SCHEDULE = new Map<DayOfWeek, Anime[]>(
  DAYS_OF_WEEK.map((day) => [day, []]),
);

function groupByDay(animeList: Anime[]): Map<DayOfWeek, Anime[]> {
  const grouped = new Map<DayOfWeek, Anime[]>(
    DAYS_OF_WEEK.map((day) => [day, []]),
  );

  for (const anime of animeList) {
    const broadcastDay = anime.broadcast?.day;
    if (!broadcastDay) continue;
    // Normalize: "Mondays" -> "Monday"
    const normalized = broadcastDay.replace(/s$/i, "") as DayOfWeek;
    grouped.get(normalized)?.push(anime);
  }

  return grouped;
}

const JIKAN_REQUEST_DELAY_MS = 400;

async function fetchAllPages(
  fetcher: (page: number) => Promise<JikanResponse<Anime[]>>,
): Promise<Anime[]> {
  const all: Anime[] = [];
  let page = 1;
  let hasNext = true;
  while (hasNext) {
    if (page > 1) {
      await new Promise((resolve) => setTimeout(resolve, JIKAN_REQUEST_DELAY_MS));
    }
    const result = await fetcher(page);
    all.push(...result.data);
    hasNext = result.pagination?.has_next_page ?? false;
    page++;
  }
  return all;
}

export const useGetSchedule = (
  selectedYear?: number,
  selectedSeason?: AnimeSeason,
) => {
  const jikanService = useInjection(TOKENS.jikanService);
  const cacheService = useInjection(TOKENS.cacheService);
  const current = getCurrentSeason();
  const year = selectedYear ?? current.year;
  const season = selectedSeason ?? current.season;
  const isCurrentSeason = year === current.year && season === current.season;

  const scheduleQuery = useQuery({
    queryKey: ["schedule", "current"] as const,
    queryFn: () =>
      cacheService.fetch(["schedule", "current"], () =>
        fetchAllPages((page) => jikanService.getSchedule(page)),
      ),
    enabled: isCurrentSeason,
    staleTime: 5 * 60 * 1000,
  });

  const seasonQuery = useQuery({
    queryKey: ["schedule", "season", year, season] as const,
    queryFn: () =>
      cacheService.fetch(["schedule", "season", year, season], () =>
        fetchAllPages((page) => jikanService.getSeasonAnime(year, season, page)),
      ),
    enabled: !isCurrentSeason,
    staleTime: 5 * 60 * 1000,
  });

  const activeQuery = isCurrentSeason ? scheduleQuery : seasonQuery;

  const schedule = useMemo(() => {
    if (!activeQuery.data) return EMPTY_SCHEDULE;
    return groupByDay(activeQuery.data);
  }, [activeQuery.data]);

  return {
    schedule,
    isLoading: activeQuery.isLoading,
    isFetchingMore: false,
    error: activeQuery.error ?? undefined,
  };
};

export const useGetSeasonsList = () => {
  const jikanService = useInjection(TOKENS.jikanService);
  const cacheService = useInjection(TOKENS.cacheService);
  return useQuery({
    queryKey: ["seasonsList"] as const,
    queryFn: () =>
      cacheService.fetch(["seasonsList"], () => jikanService.getSeasonsList()),
    staleTime: 60 * 60 * 1000,
  });
};
