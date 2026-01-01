import { TorrentStatusRow } from "@/components/torrentStatusRow";
import { Skeleton } from "@/components/ui/skeleton";
import { VirtualizedTable } from "@/components/virtualizedTable";
import { useTorrentStatus } from "@/hooks/useTorrentStatus";
import { useCallback } from "react";

const DownloadsPage = () => {
  const { torrentStatus, setTorrentStatus } = useTorrentStatus();

  const handleDelete = useCallback(
    (infoHash: string) => {
      // optimistic update
      setTorrentStatus([
        ...torrentStatus.filter((e) => e.info_hash !== infoHash),
      ]);
    },
    [torrentStatus, setTorrentStatus],
  );

  return (
    <div className="flex flex-col p-5 overflow-hidden">
      <VirtualizedTable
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
              onDelete={() => handleDelete(torrent.info_hash)}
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
