import { TOKENS } from "@/services/tokens";
import { Anime } from "@tutkli/jikan-ts";
import { useInjection } from "brandi-react";
import { useCallback, useState } from "react";

export const useGetAnime = (id: number) => {
  const jikanService = useInjection(TOKENS.jikanService);
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<Error | undefined>();
  const [anime, setAnime] = useState<Anime | undefined>();

  const fetch = useCallback(async () => {
    setIsFetching(true);
    setError(undefined);
    await jikanService.getAnimeById(id).fold(
      (response) => {
        setAnime(response.data);
        setIsFetching(false);
      },
      (error) => {
        setIsFetching(false);
        setError(error);
      }
    );
  }, [id]);

  return {
    isFetching,
    error,
    anime,
    fetch
  };
};
