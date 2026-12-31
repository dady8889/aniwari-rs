import type { JSX } from "react";
import { Torrent } from "@/services/nyaaService";
import { ArrowDown, ArrowUp, Check, Link } from "lucide-react";
import { Button } from "./ui/button";
import { useCallback, useRef } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { cn } from "@/lib/utils";
import { listRowClassName } from "./section";
import { useOverflow } from "@/hooks/useOverflow";

export const TorrentBar = ({
  torrent,
  chosen,
  onChosen,
}: {
  torrent: Torrent;
  chosen: boolean;
  onChosen?: (torrent: Torrent) => void;
}): JSX.Element => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { isOverflowing } = useOverflow(containerRef);

  const handleOpenLink = useCallback(async () => {
    await openUrl(torrent.link);
  }, [torrent]);

  const handleChooseTorrent = useCallback(() => {
    onChosen?.(torrent);
  }, [torrent, onChosen]);

  return (
    <div
      className={cn(
        listRowClassName,
        // the padding makes room for the button on the right edge
        "animate-appear relative h-full pr-14",
      )}
    >
      <div
        ref={containerRef}
        className="flex-1 overflow-hidden whitespace-nowrap me-3"
      >
        <span className={isOverflowing ? "hover:marquee" : ""}>
          {torrent.title}
        </span>
      </div>
      <div className="flex items-center gap-1">
        <Button
          size={"sm"}
          variant="secondary"
          title="Open website"
          aria-label="Open website"
          onClick={handleOpenLink}
        >
          <Link />
        </Button>
        <p className="min-w-20 text-center tabular-nums">
          {torrent.sizeString}
        </p>
        <p className="min-w-14 flex items-center gap-1 tabular-nums">
          <ArrowUp className="size-4" />
          {torrent.seeders}
        </p>
        <p className="min-w-14 flex items-center gap-1 tabular-nums">
          <ArrowDown className="size-4" />
          {torrent.leechers}
        </p>
      </div>
      {/* Always visible, as there is no hover on a touchscreen */}
      <button
        onClick={handleChooseTorrent}
        title="Choose torrent"
        aria-label={`Choose ${torrent.title}`}
        aria-pressed={chosen}
        className={cn(
          "absolute inset-y-0 right-0 flex w-12 cursor-pointer items-center justify-center focus-visible:outline-2 focus-visible:-outline-offset-4",
          chosen
            ? "bg-primary text-primary-foreground"
            : "bg-secondary text-secondary-foreground",
        )}
      >
        <Check className="size-5" />
      </button>
    </div>
  );
};
