import { TOKENS } from "@/services/ioc";
import { Anime } from "@dady8889/jikan-ts";
import { useInjection } from "brandi-react";
import { useCallback, useState } from "react";

export const useSearchAnime = (animeName: string) => {
  const jikanService = useInjection(TOKENS.jikanService);
  const [isFetching, setIsFetching] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [error, setError] = useState<Error | undefined>();
  const [animeList, setAnimeList] = useState<Anime[]>([]);

  const fetchNextPage = useCallback(async () => {
    setIsFetching(true);
    setError(undefined);
    await jikanService.searchAnime(animeName, currentPage + 1).fold(
      (response) => {
        setAnimeList([...animeList, ...response.data]);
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
  }, [animeName, currentPage]);

  const reset = useCallback(() => {
    setAnimeList([]);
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
    animeList,
    fetchNextPage,
    reset,
  };
};
