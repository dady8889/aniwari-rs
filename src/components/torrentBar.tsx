import { Torrent } from "@/services/nyaaService";
import { ArrowDown, ArrowUp, Link, Star } from "lucide-react";
import { Button } from "./ui/button";
import { useCallback, useRef, useState, useEffect } from "react";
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
  }, [torrent]);

  return (
    <div className="flex w-full pe-2 items-center">
      <div
        ref={containerRef}
        className="flex-1 overflow-hidden whitespace-nowrap me-5"
      >
        <span className={isOverflowing ? "hover:marquee" : ""}>
          {torrent.title}
        </span>
      </div>
      <div className="flex items-center">
        <div className="flex mr-4 bg-secondary rounded-md">
          <Button size={"sm"} variant="secondary" onClick={handleChooseTorrent}>
            {chosen ? <Star className="fill-accent-foreground" /> : <Star />}
            Choose
          </Button>
          <Button size={"sm"} variant="secondary" onClick={handleOpenLink}>
            <Link />
            Browse
          </Button>
        </div>
        <p className="w-20">{torrent.sizeString}</p>
        <p className="w-10 flex">
          <ArrowUp />
          {torrent.seeders}
        </p>
        <p className="w-10 flex">
          <ArrowDown />
          {torrent.leechers}
        </p>
      </div>
    </div>
  );
};
