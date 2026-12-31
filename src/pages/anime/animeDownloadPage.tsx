import type { JSX } from "react";
import { ConfirmNavButton } from "@/components/nav/confirmNavButton";
import { FileInfoRow } from "@/components/fileInfoRow";
import { FloatingNav } from "@/components/nav/floatingNav";
import { ReturnNavButton } from "@/components/nav/returnNavButton";
import { Page } from "@/components/page";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { VirtualizedTable } from "@/components/virtualizedTable";
import { useGetTorrentInfo } from "@/hooks/useGetTorrentInfo";
import { useGetAnime } from "@/hooks/useGetAnime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ErrorEmpty } from "@/components/errorEmpty";
import { animeDownloadRoute } from "@/routes/anime";
import { beginDownload } from "@/lib/tauri";
import { useInjection } from "brandi-react";
import { releaseIgnoredEpisodes } from "@/services/filePriority";
import { TOKENS } from "@/services/tokens";
import { useToast } from "@/hooks/useToast";
import { useAnimeStore } from "@/hooks/useAnimeStore";
import { useUserStore } from "@/hooks/useUserStore";
import { AnimeSettingStore, FileMappingStore } from "@/services/storeService";
import { useEpisodeStore } from "@/hooks/useEpisodeStore";
import { OfflineError, resolveEpisodeCount } from "@/lib/offline";

