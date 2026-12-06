import { useTvMode } from "@/contexts/tvModeContext";
import { EpisodeCard } from "@/components/episodeCard";
import { ErrorEmpty } from "@/components/errorEmpty";
import { FloatingNav } from "@/components/nav/floatingNav";
import { ReturnNavButton } from "@/components/nav/returnNavButton";
import { VirtualizedGrid } from "@/components/virtualizedGrid";
import { useGetAnime } from "@/hooks/useGetAnime";
import { useGetEpisodes } from "@/hooks/useGetEpisodes";
import { animeDetailWatchRoute } from "@/routes/anime";
import { TOKENS } from "@/services/tokens";
import {
  AnimeSettingStore,
  EpisodeState,
  EpisodeStore,
} from "@/services/storeService";
import { useInjection } from "brandi-react";
import { useCallback, useEffect, useState } from "react";
import { cancelDownload, checkEpisodeFile, openAnime, removeTorrentData } from "@/lib/tauri";
import { useTorrentStatus } from "@/hooks/useTorrentStatus";
import { useToast } from "@/hooks/useToast";
import { useUserStore } from "@/hooks/useUserStore";
import { resolveEpisodeCount } from "@/lib/offline";
import { cancelTorrentDownload } from "@/services/torrentCancel";
import { parseSearchString } from "@/lib/searchString";

interface Episode {
  id: number;
  title_en?: string;
  episodeStore?: EpisodeStore;
}

