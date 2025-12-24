import { Torrent } from "@/services/nyaaService";
import { ArrowDown, ArrowUp, Link, Star } from "lucide-react";
import { Button } from "./ui/button";
import { useCallback } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";

export const TorrentBar = ({ torrent }: { torrent: Torrent }): JSX.Element => {
  const handleOpenLink = useCallback(async () => {
    await openUrl(torrent.link);
  }, [torrent]);

  const handleChooseTorrent = useCallback(async () => {
    
  }, [torrent]);

  return (
    <div className="flex flex-nowrap w-full whitespace-nowrap text-clip overflow-hidden me-4 items-center">
      <p className="max-w-3xl overflow-scroll no-scrollbar">{torrent.title}</p>
      <div className="flex ml-auto mr-4 bg-secondary rounded-md">
        <Button size={"sm"} variant="secondary" onClick={handleChooseTorrent}>
          <Star />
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
  );
};
