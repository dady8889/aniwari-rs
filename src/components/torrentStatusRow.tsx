import { useOverflow } from "@/hooks/useOverflow";
import {
  cancelDownload,
  FileProgressEvent,
  pauseTorrent,
  resumeTorrent,
  TorrentState,
} from "@/lib/tauri";
import { useCallback, useRef, useState } from "react";
import { Button } from "./ui/button";
import { ChevronDown, ChevronRight, Pause, Play, Trash2 } from "lucide-react";
import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { Progress } from "./ui/progress";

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
  fileProgress,
  onDelete,
}: {
  title: string;
  progress: number;
  state: TorrentState;
  infoHash: string;
  paused: boolean;
  seedRatio: number;
  fileProgress: FileProgressEvent[];
  onDelete?: () => void;
}) => {
  const storeService = useInjection(TOKENS.storeService);
  const containerRef = useRef<HTMLDivElement>(null);
  const { isOverflowing } = useOverflow(containerRef);
  const [pendingDelete, setPendingDelete] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const progressText = `${parseFloat((progress * 100.0).toFixed(1))} %`;
  const ratioText = `${seedRatio.toFixed(2)}`;

  // only an unfinished download may lose its data. `state` and `progress` have
  // to stay in the dependency list, otherwise the callback keeps the values
  // captured when the row first rendered - a torrent that was downloading back
  // then would get its completed files deleted. Torrents that are being checked
  // are kept as well, their data is already on disk and the state says nothing
  // about how complete it is.
  const handleDelete = useCallback(async () => {
    const isComplete =
      state == "seeding" || state == "finished" || progress >= 1;
    const isChecking =
      state == "checking_files" || state == "checking_resume_data";
    const shouldDeleteFiles = !isComplete && !isChecking;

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
  }, [infoHash, storeService, state, progress, onDelete]);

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

  const hasFiles = fileProgress.length > 0;

  return (
    <div className="flex flex-col">
      <div
        className="flex w-full min-h-12 items-center gap-2 px-4 rounded-sm hover:bg-secondary-foreground/15 cursor-pointer"
        onClick={() => hasFiles && setExpanded((prev) => !prev)}
      >
        <div className="w-4 shrink-0">
          {hasFiles &&
            (expanded ? (
              <ChevronDown className="size-4" />
            ) : (
              <ChevronRight className="size-4" />
            ))}
        </div>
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
        <div
          className="flex mr-1 bg-secondary rounded-md gap-1"
          onClick={(e) => e.stopPropagation()}
        >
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
      {expanded && (
        <div className="flex flex-col gap-1 py-1 pl-10 pr-4">
          {fileProgress.map((file) => (
            <div
              key={file.path}
              className="flex items-center gap-3 text-xs text-muted-foreground"
            >
              <span className="flex-1 truncate">{file.path}</span>
              <Progress
                className="w-24 h-1.5"
                value={file.progress * 100}
              />
              <span className="min-w-12 text-right">
                {parseFloat((file.progress * 100).toFixed(1))} %
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
