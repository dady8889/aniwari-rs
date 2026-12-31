import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { useUserStore } from "@/hooks/useUserStore";
import { dedupeByMalId } from "@/lib/utils";

export const useSearchAnime = (initialName = "") => {
  const animeService = useInjection(TOKENS.animeService);
  const { userStore, isLoaded, offlineMode } = useUserStore();
  const provider = userStore?.apiProvider ?? "jikan";
  const [searchName, setSearchName] = useState(initialName);

  const {
    data,
    error,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    refetch,
  } = useInfiniteQuery({
    queryKey: ["searchAnime", provider, searchName],
    queryFn: ({ pageParam }) =>
      animeService.searchAnime(pageParam, searchName),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      lastPage.hasNextPage ? lastPageParam + 1 : undefined,
    // searching always hits the API, so it stays disabled while offline
    enabled: searchName.length > 0 && isLoaded && !offlineMode,
    // keep the loaded pages while the user is on an anime page, e.g. watching
    // an episode, so going back can return to the same place in the results
    gcTime: 60 * 60 * 1000,
  });

  const animeList = useMemo(
    () => dedupeByMalId(data?.pages.flatMap((page) => page.items) ?? []),
    [data],
  );

  const search = useCallback(
    (animeName: string) => {
      setSearchName(animeName);
    },
    [],
  );

  const reset = useCallback(() => {
    setSearchName("");
  }, []);

  const retry = useCallback(() => {
    void refetch();
  }, [refetch]);

  return {
    offlineMode,
    isFetching: isFetching || isFetchingNextPage,
    hasNextPage: hasNextPage ?? false,
    error: error ?? undefined,
    itemList: animeList,
    fetchNextPage,
    search,
    retry,
    reset,
  };
};