export const SpinnerEmpty = () => {
  return (
    <Empty className="w-full">
      <FloatingNav>
        <ReturnNavButton />
      </FloatingNav>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Spinner className="size-8" />
        </EmptyMedia>
        <EmptyTitle>Fetching torrent data</EmptyTitle>
        <EmptyDescription>
          Please wait while we obtain the necessary information from the Magnet
          URI.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};

const AnimeDownloadPage = (): JSX.Element => {
  const storeService = useInjection(TOKENS.storeService);
  const { toast } = useToast();
  const navigate = animeDownloadRoute.useNavigate();
  const { magnetUri, isBatch } = animeDownloadRoute.useSearch();
  const { animeId, episodeId } = animeDownloadRoute.useParams();
  const { animeStore } = useAnimeStore(animeId);
  const { userStore, offlineMode } = useUserStore();
  const { episodeStore } = useEpisodeStore(animeId, episodeId);
  const [fileMapping, setFileMapping] = useState<FileMappingStore[]>([]);
  const { fetch, itemList, isFetching, error } = useGetTorrentInfo();
  const [animeSetting, setAnimeSetting] = useState<
    AnimeSettingStore | undefined
  >();
  const { anime } = useGetAnime(animeId);

  // offline mode may not know the episode count reported by the API, so the
  // batch mapping falls back to the override or the offline default
  const batchEpisodeCount = resolveEpisodeCount({
    override: animeSetting?.episodeCountOverride,
    fetched: anime?.episodes,
    offlineMode,
  });

  useEffect(() => {
    if (!isBatch) return;
    void storeService.getAnimeSetting(animeId).then(setAnimeSetting);
  }, [isBatch, animeId]);

  const fetchTorrentInfo = () => {
    const vaultPath = userStore?.vaultPath;
    const animeTitle = animeStore?.title;
    const effectiveMagnetUri = isBatch
      ? animeSetting?.batchTorrentInfo?.magnetUri
      : magnetUri;

    // offline mode must not talk to trackers or peers either
    if (offlineMode || !effectiveMagnetUri || !vaultPath || !animeTitle) {
      return;
    }

    void fetch(effectiveMagnetUri, vaultPath, animeId, animeTitle);
  };

  useEffect(() => {
    fetchTorrentInfo();
  }, [magnetUri, animeSetting, animeStore, animeId, userStore, offlineMode]);

  useEffect(() => {
    let mappedData = itemList.map((m, idx): FileMappingStore => {
      return {
        file: m.name,
        episode:
          isBatch && idx < batchEpisodeCount
            ? idx + 1
            : idx === 0
              ? episodeId
              : -1,
        relativePath: m.path,
      };
    });

    if (episodeStore) {
      const foundFile = itemList.find(
        (m) => m.name === episodeStore.targetFile,
      );
      if (foundFile) {
        mappedData = itemList.map((m): FileMappingStore => {
          return {
            file: m.name,
            episode: m.name === foundFile.name ? episodeId : -1,
            relativePath: m.path,
          };
        });
      }
    }

    setFileMapping(mappedData);
  }, [itemList, episodeStore, isBatch, batchEpisodeCount, episodeId]);

  const handleRowChanged = useCallback(
    (file: string, episode: number) => {
      for (const [index, value] of fileMapping.entries()) {
        if (value.episode === episode) {
          fileMapping[index].episode = -1;
        }
      }

      const foundIndex = fileMapping.findIndex((m) => m.file === file);
      if (foundIndex >= 0) {
        fileMapping[foundIndex].episode = episode;
      }

      setFileMapping([...fileMapping]);
    },
    [fileMapping],
  );

  const handleConfirm = useCallback(async () => {
    const vaultPath = userStore?.vaultPath;
    const animeTitle = animeStore?.title;
    const effectiveMagnetUri = isBatch
      ? animeSetting?.batchTorrentInfo?.magnetUri
      : magnetUri;

    if (!vaultPath || !animeTitle || !effectiveMagnetUri) {
      return;
    }

    // ignored files are not downloaded at all
    const wantedPaths = fileMapping
      .filter((m) => m.episode !== undefined && m.episode !== -1)
      .map((m) => m.relativePath);
    if (wantedPaths.length === 0) {
      toast({
        title: "Nothing to download.",
        description: "Every file is ignored. Assign at least one to an episode.",
        variant: "destructive",
      });
      return;
    }

    const result = await beginDownload(
      effectiveMagnetUri,
      vaultPath,
      animeId,
      animeTitle,
      {
        wanted: itemList
          .filter((f) => wantedPaths.includes(f.path))
          .map((f) => f.index),
        file_count: itemList.length,
        skip_others: !!isBatch,
      },
    );
    if (!result.ok) {
      toast({
        title: "Could not start the download.",
        description: result.error.message,
        variant: "destructive",
      });
      return;
    }

    if (isBatch) {
      await releaseIgnoredEpisodes({
        infoHash: itemList[0].info_hash,
        wantedPaths,
        storeService,
      });

      const batchTorrentInfo = animeSetting?.batchTorrentInfo;

      for (const mapping of fileMapping) {
        if (mapping.episode !== undefined && mapping.episode !== -1) {
          let ep = await storeService.getEpisode(animeId, mapping.episode);
          if (!ep) {
            ep = {
              state: "downloading",
              malId: animeId,
              episodeId: mapping.episode,
              torrentInfo: batchTorrentInfo,
              targetFile: mapping.relativePath,
            };
          } else {
            // another download starts from the beginning
            if (ep.torrentInfo?.infoHash !== batchTorrentInfo?.infoHash) {
              ep.watchedEarly = undefined;
            }
            ep.state = "downloading";
            ep.torrentInfo = batchTorrentInfo;
            ep.targetFile = mapping.relativePath;
          }
          await storeService.setEpisode(ep);
        }
      }
    } else if (episodeId) {
      const episodeStore = await storeService.getEpisode(animeId, episodeId);
      if (episodeStore) {
        episodeStore.targetFile = fileMapping.find(
          (m) => m.episode === episodeId,
        )?.relativePath;
        episodeStore.state = "downloading";
        await storeService.setEpisode(episodeStore);
      }
    }

    await navigate({
      to: "/anime/$animeId/watch",
    });
  }, [
    magnetUri,
    animeSetting,
    animeId,
    userStore,
    animeStore,
    fileMapping,
    itemList,
    isBatch,
    toast,
  ]);

  const episodeList = useMemo<number[]>(
    () =>
      isBatch
        ? Array.from({ length: batchEpisodeCount }, (_, i) => i + 1)
        : episodeId != null
          ? [episodeId]
          : [],
    [isBatch, batchEpisodeCount, episodeId],
  );

  return offlineMode ? (
    <ErrorEmpty error={new OfflineError("Downloading")} />
  ) : error ? (
    <ErrorEmpty error={error} onRetry={fetchTorrentInfo} />
  ) : isFetching || itemList.length == 0 ? (
    <SpinnerEmpty />
  ) : (
    <Page
      nav={
        <>
          <ReturnNavButton />
          <ConfirmNavButton onClick={handleConfirm} />
        </>
      }
    >
      <VirtualizedTable
        className="flex-1"
        itemCount={itemList.length}
        overscan={2}
        forceRows={(rows) => (isFetching ? rows + 10 : rows)}
        component={(isLoaderRow, index) => {
          if (isLoaderRow) {
            return <Skeleton className="mx-4 h-6 w-full" />;
          } else {
            const fileInfo = itemList.at(index);
            return fileInfo ? (
              <FileInfoRow
                key={fileInfo.name}
                data={fileMapping}
                file={fileInfo.name}
                episodes={episodeList}
                onEpisodeSelected={handleRowChanged}
              />
            ) : (
              <Skeleton className="mx-4 h-6 w-full" />
            );
          }
        }}
      />
    </Page>
  );
};

export default AnimeDownloadPage;
