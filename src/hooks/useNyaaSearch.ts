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

  const fetchNextPage = useCallback(async () => {
    setIsFetching(true);
    setError(undefined);
    await nyaaService.searchForAnime(query, currentPage + 1).fold(
      (response) => {
        setItemList([...itemList, ...response.torrents]);
        setHasNextPage(response.next ?? false);
        setIsFetching(false);
        setCurrentPage(currentPage + 1);
      },
      (error) => {
        setIsFetching(false);
        setCurrentPage(0);
        setHasNextPage(false);
        setError(error);
      },
    );
  }, [currentPage, query]);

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
    reset,
  };
};
