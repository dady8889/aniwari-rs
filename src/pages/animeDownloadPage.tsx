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
  EmptyContent,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { VirtualizedTable } from "@/components/virtualizedTable";
import { useGetTorrentInfo } from "@/hooks/useGetTorrentInfo";
import { useParams, useSearch } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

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
      <EmptyContent></EmptyContent>
    </Empty>
  );
};

const AnimeDownloadPage = (): JSX.Element => {
  const { magnetUri }: { magnetUri?: string } = useSearch({
    from: "/anime/$id/download/$episode",
  });

  const { episode } = useParams({
    from: "/anime/$id/download/$episode",
  });
  const [data, setData] = useState<FileInfoRowData[]>([]);

  const { fetch, itemList, isFetching, error } = useGetTorrentInfo(magnetUri);

  useEffect(() => {
    void fetch();
  }, []);

  useEffect(() => {
    const mappedData = itemList.map((m, idx): FileInfoRowData => {
      return {
        file: m.name,
        episode: idx === 0 ? parseInt(episode) : -1,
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

  return isFetching || itemList.length == 0 ? (
    <SpinnerEmpty />
  ) : (
    <div className="flex flex-col p-5 overflow-hidden">
      <FloatingNav>
        <>
          <ReturnNavButton />
          <ConfirmNavButton />
        </>
      </FloatingNav>

      {error && (
        <div className="bg-destructive text-destructive-foreground text-center mb-5">
          {error.message}
        </div>
      )}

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
                episodes={[parseInt(episode)]}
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
