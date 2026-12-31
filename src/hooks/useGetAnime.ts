import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { useQuery } from "@tanstack/react-query";
import { useUserStore } from "@/hooks/useUserStore";
import type { AnimeInfo } from "@/services/anime/types";

export const useGetAnime = (id: number) => {
  const animeService = useInjection(TOKENS.animeService);
  const cacheService = useInjection(TOKENS.cacheService);
  const { userStore, isLoaded, offlineMode } = useUserStore();
  const provider = userStore?.apiProvider ?? "jikan";

  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["anime", provider, id],
    queryFn: () => {
      const key = ["anime", provider, id];
      // offline mode serves a cached entry of any age and never fetches;
      // null tells the caller that nothing is cached for this anime
      if (offlineMode) {
        return cacheService.get<AnimeInfo>(key) ?? null;
      }
      return cacheService.fetch(key, () => animeService.getAnimeById(id));
    },
    // shown until fresh data arrives, so that known anime need no loading state
    placeholderData: () =>
      cacheService.get<AnimeInfo>(["anime", provider, id]),
    enabled: id > 0 && isLoaded,
  });

  return {
    isFetching,
    error: error ?? undefined,
    anime: data ?? undefined,
    retry: () => void refetch(),
    /** True once offline mode established that nothing is cached for this id. */
    offlineCacheMiss: data === null,
  };
};
