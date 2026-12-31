import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { type InfiniteData, useInfiniteQuery } from "@tanstack/react-query";
import { useUserStore } from "@/hooks/useUserStore";
import type { EpisodeInfo, Paginated } from "@/services/anime/types";

const EMPTY_PAGE: Paginated<EpisodeInfo> = { items: [], hasNextPage: false };

/** The pages that are cached on disk, up to the first missing one. */
const getCachedPages = (
  getPage: (page: number) => Paginated<EpisodeInfo> | undefined,
): InfiniteData<Paginated<EpisodeInfo>, number> | undefined => {
  const pages: Paginated<EpisodeInfo>[] = [];
  let page = getPage(1);
  while (page) {
    pages.push(page);
    page = page.hasNextPage ? getPage(pages.length + 1) : undefined;
  }
  return pages.length > 0
    ? { pages, pageParams: pages.map((_, index) => index + 1) }
    : undefined;
};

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
    // shown right away, but always outdated, so it is still refreshed
    initialData: () =>
      getCachedPages((page) =>
        cacheService.get(["episodes", provider, animeId, page]),
      ),
    initialDataUpdatedAt: 0,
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
