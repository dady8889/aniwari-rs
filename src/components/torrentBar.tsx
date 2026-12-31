import type { JSX } from "react";
import { Torrent } from "@/services/nyaaService";
import { ArrowDown, ArrowUp, Link, Star } from "lucide-react";
import { Button } from "./ui/button";
import { useCallback, useRef } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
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
    <div className="animate-appear flex w-full px-2 items-center hover:bg-secondary-foreground/15 rounded-sm">
      <div
        ref={containerRef}
        className="flex-1 overflow-hidden whitespace-nowrap me-3"
      >
        <span
          // readable even when the marquee is turned off
          title={isOverflowing ? torrent.title : undefined}
          className={isOverflowing ? "hover:marquee" : ""}
        >
          {torrent.title}
        </span>
      </div>
      <div className="flex items-center">
        <div className="flex mr-1 bg-secondary rounded-md">
          <Button size={"sm"} variant="secondary" onClick={handleChooseTorrent}>
            {chosen ? <Star className="fill-accent-foreground" /> : <Star />}
            Choose
          </Button>
          <Button size={"sm"} variant="secondary" onClick={handleOpenLink}>
            <Link />
            Browse
          </Button>
        </div>
        <p className="min-w-20 text-center">{torrent.sizeString}</p>
        <p className="min-w-12 flex">
          <ArrowUp />
          {torrent.seeders}
        </p>
        <p className="min-w-12 flex">
          <ArrowDown />
          {torrent.leechers}
        </p>
      </div>
    </div>
  );
};
