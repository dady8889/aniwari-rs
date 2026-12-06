import { Result } from "typescript-result";
import type { TorrentState } from "@/lib/tauri";
import type { EpisodeState, EpisodeStore, StoreService } from "./storeService";

/** The last reported status of a torrent in the session. */
export interface TorrentSnapshot {
  state: TorrentState;
  progress: number;
}

/**
 * What the user asked to cancel:
 *
 * - `torrent`: the whole torrent (torrent status row),
 * - `episode`: the download of one Episode (watch page). A Batch torrent
 *   holds the files of other Episodes too, which must survive.
 */
export type CancelScope = "torrent" | "episode";

const isComplete = (torrent: TorrentSnapshot) =>
  torrent.state === "seeding" ||
  torrent.state === "finished" ||
  torrent.progress >= 1;

const isChecking = (torrent: TorrentSnapshot) =>
  torrent.state === "checking_files" ||
  torrent.state === "checking_resume_data";

/**
 * Drops a torrent from the session and settles its `downloading` Episodes.
 *
 * Only an unfinished download may lose its data: a completed torrent's files
 * are the Episodes, and a torrent being checked already has data on disk whose
 * completeness its state says nothing about. A torrent with no known status is
 * kept too. In `episode` scope a Batch torrent (more than one Episode mapped
 * to it) never loses data either - libtorrent would delete every Episode's
 * file, not only the one asked for.
 *
 * The torrent leaves the session, so the status handler will not move its
 * Episodes any more: those that were `downloading` become `pending` if the
 * torrent was complete, and `prepared` otherwise. Nothing changes if the
 * session refuses the cancel.
 *
 * @returns the Episodes whose state changed
 */
export const cancelTorrentDownload = async ({
  infoHash,
  torrent,
  scope,
  storeService,
  cancelDownload,
}: {
  infoHash: string;
  /** Last status of the torrent; `undefined` if the session did not report it. */
  torrent: TorrentSnapshot | undefined;
  scope: CancelScope;
  storeService: StoreService;
  cancelDownload: (
    infoHash: string,
    deleteFiles: boolean,
  ) => PromiseLike<Result<void, Error>>;
}): Promise<Result<EpisodeStore[], Error>> => {
  const torrentEpisodes = await storeService.getEpisodesByInfoHash(infoHash);
  const isBatch = torrentEpisodes.length > 1;

  const deleteFiles =
    torrent !== undefined &&
    !isComplete(torrent) &&
    !isChecking(torrent) &&
    (scope === "torrent" || !isBatch);

  const cancelled = await cancelDownload(infoHash, deleteFiles);
  if (!cancelled.ok) {
    return Result.error(cancelled.error);
  }

  const nextState: EpisodeState =
    torrent !== undefined && isComplete(torrent) ? "pending" : "prepared";

  const changed: EpisodeStore[] = [];
  for (const episode of torrentEpisodes) {
    if (episode.state !== "downloading") continue;
    const updated = { ...episode, state: nextState };
    // one by one: setEpisode rewrites the whole Episode list
    await storeService.setEpisode(updated);
    changed.push(updated);
  }

  return Result.ok(changed);
};
