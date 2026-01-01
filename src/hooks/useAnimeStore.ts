import { TOKENS } from "@/services/tokens";
import { AnimeListStore } from "@/services/storeService";
import { useInjection } from "brandi-react";
import { useEffect, useState } from "react";

export const useAnimeStore = (animeId: number) => {
  const storeService = useInjection(TOKENS.storeService);
  const [animeStore, setAnimeStore] = useState<AnimeListStore | undefined>();

  useEffect(() => {
    void storeService.getAnime(animeId).then(setAnimeStore);
  }, [storeService]);

  return {
    animeStore,
  };
};
