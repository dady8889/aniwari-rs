import { TOKENS } from "@/services/tokens";
import { Torrent } from "@/services/nyaaService";
import { useInjection } from "brandi-react";
import { useCallback, useRef, useState } from "react";

export const useNyaaSearch = (query: string) => {
  const nyaaService = useInjection(TOKENS.nyaaService);
  const [isFetching, setIsFetching] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [error, setError] = useState<Error | undefined>();
  const [itemList, setItemList] = useState<Torrent[]>([]);

  // a rate limited search can take a while, so its outcome must not replace
  // the results of a search started later
  const latestRequest = useRef(0);

  const fetchPage = useCallback(
    async (page: number, existingItems: Torrent[]) => {
      const request = ++latestRequest.current;
      setIsFetching(true);
      setError(undefined);
      await nyaaService.searchForAnime(query, page).fold(
        (response) => {
          if (request !== latestRequest.current) return;
          setItemList([...existingItems, ...response.torrents]);
          setHasNextPage(response.next ?? false);
          setIsFetching(false);
          setCurrentPage(page);
        },
        (error) => {
          if (request !== latestRequest.current) return;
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
    latestRequest.current++;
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
