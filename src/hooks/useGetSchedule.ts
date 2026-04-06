import { Anime, AnimeSeason } from "@tutkli/jikan-ts";
import { useInjection } from "brandi-react";
import { TOKENS } from "@/services/tokens";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useMemo, useEffect } from "react";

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

export const useGetSchedule = (
  selectedYear?: number,
  selectedSeason?: AnimeSeason,
) => {
  const jikanService = useInjection(TOKENS.jikanService);
  const current = getCurrentSeason();
  const year = selectedYear ?? current.year;
  const season = selectedSeason ?? current.season;
  const isCurrentSeason = year === current.year && season === current.season;

  const scheduleQuery = useInfiniteQuery({
    queryKey: ["schedule", "current"] as const,
    queryFn: ({ pageParam }: { pageParam: number }) =>
      jikanService.getSchedule(pageParam),
    enabled: isCurrentSeason,
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      lastPage.pagination?.has_next_page ? lastPageParam + 1 : undefined,
    staleTime: 5 * 60 * 1000,
  });

  const seasonQuery = useInfiniteQuery({
    queryKey: ["schedule", "season", year, season] as const,
    queryFn: ({ pageParam }: { pageParam: number }) =>
      jikanService.getSeasonAnime(year, season, pageParam),
    enabled: !isCurrentSeason,
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      lastPage.pagination?.has_next_page ? lastPageParam + 1 : undefined,
    staleTime: 5 * 60 * 1000,
  });

  const activeQuery = isCurrentSeason ? scheduleQuery : seasonQuery;

  useEffect(() => {
    if (
      activeQuery.hasNextPage &&
      !activeQuery.isFetchingNextPage &&
      !activeQuery.isError
    ) {
      void activeQuery.fetchNextPage();
    }
  }, [
    activeQuery.hasNextPage,
    activeQuery.isFetchingNextPage,
    activeQuery.isError,
    activeQuery.fetchNextPage,
  ]);

  const schedule = useMemo(() => {
    const pages = activeQuery.data?.pages;
    if (!pages) return EMPTY_SCHEDULE;
    return groupByDay(pages.flatMap((p) => p.data));
  }, [activeQuery.data]);

  return {
    schedule,
    isLoading: activeQuery.isLoading,
    isFetchingMore: activeQuery.isFetchingNextPage,
    error: activeQuery.error ?? undefined,
  };
};

export const useGetSeasonsList = () => {
  const jikanService = useInjection(TOKENS.jikanService);
  return useQuery({
    queryKey: ["seasonsList"] as const,
    queryFn: () => jikanService.getSeasonsList(),
    staleTime: 60 * 60 * 1000,
  });
};
