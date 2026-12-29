import { toWatchlistEntry } from "@/lib/utils";
import type { AnimeInfo } from "@/services/anime/types";
import { TOKENS } from "@/services/tokens";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useInjection } from "brandi-react";
import { useCallback, useMemo } from "react";

const QUERY_KEY = ["watchlistIds"] as const;

/** Tells which anime are in the watchlist, and adds others to it. */
export const useWatchlist = () => {
  const storeService = useInjection(TOKENS.storeService);
  const queryClient = useQueryClient();

  const { data: malIds } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () =>
      (await storeService.getAnimeList()).map((anime) => anime.malId),
    // other pages change the watchlist too, so it is read whenever a page opens
    staleTime: 0,
  });

  /** MAL ids of all anime in the watchlist, including the hidden ones. */
  const watchlistIds: ReadonlySet<number> = useMemo(
    () => new Set(malIds),
    [malIds],
  );

  const addToWatchlist = useCallback(
    async (anime: AnimeInfo) => {
      await storeService.addAnimeToList(toWatchlistEntry(anime));
      await queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
    [storeService, queryClient],
  );

  return { watchlistIds, addToWatchlist };
};
