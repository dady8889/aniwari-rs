import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useCallback, useState } from "react";

export const useSearchAnime = () => {
  const jikanService = useInjection(TOKENS.jikanService);
  const [searchName, setSearchName] = useState("");

  const {
    data,
    error,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["searchAnime", searchName],
    queryFn: ({ pageParam }) =>
      jikanService.searchAnime(pageParam, searchName),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _allPages, lastPageParam) =>
      lastPage.pagination?.has_next_page ? lastPageParam + 1 : undefined,
    enabled: searchName.length > 0,
  });

  const animeList = data?.pages.flatMap((page) => page.data) ?? [];

  const search = useCallback(
    (animeName: string) => {
      setSearchName(animeName);
    },
    [],
  );

  const reset = useCallback(() => {
    setSearchName("");
  }, []);

  return {
    isFetching: isFetching || isFetchingNextPage,
    hasNextPage: hasNextPage ?? false,
    error: error ?? undefined,
    itemList: animeList,
    fetchNextPage,
    search,
    reset,
  };
};
