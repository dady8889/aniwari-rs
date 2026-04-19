import { useOverflow } from "@/hooks/useOverflow";
import {
  cancelDownload,
  pauseTorrent,
  resumeTorrent,
  TorrentState,
} from "@/lib/tauri";
import { useCallback, useRef, useState } from "react";
import { Button } from "./ui/button";
import { Pause, Play, Trash2 } from "lucide-react";
import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";

const convertState = (status: TorrentState): string => {
  switch (status) {
    case "checking_files":
      return "Checking files";
    case "checking_resume_data":
      return "Checking resume data";
    case "downloading":
      return "Downloading";
    case "downloading_metadata":
      return "Downloading metadata";
    case "finished":
      return "Finished";
    case "seeding":
      return "Seeding";
    default:
      return "Unknown";
  }
};

export const TorrentStatusRow = ({
  title,
  progress,
  state,
  infoHash,
  paused,
  seedRatio,
  onDelete,
}: {
  title: string;
  progress: number;
  state: TorrentState;
  infoHash: string;
  paused: boolean;
  seedRatio: number;
  onDelete?: () => void;
}) => {
  const storeService = useInjection(TOKENS.storeService);
  const containerRef = useRef<HTMLDivElement>(null);
  const { isOverflowing } = useOverflow(containerRef);
  const [pendingDelete, setPendingDelete] = useState(false);

  const progressText = `${parseFloat((progress * 100.0).toFixed(1))} %`;
  const ratioText = `${seedRatio.toFixed(2)}`;

  const handleDelete = useCallback(async () => {
    const shouldDeleteFiles = state != "seeding" && state != "finished";

    if (shouldDeleteFiles) {
      const episodes = (
        await storeService.getEpisodesByInfoHash(infoHash)
      ).filter((ep) => ep.state == "downloading");
      for (const episode of episodes) {
        episode.state = "prepared";
        await storeService.setEpisode(episode);
      }
    }

    await cancelDownload(infoHash, shouldDeleteFiles);

    setPendingDelete(true);
    onDelete?.();
  }, [infoHash, storeService]);

  const handlePause = useCallback(async () => {
    await pauseTorrent(infoHash);
  }, [infoHash]);

  const handleResume = useCallback(async () => {
    await resumeTorrent(infoHash);
  }, [infoHash]);

  const stateString = paused
    ? "Paused"
    : pendingDelete
      ? "Deleting"
      : convertState(state);

  return (
    <div className="flex w-full items-center gap-2 px-4 rounded-sm hover:bg-secondary-foreground/15">
      <div
        ref={containerRef}
        className="flex-1 overflow-hidden whitespace-nowrap"
      >
        <span className={isOverflowing ? "hover:marquee" : ""}>{title}</span>
      </div>
      <div className="flex items-center text-center">
        <p className="min-w-15">
          {state == "seeding" ? ratioText : progressText}
        </p>
      </div>
      <div className="flex items-center text-center">
        <p className="min-w-20">{stateString}</p>
      </div>
      <div className="flex mr-1 bg-secondary rounded-md gap-1">
        <Button
          size={"sm"}
          variant="secondary"
          onClick={handleDelete}
          disabled={pendingDelete}
        >
          <Trash2 />
        </Button>
        {paused ? (
          <Button
            size={"sm"}
            variant="secondary"
            onClick={handleResume}
            disabled={pendingDelete}
          >
            <Play />
          </Button>
        ) : (
          <Button
            size={"sm"}
            variant="secondary"
            onClick={handlePause}
            disabled={pendingDelete}
          >
            <Pause />
          </Button>
        )}
      </div>
    </div>
  );
};
