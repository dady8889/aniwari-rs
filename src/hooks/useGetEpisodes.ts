import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { useInfiniteQuery } from "@tanstack/react-query";

export const useGetEpisodes = (animeId: number) => {
  const jikanService = useInjection(TOKENS.jikanService);

  const {
    data,
    error,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["episodes", animeId],
    queryFn: ({ pageParam }) => jikanService.getEpisodes(pageParam, animeId),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      lastPage.pagination?.has_next_page ? lastPageParam + 1 : undefined,
    enabled: animeId > 0,
  });

  const episodeList = data?.pages.flatMap((page) => page.data) ?? [];

  return {
    isFetching: isFetching || isFetchingNextPage,
    hasNextPage: hasNextPage ?? false,
    error: error ?? undefined,
    itemList: episodeList,
    fetchNextPage,
  };
};
