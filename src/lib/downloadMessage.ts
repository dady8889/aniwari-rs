import type { StoreService } from "@/services/storeService";
import type { FinishedDownload } from "@/services/torrentService";
import { getStoredTitle } from "./utils";

/** More lines than this are summed up, so the message stays small. */
const MAX_LINES = 3;

/** Describes the downloads that finished at the same time in one message. */
export const getFinishedMessage = async (
  downloads: FinishedDownload[],
  storeService: StoreService,
): Promise<{ title: string; lines: string[] }> => {
  const defaultTitleType = (await storeService.getUserStore())
    ?.preferredTitleType;

  const lines: string[] = [];
  for (const { malId, episodeIds } of downloads.slice(0, MAX_LINES)) {
    const anime = await storeService.getAnime(malId);
    const setting = await storeService.getAnimeSetting(malId);
    const episodes =
      episodeIds.length === 1
        ? `Episode ${episodeIds[0]}`
        : `${episodeIds.length} episodes`;
    // the anime may have been removed from the watchlist in the meantime
    lines.push(
      anime
        ? `${getStoredTitle(anime, setting, defaultTitleType)} - ${episodes}`
        : episodes,
    );
  }
  if (downloads.length > MAX_LINES) {
    lines.push(`and ${downloads.length - MAX_LINES} more`);
  }

  return {
    title:
      downloads.length === 1
        ? "Download finished"
        : `${downloads.length} downloads finished`,
    lines,
  };
};
