import { TorrentStatusRow } from "@/components/torrentStatusRow";
import { Skeleton } from "@/components/ui/skeleton";
import { VirtualizedTable } from "@/components/virtualizedTable";
import { useTorrentStatus } from "@/hooks/useTorrentStatus";

const DownloadsPage = () => {
  const { torrentStatus } = useTorrentStatus();

  return (
    <div className="flex flex-col p-5 overflow-hidden">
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
  );
};

export default DownloadsPage;
