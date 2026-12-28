import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useUserStore } from "@/hooks/useUserStore";
import type { EpisodeInfo, Paginated } from "@/services/anime/types";

const EMPTY_PAGE: Paginated<EpisodeInfo> = { items: [], hasNextPage: false };

export const useGetEpisodes = (animeId: number) => {
  const animeService = useInjection(TOKENS.animeService);
  const cacheService = useInjection(TOKENS.cacheService);
  const { userStore, isLoaded, offlineMode } = useUserStore();
  const provider = userStore?.apiProvider ?? "jikan";

  const {
    data,
    error,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    isLoading,
    refetch,
  } = useInfiniteQuery({
    queryKey: ["episodes", provider, animeId],
    queryFn: ({ pageParam }) => {
      // pages are cached on disk so the episode titles survive a restart and
      // stay available in offline mode
      const key = ["episodes", provider, animeId, pageParam];
      if (offlineMode) {
        return cacheService.get<Paginated<EpisodeInfo>>(key) ?? EMPTY_PAGE;
      }
      return cacheService.fetch(key, () =>
        animeService.getEpisodes(pageParam, animeId),
      );
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      lastPage.hasNextPage ? lastPageParam + 1 : undefined,
    enabled: animeId > 0 && isLoaded,
  });

  const episodeList = data?.pages.flatMap((page) => page.items) ?? [];

  return {
    isFetching: isFetching || isFetchingNextPage,
    /** True only while the very first page is being fetched. */
    isLoading,
    hasNextPage: hasNextPage ?? false,
    error: error ?? undefined,
    itemList: episodeList,
    fetchNextPage,
    retry: () => void refetch(),
  };
};
