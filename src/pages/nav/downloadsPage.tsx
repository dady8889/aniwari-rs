import { ClearNavButton } from "@/components/nav/clearNavButton";
import { FloatingNav } from "@/components/nav/floatingNav";
import { PauseNavButton } from "@/components/nav/pauseNavButton";
import { TorrentStatusRow } from "@/components/torrentStatusRow";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/useToast";
import { useTorrentStatus } from "@/hooks/useTorrentStatus";
import { useUserStore } from "@/hooks/useUserStore";
import { cancelDownload, pauseTorrent, resumeTorrent } from "@/lib/tauri";
import { TOKENS } from "@/services/tokens";
import { clearDownloadedTorrents, isDownloaded } from "@/services/torrentCancel";
import { useInjection } from "brandi-react";
import { Coffee, WifiOff } from "lucide-react";
import { useCallback, useState } from "react";

const DownloadsPage = () => {
  const storeService = useInjection(TOKENS.storeService);
  const { toast } = useToast();
  const { torrentStatus: reportedTorrents } = useTorrentStatus();
  const { offlineMode } = useUserStore();
  const [isClearing, setIsClearing] = useState(false);
  const [isPausing, setIsPausing] = useState(false);
  // the session reports its torrents once a second, so the cleared ones are
  // hidden until the next report
  const [cleared, setCleared] = useState<string[]>([]);

  const torrentStatus = reportedTorrents.filter(
    (torrent) => !(cleared.includes(torrent.info_hash) && isDownloaded(torrent)),
  );

  const isAllPaused = torrentStatus.every((torrent) => torrent.paused);

  const handlePauseAll = useCallback(async () => {
    setIsPausing(true);
    // a torrent waiting in the queue is reported as paused as well, so all of
    // them are paused, otherwise the queue would start the next one
    const results = await Promise.all(
      torrentStatus.map(async ({ info_hash }) =>
        isAllPaused ? resumeTorrent(info_hash) : pauseTorrent(info_hash),
      ),
    );
    setIsPausing(false);

    const errors = results.flatMap((r) => (r.ok ? [] : [r.error]));
    if (errors.length > 0) {
      toast({
        title: `Could not ${isAllPaused ? "resume" : "pause"} ${errors.length} of the torrents.`,
        description: errors[0].message,
        variant: "destructive",
      });
    }
  }, [torrentStatus, isAllPaused, toast]);

  const handleClear = useCallback(async () => {
    setIsClearing(true);
    try {
      const result = await clearDownloadedTorrents({
        torrents: torrentStatus,
        storeService,
        cancelDownload,
      });
      setCleared((prev) => [...prev, ...result.cleared]);

      if (result.errors.length > 0) {
        toast({
          title: `Could not clear ${result.errors.length} of the completed downloads.`,
          description: result.errors[0].message,
          variant: "destructive",
        });
      } else {
        toast({
          title: `Cleared ${result.cleared.length} completed download(s).`,
          description: "The downloaded files were kept.",
        });
      }
    } catch (e) {
      console.error(e);
      toast({
        title: "Could not clear the completed downloads.",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setIsClearing(false);
    }
  }, [torrentStatus, storeService, toast]);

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
        <div className="animate-appear flex flex-col p-2 pr-5 overflow-hidden flex-1">
          <FloatingNav>
            <PauseNavButton
              paused={isAllPaused}
              title={isAllPaused ? "Resume all torrents" : "Pause all torrents"}
              onClick={handlePauseAll}
              disabled={isPausing}
            />
            <ClearNavButton
              title="Clear completed downloads (keeps the files)"
              onClick={handleClear}
              disabled={isClearing || !torrentStatus.some(isDownloaded)}
            />
          </FloatingNav>
          <ScrollArea gutter className="h-full">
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
