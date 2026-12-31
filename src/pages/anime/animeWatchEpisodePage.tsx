import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { useAnimeStore } from "@/hooks/useAnimeStore";
import { usePlayEpisode } from "@/hooks/usePlayEpisode";
import { useToast } from "@/hooks/useToast";
import { useTorrentStatus } from "@/hooks/useTorrentStatus";
import { useUserStore } from "@/hooks/useUserStore";
import { animeWatchEpisodeRoute } from "@/routes/anime";
import { canPlay } from "@/services/playEpisode";
import { EpisodeStore, finishWatching } from "@/services/storeService";
import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { Tv, RotateCcw, SkipForward } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

const AnimeWatchEpisodePage = () => {
  const storeService = useInjection(TOKENS.storeService);
  const torrentService = useInjection(TOKENS.torrentService);
  const malService = useInjection(TOKENS.malService);
  const { toast } = useToast();
  const { animeId, episodeId } = animeWatchEpisodeRoute.useParams();
  const navigate = animeWatchEpisodeRoute.useNavigate();
  const { animeStore } = useAnimeStore(animeId);
  const { torrentStatus } = useTorrentStatus();
  const { offlineMode } = useUserStore();
  const play = usePlayEpisode(animeId);
  const [nextEpisodeStore, setNextEpisodeStore] = useState<
    EpisodeStore | undefined
  >();

  useEffect(() => {
    let isStale = false;

    const loadNextEpisode = async () => {
      const episode = await storeService.getEpisode(animeId, episodeId + 1);
      if (!isStale) setNextEpisodeStore(episode);
    };

    void loadNextEpisode();
    // the next episode can finish downloading while this one is being watched
    const unsubscribe = torrentService.onDownloadsFinished(
      () => void loadNextEpisode(),
    );

    return () => {
      isStale = true;
      unsubscribe();
    };
  }, [storeService, torrentService, animeId, episodeId]);

  const isNextEpisodeAvailable = canPlay(
    nextEpisodeStore,
    torrentStatus,
    offlineMode,
  );

  // best-effort MAL sync; failures must not block the watch flow
  const updateMal = useCallback(async () => {
    try {
      const result = await malService.updateAnime(animeId);
      if (result !== undefined) {
        toast({
          title: !result.updated
            ? `MyAnimeList entry is already at ${result.watchedCount} episodes, left unchanged.`
            : result.completed
              ? `Updated MyAnimeList entry to ${result.watchedCount} episodes and marked it as completed.`
              : `Updated MyAnimeList entry to ${result.watchedCount} episodes.`,
        });
      }
    } catch (e) {
      console.error(e);
      toast({
        title: "Could not update the anime on MyAnimeList.",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    }
  }, [malService, animeId, toast]);

  const handleFinish = useCallback(async () => {
    await storeService.updateEpisode(animeId, episodeId, finishWatching);

    void updateMal();

    await navigate({
      to: "/anime/$animeId/watch",
    });
  }, [storeService, animeId, episodeId, navigate, updateMal]);

  const handleCancel = useCallback(async () => {
    await navigate({
      to: "/anime/$animeId/watch",
    });
  }, [navigate]);

  const handleNextEpisode = useCallback(async () => {
    if (!(await play(episodeId + 1))) return;

    await storeService.updateEpisode(animeId, episodeId, finishWatching);

    void updateMal();

    await navigate({
      to: "/anime/$animeId/watch/$episodeId",
      params: {
        episodeId: episodeId + 1,
      },
    });
  }, [play, storeService, animeId, episodeId, navigate, updateMal]);

  return (
    <Empty className="w-full">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Tv className="size-8" />
        </EmptyMedia>
        <EmptyTitle>
          You are currently watching {animeStore?.title} Episode {episodeId}
        </EmptyTitle>
        <EmptyDescription>
          When you have finished, click below to save your progress and return
          to your watchlist.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <div className="flex gap-2">
          <Button className="cursor-pointer" onClick={handleFinish}>
            Finish
          </Button>
          <Button
            className="cursor-pointer"
            variant="outline"
            disabled={!isNextEpisodeAvailable}
            onClick={handleNextEpisode}
          >
            <SkipForward />
            Next episode
          </Button>
          <Button
            className="cursor-pointer"
            variant="outline"
            onClick={() => play(episodeId)}
          >
            <RotateCcw />
            Start again
          </Button>
          <Button
            className="cursor-pointer"
            variant="outline"
            onClick={handleCancel}
          >
            Cancel
          </Button>
        </div>
      </EmptyContent>
    </Empty>
  );
};

export default AnimeWatchEpisodePage;
