import { TorrentStatusRow } from "@/components/torrentStatusRow";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { VirtualizedTable } from "@/components/virtualizedTable";
import { useTorrentStatus } from "@/hooks/useTorrentStatus";
import { Coffee } from "lucide-react";

const DownloadsPage = () => {
  const { torrentStatus } = useTorrentStatus();

  return (
    <>
      {torrentStatus.length === 0 ? (
        <Empty className="flex-1">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Coffee className="size-8" />
            </EmptyMedia>
            <EmptyTitle>No active downloads</EmptyTitle>
            <EmptyDescription>
              Nothing is downloading right now. Head over to your watchlist to
              start downloading anime.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="flex flex-col p-2 overflow-hidden">
          <VirtualizedTable
            className="flex-1"
            itemHeight={32}
            itemCount={torrentStatus.length}
            overscan={2}
            component={(_, index) => {
              const torrent = torrentStatus.at(index);
              return torrent ? (
                <TorrentStatusRow
                  key={torrent.info_hash}
                  title={torrent.name}
                  progress={torrent.progress}
                  state={torrent.state}
                  infoHash={torrent.info_hash}
                  paused={torrent.paused}
                  seedRatio={torrent.seed_ratio}
                />
              ) : (
                <Skeleton className="h-8 w-full" />
              );
            }}
          />
        </div>
      )}
    </>
  );
};

export default DownloadsPage;
