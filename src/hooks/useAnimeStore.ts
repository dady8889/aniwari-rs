import { TOKENS } from "@/services/tokens";
import { AnimeListStore } from "@/services/storeService";
import { useInjection } from "brandi-react";
import { useEffect, useState } from "react";

export const useAnimeStore = (animeId: number) => {
  const storeService = useInjection(TOKENS.storeService);
  const [animeStore, setAnimeStore] = useState<AnimeListStore | undefined>();
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    void storeService.getAnime(animeId).then((anime) => {
      setAnimeStore(anime);
      setIsLoaded(true);
    });
  }, [storeService]);

  return {
    animeStore,
    /** Tells a store that is not read yet from an anime that is not in it. */
    isLoaded,
  };
};