const AnimeWatchDetailPage = () => {
  const { cardHeight, cardWidth } = useTvMode();
  const storeService = useInjection(TOKENS.storeService);
  const torrentService = useInjection(TOKENS.torrentService);
  const malService = useInjection(TOKENS.malService);
  const { toast } = useToast();
  const { animeId } = animeDetailWatchRoute.useParams();
  const navigate = animeDetailWatchRoute.useNavigate();
  const { torrentStatus } = useTorrentStatus();
  const { offlineMode } = useUserStore();
  const [actualEpisodeList, setActualEpisodeList] = useState<Episode[]>([]);
  const [animeSetting, setAnimeSetting] = useState<AnimeSettingStore>({
    malId: animeId,
    mappingType: "single",
  });

  useEffect(() => {
    // check whether the state of torrent downloads haven't changed
    const unsubscribe = torrentService.subscribe(async () => {
      const currentStates = actualEpisodeList.map((ep) => ({
        id: ep.id,
        state: ep.episodeStore?.state,
      }));
      const nextStates = (await storeService.getAnimeEpisodes(animeId)).map(
        (ep) => ({ id: ep.episodeId, state: ep.state }),
      );
      const changedStates: { id: number; state?: EpisodeState }[] = [];
      for (const currentState of currentStates) {
        const nextState = nextStates.find((e) => e.id === currentState.id);
        if (nextState && currentState.state !== nextState?.state) {
          changedStates.push(nextState);
        }
      }

      if (changedStates.length > 0) {
        for (const nextState of changedStates) {
          const actualEpisodeIndex = actualEpisodeList.findIndex(
            (ep) => ep.id === nextState?.id,
          );
          if (actualEpisodeIndex >= 0) {
            const episodeStore = await storeService.getEpisode(
              animeId,
              nextState.id,
            );
            actualEpisodeList[actualEpisodeIndex].episodeStore = episodeStore;
            setActualEpisodeList([...actualEpisodeList]);
          }
        }
      }
    });
    return () => {
      unsubscribe();
    };
  }, [torrentService, actualEpisodeList, setActualEpisodeList]);

  const { anime, error: animeError } = useGetAnime(animeId);
  const {
    itemList: episodeList,
    error: episodeError,
    fetchNextPage: fetchEpisodes,
    hasNextPage: hasMoreEpisodes,
    isFetching: isFetchingEpisodes,
  } = useGetEpisodes(animeId);

  // stop paginating once the overridden episode count is reached
  const hasMoreEpisodesToShow =
    hasMoreEpisodes &&
    (animeSetting.episodeCountOverride === undefined ||
      episodeList.length < animeSetting.episodeCountOverride);

  const handleCancelDownload = useCallback(
    async (infoHash?: string) => {
      if (!infoHash) {
        return;
      }

      // same policy as the torrent status row, but scoped to one Episode:
      // a Batch torrent keeps the other Episodes' files
      const result = await cancelTorrentDownload({
        infoHash,
        torrent: torrentStatus.find((t) => t.info_hash === infoHash),
        scope: "episode",
        storeService,
        cancelDownload,
      });
      if (!result.ok) {
        toast({
          title: "Could not cancel the download.",
          description: result.error.message,
          variant: "destructive",
        });
        return;
      }

      const updatedList = [...actualEpisodeList];
      for (const ep of result.value) {
        const idx = updatedList.findIndex((e) => e.id === ep.episodeId);
        if (idx >= 0) {
          updatedList[idx].episodeStore = ep;
        }
      }
      setActualEpisodeList(updatedList);
    },
    [actualEpisodeList, storeService, setActualEpisodeList, torrentStatus, toast],
  );

  // best-effort MAL sync; failures must not block the local state change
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

  const handleMarkWatched = useCallback(
    async (episodeId: number) => {
      const episodeStore = (await storeService.getEpisode(
        animeId,
        episodeId,
      )) ?? {
        state: "unset" as EpisodeState,
        malId: animeId,
        episodeId,
      };

      episodeStore.state = "watched";
      episodeStore.whenFinished = new Date();
      await storeService.setEpisode(episodeStore);

      const actualEpisodeIndex = actualEpisodeList.findIndex(
        (ep) => ep.id === episodeId,
      );
      if (actualEpisodeIndex >= 0) {
        actualEpisodeList[actualEpisodeIndex].episodeStore = episodeStore;
        setActualEpisodeList([...actualEpisodeList]);
      }

      void updateMal();
    },
    [storeService, animeId, actualEpisodeList, setActualEpisodeList, updateMal],
  );

  const handleDeleteEpisode = useCallback(
    async (animeId: number, episodeId: number, infoHash?: string) => {
      const vaultPath = (await storeService.getUserStore())?.vaultPath;
      const episodeStore = await storeService.getEpisode(animeId, episodeId);
      const animeStore = await storeService.getAnime(animeId);

      // episodes marked as watched by hand have no downloaded file;
      // deleting them just clears the watched mark
      if (episodeStore && !infoHash && !episodeStore.targetFile) {
        episodeStore.state = "unset";
        episodeStore.whenFinished = undefined;
        await storeService.setEpisode(episodeStore);

        const actualEpisodeIndex = actualEpisodeList.findIndex(
          (ep) => ep.id === episodeId,
        );
        if (actualEpisodeIndex >= 0) {
          actualEpisodeList[actualEpisodeIndex].episodeStore = episodeStore;
          setActualEpisodeList([...actualEpisodeList]);
        }

        void updateMal();
        return;
      }

      if (
        !vaultPath ||
        !infoHash ||
        !animeStore ||
        !episodeStore ||
        !episodeStore.targetFile
      ) {
        throw new Error("Invalid arguments for episode delete.");
      }

      await removeTorrentData(
        infoHash,
        vaultPath,
        animeId,
        animeStore.title,
        episodeStore.targetFile,
      );

      episodeStore.state = "prepared";
      await storeService.setEpisode(episodeStore);

      const actualEpisodeIndex = actualEpisodeList.findIndex(
        (ep) => ep.id === episodeId,
      );
      if (actualEpisodeIndex >= 0) {
        actualEpisodeList[actualEpisodeIndex].episodeStore = episodeStore;
        setActualEpisodeList([...actualEpisodeList]);
      }
    },
    [storeService, actualEpisodeList, setActualEpisodeList, updateMal],
  );

  const handlePlayEpisode = useCallback(
    async (animeId: number, episodeId: number) => {
      const vaultPath = (await storeService.getUserStore())?.vaultPath;
      const episodeStore = await storeService.getEpisode(animeId, episodeId);
      const animeStore = await storeService.getAnime(animeId);

      if (
        !vaultPath ||
        !animeStore ||
        !episodeStore ||
        !episodeStore.targetFile
      ) {
        throw new Error("Invalid arguments for anime open.");
      }

      await openAnime(
        vaultPath,
        animeId,
        animeStore.title,
        episodeStore.targetFile,
      );

      await navigate({
        to: "/anime/$animeId/watch/$episodeId",
        params: {
          episodeId: episodeId,
        },
      });
    },
    [],
  );

  useEffect(() => {
    void storeService.getAnimeSetting(animeId).then((x) => {
      if (x) {
        setAnimeSetting(x);
      }
    });
  }, [animeId]);

  useEffect(() => {
    const animeEpisodeList = episodeList
      .slice(0, animeSetting.episodeCountOverride ?? episodeList.length)
      .map(
        (ep, idx): Episode => ({
          id: idx + 1,
          title_en: ep.title,
        }),
      );
    const episodesFetchCount = animeEpisodeList.length;

    void storeService.getAnimeEpisodes(animeId).then(async (storedEpisodes) => {
      // offline mode may know neither the fetched nor the overridden count,
      // so the list falls back to the episodes stored locally
      const animeEpisodeCount = resolveEpisodeCount({
        override: animeSetting.episodeCountOverride,
        fetched: anime?.episodes,
        stored: storedEpisodes.reduce(
          (max, ep) => Math.max(max, ep.episodeId),
          0,
        ),
        offlineMode,
      });

      for (let i = episodesFetchCount + 1; i <= animeEpisodeCount; i++) {
        animeEpisodeList.push({
          id: i,
        });
      }

      const vaultPath = (await storeService.getUserStore())?.vaultPath;
      const animeStore = await storeService.getAnime(animeId);

      const allDataList = animeEpisodeList.map((ep) => {
        return {
          ...ep,
          episodeStore: storedEpisodes.find(
            (storedEp) => storedEp.episodeId === ep.id,
          ),
        };
      });

      if (vaultPath && animeStore) {
        for (const ep of allDataList) {
          if (
            ep.episodeStore?.targetFile &&
            (ep.episodeStore.state === "watched" ||
              ep.episodeStore.state === "pending")
          ) {
            const exists = await checkEpisodeFile(
              vaultPath,
              animeId,
              animeStore.title,
              ep.episodeStore.targetFile,
            );
            if (!exists) {
              ep.episodeStore.state = "prepared";
              await storeService.setEpisode(ep.episodeStore);
            }
          }
        }
      }

      setActualEpisodeList(allDataList);
    });
  }, [anime, episodeList, animeSetting, offlineMode]);

  return animeError || episodeError ? (
    <ErrorEmpty errors={[animeError, episodeError]} />
  ) : (
    <div className="flex flex-col p-5 overflow-hidden">
      <FloatingNav>
        <ReturnNavButton
          onClick={async () => {
            await navigate({
              to: "/watchlist",
            });
          }}
        />
      </FloatingNav>

      <VirtualizedGrid
        itemCount={actualEpisodeList.length}
        itemHeight={cardHeight}
        itemWidth={cardWidth}
        overscan={2}
        forceRows={(rows) =>
          isFetchingEpisodes ? rows + 3 : hasMoreEpisodesToShow ? rows + 1 : rows
        }
        loader={() => {
          if (hasMoreEpisodesToShow && !isFetchingEpisodes) {
            void fetchEpisodes();
          }
        }}
        component={(isLoaderRow, itemIndex) => {
          if (isLoaderRow) {
            return <EpisodeCard malId={animeId} state="unset" />;
          } else {
            const episode = actualEpisodeList.at(itemIndex);
            const episodeInfoHash = episode?.episodeStore?.torrentInfo?.infoHash;
            const episodeTargetFile = episode?.episodeStore?.targetFile;
            const torrent = episodeInfoHash
              ? torrentStatus.find(t => t.info_hash === episodeInfoHash)
              : undefined;
            const episodeProgress = torrent
              ? torrent.file_progress.find(f => f.path === episodeTargetFile)?.progress ?? torrent.progress
              : undefined;
            return episode ? (
              <EpisodeCard
                key={episode.id}
                watched={episode.episodeStore?.whenFinished !== undefined}
                progress={episode.episodeStore?.state === "downloading" ? episodeProgress : undefined}
                onCancel={() =>
                  handleCancelDownload(
                    episode.episodeStore?.torrentInfo?.infoHash,
                  )
                }
                onDelete={() =>
                  handleDeleteEpisode(
                    animeId,
                    episode.id,
                    episode.episodeStore?.torrentInfo?.infoHash,
                  )
                }
                onPlay={
                  episode.episodeStore?.targetFile
                    ? () => handlePlayEpisode(animeId, episode.id)
                    : undefined
                }
                onMarkWatched={() => handleMarkWatched(episode.id)}
                state={episode.episodeStore?.state ?? "unset"}
                malId={animeId}
                episode={episode.id}
                title={episode.title_en}
                searchText={
                  animeSetting.searchString &&
                  parseSearchString(
                    animeSetting.searchString,
                    episode.id,
                  )
                }
                imageUrl={anime?.imageUrl}
                magnetUri={episode.episodeStore?.torrentInfo?.magnetUri}
              />
            ) : (
              <EpisodeCard
                malId={animeId}
                state="unset"
                className="invisible"
              />
            );
          }
        }}
      />
    </div>
  );
};

export default AnimeWatchDetailPage;
