import { useToast } from "@/hooks/useToast";
import { openAnime, streamAnime } from "@/lib/tauri";
import { playEpisode } from "@/services/playEpisode";
import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { useCallback } from "react";

/**
 * Plays an Episode of the anime. Resolves to whether the player was opened; if
 * not, the user is told why.
 */
export const usePlayEpisode = (malId: number) => {
  const storeService = useInjection(TOKENS.storeService);
  const { toast } = useToast();

  return useCallback(
    async (episodeId: number): Promise<boolean> => {
      const result = await playEpisode({
        malId,
        episodeId,
        storeService,
        open: openAnime,
        stream: streamAnime,
      });
      if (!result.ok) {
        toast({
          title: "Could not play the episode.",
          description: result.error.message,
          variant: "destructive",
          // the message may tell what to do about it
          duration: 20_000,
        });
      }
      return result.ok;
    },
    [malId, storeService, toast],
  );
};
