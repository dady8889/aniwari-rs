import { TorrentStatusRow } from "@/components/torrentStatusRow";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { useTorrentStatus } from "@/hooks/useTorrentStatus";
import { useUserStore } from "@/hooks/useUserStore";
import { Coffee, WifiOff } from "lucide-react";

const DownloadsPage = () => {
  const { torrentStatus } = useTorrentStatus();
  const { offlineMode } = useUserStore();

  return (
    <>
      {offlineMode && (
        <div className="flex items-center gap-2 m-2 p-2 rounded-md border text-sm text-muted-foreground">
          <WifiOff className="size-4 shrink-0" />
          Torrenting is stopped while offline mode is enabled. Downloaded
          episodes stay playable.
        </div>
      )}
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
        <div className="flex flex-col p-2 overflow-hidden flex-1">
          <ScrollArea className="h-full">
            <div className="flex flex-col">
              {torrentStatus.map((torrent) => (
                <TorrentStatusRow
                  key={torrent.info_hash}
                  title={torrent.name}
                  progress={torrent.progress}
                  state={torrent.state}
                  infoHash={torrent.info_hash}
                  paused={torrent.paused}
                  seedRatio={torrent.seed_ratio}
                  fileProgress={torrent.file_progress}
                />
              ))}
            </div>
            <ScrollBar orientation="vertical" />
          </ScrollArea>
        </div>
      )}
    </>
  );
};

export default DownloadsPage;
