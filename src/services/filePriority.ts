import { Result } from "typescript-result";
import type { StoreService } from "./storeService";

/** The libtorrent priorities offered to the user. */
export const FILE_PRIORITY = {
  Skip: 0,
  Low: 1,
  Normal: 4,
  High: 7,
} as const;

export type FilePriority = (typeof FILE_PRIORITY)[keyof typeof FILE_PRIORITY];

/** Maps any libtorrent priority to the closest offered one. */
export const toFilePriority = (priority: number): FilePriority => {
  if (priority <= 0) return FILE_PRIORITY.Skip;
  if (priority < FILE_PRIORITY.Normal) return FILE_PRIORITY.Low;
  return priority === FILE_PRIORITY.Normal
    ? FILE_PRIORITY.Normal
    : FILE_PRIORITY.High;
};

type SetFilePriority = (
  infoHash: string,
  fileIndex: number,
  priority: number,
) => PromiseLike<Result<void, Error>>;

/**
 * Changes the priority of one file of a torrent and settles its Episode: a
 * skipped file is not coming, so a `downloading` Episode goes back to
 * `prepared`, and returns to `downloading` once the file is wanted again.
 * Nothing changes if the session refuses.
 */
export const changeFilePriority = async ({
  infoHash,
  fileIndex,
  path,
  priority,
  storeService,
  setFilePriority,
}: {
  infoHash: string;
  fileIndex: number;
  path: string;
  priority: FilePriority;
  storeService: StoreService;
  setFilePriority: SetFilePriority;
}): Promise<Result<void, Error>> => {
  const result = await setFilePriority(infoHash, fileIndex, priority);
  if (!result.ok) {
    return Result.error(result.error);
  }

  const [from, to] =
    priority === FILE_PRIORITY.Skip
      ? (["downloading", "prepared"] as const)
      : (["prepared", "downloading"] as const);
  const episodes = await storeService.getEpisodesByInfoHash(infoHash);
  for (const episode of episodes) {
    if (episode.targetFile === path && episode.state === from) {
      await storeService.setEpisode({ ...episode, state: to });
    }
  }
  return Result.ok();
};

/**
 * A Batch may be downloaded again with other files ignored. Their Episodes are
 * not coming any more, so the `downloading` ones go back to `prepared`.
 */
export const releaseIgnoredEpisodes = async ({
  infoHash,
  wantedPaths,
  storeService,
}: {
  infoHash: string;
  wantedPaths: string[];
  storeService: StoreService;
}): Promise<void> => {
  const episodes = await storeService.getEpisodesByInfoHash(infoHash);
  for (const episode of episodes) {
    if (
      episode.state === "downloading" &&
      episode.targetFile !== undefined &&
      !wantedPaths.includes(episode.targetFile)
    ) {
      await storeService.setEpisode({ ...episode, state: "prepared" });
    }
  }
};
