import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { useQuery } from "@tanstack/react-query";

export const useWatchedCount = (malId: number) => {
  const storeService = useInjection(TOKENS.storeService);

  const { data: watchedCount } = useQuery({
    queryKey: ["watchedCount", malId],
    queryFn: async () => {
      const episodes = await storeService.getAnimeEpisodes(malId);
      return episodes.filter((ep) => !!ep.whenFinished).length;
    },
    enabled: malId > 0,
    // other pages mark episodes as watched, so it is read whenever a page opens
    staleTime: 0,
  });

  return { watchedCount: watchedCount ?? 0 };
};
