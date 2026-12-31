import type { openAnime, streamAnime, TorrentStatusEvent } from "@/lib/tauri";
import { Result } from "typescript-result";
import type { EpisodeStore, StoreService } from "./storeService";

/**
 * What an Episode can be played from: its file, or the running download of it,
 * which offline mode stops.
 */
const getSource = (
  { state, targetFile, torrentInfo }: EpisodeStore,
  offlineMode: boolean,
) => {
  if (!targetFile) return undefined;
  if (state === "pending" || state === "watched") {
    return { type: "file", targetFile } as const;
  }
  if (state === "downloading" && torrentInfo && !offlineMode) {
    const { infoHash } = torrentInfo;
    return { type: "stream", targetFile, infoHash } as const;
  }
  return undefined;
};

/**
 * Whether there is something to play. A download can be streamed as soon as its
 * torrent knows the files.
 */
export const canPlay = (
  episode: EpisodeStore | undefined,
  torrents: TorrentStatusEvent[],
  offlineMode: boolean,
): boolean => {
  const source = episode && getSource(episode, offlineMode);
  if (source?.type !== "stream") return source !== undefined;
  return torrents.some(
    (t) =>
      t.info_hash === source.infoHash &&
      t.file_progress.some((f) => f.path === source.targetFile),
  );
};

/**
 * Opens the file of an Episode in a video player. One that is still
 * `downloading` is streamed, as its file has missing parts.
 */
export const playEpisode = async ({
  malId,
  episodeId,
  storeService,
  open,
  stream,
}: {
  malId: number;
  episodeId: number;
  storeService: StoreService;
  open: typeof openAnime;
  stream: typeof streamAnime;
}): Promise<Result<void, Error>> => {
  const userStore = await storeService.getUserStore();
  const episode = await storeService.getEpisode(malId, episodeId);
  const anime = await storeService.getAnime(malId);

  const source = episode && getSource(episode, userStore?.offlineMode ?? false);
  if (source?.type === "stream") {
    return await stream(
      source.infoHash,
      source.targetFile,
      userStore?.streamPlayerPath,
    );
  }
  if (source?.type === "file" && userStore?.vaultPath && anime) {
    return await open(
      userStore.vaultPath,
      malId,
      anime.title,
      source.targetFile,
    );
  }
  return Result.error(new Error("There is no file to play at the moment."));
};
