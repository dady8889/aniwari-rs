import { TOKENS } from "@/services/tokens";
import { EpisodeStore } from "@/services/storeService";
import { useInjection } from "brandi-react";
import { useEffect, useState } from "react";

export const useEpisodeStore = (animeId?: number, episodeId?: number) => {
  const storeService = useInjection(TOKENS.storeService);
  const [episodeStore, setEpisodeStore] = useState<EpisodeStore | undefined>();

  if (!animeId || !episodeId) {
    return {
      episodeStore,
    };
  }

  useEffect(() => {
    void storeService.getEpisode(animeId, episodeId).then(setEpisodeStore);
  }, [storeService]);

  return {
    episodeStore,
  };
};
