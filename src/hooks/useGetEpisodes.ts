import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useUserStore } from "@/hooks/useUserStore";

export const useGetEpisodes = (animeId: number) => {
  const animeService = useInjection(TOKENS.animeService);
  const { userStore } = useUserStore();
  const provider = userStore?.apiProvider ?? "jikan";

  const {
    data,
    error,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["episodes", provider, animeId],
    queryFn: ({ pageParam }) => animeService.getEpisodes(pageParam, animeId),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      lastPage.hasNextPage ? lastPageParam + 1 : undefined,
    enabled: animeId > 0,
  });

  const episodeList = data?.pages.flatMap((page) => page.items) ?? [];

  return {
    isFetching: isFetching || isFetchingNextPage,
    hasNextPage: hasNextPage ?? false,
    error: error ?? undefined,
    itemList: episodeList,
    fetchNextPage,
  };
};
