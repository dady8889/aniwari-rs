import { JikanResponse } from "@dady8889/jikan-ts";
import { useCallback, useState } from "react";
import { AsyncResult } from "typescript-result";

export const useFetchPaginated = <
  Item,
  Response extends JikanResponse<Item[]>,
  FetchParams extends unknown[],
  Err extends Error,
>(
  fetch: (page: number, ...args: FetchParams) => AsyncResult<Response, Err>
) => {
  const [isFetching, setIsFetching] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [error, setError] = useState<Err | undefined>();
  const [itemList, setItemList] = useState<Item[]>([]);

  const fetchNextPage = useCallback(
    async (...args: FetchParams) => {
      setIsFetching(true);
      setError(undefined);
      await fetch(currentPage + 1, ...args).fold(
        (response) => {
          setItemList([...itemList, ...response.data]);
          setHasNextPage(response.pagination?.has_next_page ?? false);
          setIsFetching(false);
          setCurrentPage(currentPage + 1);
        },
        (error) => {
          setIsFetching(false);
          setCurrentPage(0);
          setHasNextPage(false);
          setError(error);
        }
      );
    },
    [currentPage]
  );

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
