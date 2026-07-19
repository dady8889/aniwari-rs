import { TOKENS } from "@/services/tokens";
import { Torrent } from "@/services/nyaaService";
import { useInjection } from "brandi-react";
import { useCallback, useState } from "react";

export const useNyaaSearch = (query: string) => {
  const nyaaService = useInjection(TOKENS.nyaaService);
  const [isFetching, setIsFetching] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [error, setError] = useState<Error | undefined>();
  const [itemList, setItemList] = useState<Torrent[]>([]);

  const fetchPage = useCallback(
    async (page: number, existingItems: Torrent[]) => {
      setIsFetching(true);
      setError(undefined);
      await nyaaService.searchForAnime(query, page).fold(
        (response) => {
          setItemList([...existingItems, ...response.torrents]);
          setHasNextPage(response.next ?? false);
          setIsFetching(false);
          setCurrentPage(page);
        },
        (error) => {
          setIsFetching(false);
          setCurrentPage(0);
          setHasNextPage(false);
          setError(error);
        },
      );
    },
    [query],
  );

  const fetchNextPage = useCallback(
    () => fetchPage(currentPage + 1, itemList),
    [fetchPage, currentPage, itemList],
  );

  // restart from the first page, discarding any partially loaded results
  const retry = useCallback(() => {
    setItemList([]);
    return fetchPage(1, []);
  }, [fetchPage]);

  const reset = useCallback(() => {
    setItemList([]);
    setCurrentPage(0);
    setHasNextPage(false);
    setIsFetching(false);
    setError(undefined);
  }, []);

  return {
    isFetching,
    currentPage,
    hasNextPage,
    error,
    itemList,
    fetchNextPage,
    retry,
    reset,
  };
};
