import { useUserStore } from "@/hooks/useUserStore";
import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { useEffect } from "react";

const CHECK_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Checks the downloaded files at startup, every few minutes, and as soon as the
 * vault path changes.
 */
export const useEpisodeFileCheck = () => {
  const episodeFileService = useInjection(TOKENS.episodeFileService);
  const { userStore } = useUserStore();
  const vaultPath = userStore?.vaultPath;

  useEffect(() => {
    if (!vaultPath) return;

    const check = () => void episodeFileService.check();
    check();
    const interval = setInterval(check, CHECK_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [episodeFileService, vaultPath]);
};
