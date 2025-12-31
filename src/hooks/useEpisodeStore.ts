import { TOKENS } from "@/services/ioc";
import { EpisodeStore } from "@/services/storeService";
import { useInjection } from "brandi-react";
import { useEffect, useState } from "react";

export const useEpisodeStore = (animeId: number, episodeId: number) => {
  const storeService = useInjection(TOKENS.storeService);
  const [episodeStore, setEpisodeStore] = useState<EpisodeStore | undefined>();

  useEffect(() => {
    void storeService.getEpisode(animeId, episodeId).then(setEpisodeStore);
  }, [storeService]);

  return {
    episodeStore,
  };
};
