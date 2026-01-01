import { useOverflow } from "@/hooks/useOverflow";
import { cancelDownload, TorrentState } from "@/lib/tauri";
import { useCallback, useRef } from "react";
import { Button } from "./ui/button";
import { Pause, Trash2 } from "lucide-react";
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
  onDelete,
}: {
  title: string;
  progress: number;
  state: TorrentState;
  infoHash: string;
  onDelete?: () => void;
}) => {
  const storeService = useInjection(TOKENS.storeService);
  const containerRef = useRef<HTMLDivElement>(null);
  const { isOverflowing } = useOverflow(containerRef);

  const progressText = `${parseFloat((progress * 100.0).toFixed(1))} %`;

  const handleDelete = useCallback(async () => {
    const shouldDeleteFiles = state != "seeding" && state != "finished";
    await cancelDownload(infoHash, shouldDeleteFiles);
    if (state == "downloading") {
      const episodes = await storeService.getEpisodesByInfoHash(infoHash);
      for (const episode of episodes) {
        episode.state = "prepared";
        await storeService.setEpisode(episode);
      }
    }
    onDelete?.();
  }, [infoHash, storeService]);

  return (
    <div className="flex w-full items-center gap-2">
      <div
        ref={containerRef}
        className="flex-1 overflow-hidden whitespace-nowrap"
      >
        <span className={isOverflowing ? "hover:marquee" : ""}>{title}</span>
      </div>
      <div className="flex items-center text-center">
        <p className="min-w-15">{progressText}</p>
      </div>
      <div className="flex items-center text-center">
        <p className="min-w-20">{convertState(state)}</p>
      </div>
      <div className="flex mr-1 bg-secondary rounded-md gap-1">
        <Button size={"sm"} variant="secondary" onClick={handleDelete}>
          <Trash2 />
        </Button>
        <Button size={"sm"} variant="secondary" onClick={() => ({})}>
          <Pause />
        </Button>
      </div>
    </div>
  );
};
