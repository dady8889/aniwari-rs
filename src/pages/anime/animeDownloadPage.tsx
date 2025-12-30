import { ConfirmNavButton } from "@/components/nav/confirmNavButton";
import { FileInfoRow, FileInfoRowData } from "@/components/fileInfoRow";
import { FloatingNav } from "@/components/nav/floatingNav";
import { ReturnNavButton } from "@/components/nav/returnNavButton";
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
import { useCallback, useEffect, useState } from "react";
import { ErrorEmpty } from "@/components/errorEmpty";
import { animeDownloadRoute } from "@/routes/anime";
import { beginDownload } from "@/lib/tauri";
import { useInjection } from "brandi-react";
import { TOKENS } from "@/services/ioc";
import { useNavigate } from "@tanstack/react-router";
import { useAnimeStore } from "@/hooks/useAnimeStore";
import { useUserStore } from "@/hooks/useUserStore";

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
  const navigate = useNavigate();
  const storeService = useInjection(TOKENS.storeService);
  const { magnetUri } = animeDownloadRoute.useSearch();
  const { animeId, episodeId } = animeDownloadRoute.useParams();
  const { animeStore } = useAnimeStore(animeId);
  const { userStore } = useUserStore();
  const [data, setData] = useState<FileInfoRowData[]>([]);
  const { fetch, itemList, isFetching, error } = useGetTorrentInfo();

  useEffect(() => {
    const vaultPath = userStore?.vaultPath;
    const animeTitle = animeStore?.title;

    if (!magnetUri || !vaultPath || !animeTitle) {
      return;
    }

    void fetch(magnetUri, vaultPath, animeId, animeTitle);
  }, [magnetUri, animeStore, animeId, userStore]);

  useEffect(() => {
    const mappedData = itemList.map((m, idx): FileInfoRowData => {
      return {
        file: m.name,
        episode: idx === 0 ? episodeId : -1,
      };
    });
    setData(mappedData);
  }, [itemList]);

  const handleRowChanged = useCallback(
    (file: string, episode: number) => {
      for (const [index, value] of data.entries()) {
        if (value.episode === episode) {
          data[index].episode = -1;
        }
      }

      const foundIndex = data.findIndex((m) => m.file === file);
      if (foundIndex >= 0) {
        data[foundIndex].episode = episode;
      }

      setData([...data]);
    },
    [data],
  );

  const handleConfirm = useCallback(async () => {
    if (!magnetUri) {
      throw new Error("Magnet URI is missing.");
    }

    const userStore = await storeService.getUserStore();
    if (!userStore) {
      throw new Error("User store not found. Restart the application.");
    }

    const animeStore = await storeService.getAnime(animeId);
    if (!animeStore) {
      throw new Error("Anime store not found. Re-add the anime to your list.");
    }

    await beginDownload(
      magnetUri,
      userStore.vaultPath,
      animeId,
      animeStore.title,
    );

    await navigate({
      to: "/anime/$animeId/watch",
      params: {
        animeId,
      },
    });
  }, [magnetUri, animeId, storeService]);

  return error ? (
    <ErrorEmpty error={error} />
  ) : isFetching || itemList.length == 0 ? (
    <SpinnerEmpty />
  ) : (
    <div className="flex flex-col pl-26 py-5 overflow-hidden">
      <FloatingNav>
        <ReturnNavButton />
        <ConfirmNavButton onClick={handleConfirm} />
      </FloatingNav>

      <VirtualizedTable
        itemHeight={32}
        itemCount={itemList.length}
        overscan={2}
        forceRows={(rows) => (isFetching ? rows + 10 : rows)}
        component={(isLoaderRow, index) => {
          if (isLoaderRow) {
            return <Skeleton className="h-8 w-full" />;
          } else {
            const fileInfo = itemList.at(index);
            return fileInfo ? (
              <FileInfoRow
                key={fileInfo.name}
                data={data}
                file={fileInfo.name}
                episodes={[episodeId]}
                onEpisodeSelected={handleRowChanged}
              />
            ) : (
              <Skeleton className="h-8 w-full" />
            );
          }
        }}
      />
    </div>
  );
};

export default AnimeDownloadPage;
