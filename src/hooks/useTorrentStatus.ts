import { TorrentStatusEvent } from "@/lib/tauri";
import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { useEffect, useState } from "react";

export const useTorrentStatus = () => {
  const torrentService = useInjection(TOKENS.torrentService);
  const [torrentStatus, setTorrentStatus] = useState<TorrentStatusEvent[]>(
    torrentService.getLastTorrentStatus(),
  );

  useEffect(() => {
    const unsubscribe = torrentService.subscribe(() => {
      setTorrentStatus(torrentService.getLastTorrentStatus());
    });

    return () => {
      unsubscribe();
    };
  }, [torrentService]);

  return {
    torrentStatus,
    setTorrentStatus,
  };
};
