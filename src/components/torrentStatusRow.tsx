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
import { cn } from "@/lib/utils";
import { listRowClassName } from "./section";
import { Progress } from "./ui/progress";
import { TorrentFileRow } from "./torrentFileRow";
import { cancelTorrentDownload, isDownloaded } from "@/services/torrentCancel";
import { useToast } from "@/hooks/useToast";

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
  const { toast } = useToast();
  const containerRef = useRef<HTMLDivElement>(null);
  const { isOverflowing } = useOverflow(containerRef);
  const [pendingDelete, setPendingDelete] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const progressText = `${parseFloat((progress * 100.0).toFixed(1))} %`;
  const ratioText = `${seedRatio.toFixed(2)}`;

  // `state` and `progress` have to stay in the dependency list, otherwise the
  // callback keeps the values captured when the row first rendered - a torrent
  // that was downloading back then would get its completed files deleted.
  const handleDelete = useCallback(async () => {
    const result = await cancelTorrentDownload({
      infoHash,
      torrent: { state, progress },
      scope: "torrent",
      storeService,
      cancelDownload,
    });
    if (!result.ok) {
      toast({
        title: "Could not cancel the download.",
        description: result.error.message,
        variant: "destructive",
      });
      return;
    }

    setPendingDelete(true);
    onDelete?.();
  }, [infoHash, storeService, state, progress, onDelete, toast]);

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
    <div className="@container flex flex-col">
      <div
        className={cn(listRowClassName, hasFiles && "cursor-pointer")}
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
        {/* The name needs the space in a narrow window, the percentage stays */}
        {!isDownloaded({ state }) && (
          <Progress
            className="hidden h-1.5 w-24 shrink-0 @2xl:block"
            value={progress * 100}
          />
        )}
        {/* The files below use the same columns, see `TorrentFileRow` */}
        <p className="w-15 shrink-0 text-right tabular-nums">
          {state == "seeding" ? ratioText : progressText}
        </p>
        <p className="w-26 shrink-0 text-center leading-tight">{stateString}</p>
        <div
          className="flex w-21 shrink-0 bg-secondary rounded-md gap-1"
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
        <div className="flex flex-col gap-1 py-2 pl-10 pr-4">
          {fileProgress.map((file, index) => (
            <TorrentFileRow
              key={file.path}
              infoHash={infoHash}
              fileIndex={index}
              file={file}
              hasPriority={fileProgress.length > 1}
              disabled={pendingDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
};
