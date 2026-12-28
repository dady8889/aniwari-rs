import type { checkEpisodeFiles } from "@/lib/tauri";
import type { EpisodeStore, StoreService } from "./storeService";

/** An Episode that counts as downloaded, or did until its file went missing. */
const hasExpectedFile = (episode: EpisodeStore) =>
  episode.state === "pending" ||
  episode.state === "watched" ||
  (episode.state === "prepared" && episode.missingState !== undefined);

/**
 * Follows the outcome of a file check. A missing file takes the Episode back to
 * `prepared`, remembering its state; once the file returns, so does the state.
 */
const applyFileCheck = (
  episode: EpisodeStore,
  exists: boolean,
): EpisodeStore => {
  if (episode.missingState === undefined) {
    return exists
      ? episode
      : {
          ...episode,
          state: "prepared",
          missingState: episode.state === "watched" ? "watched" : "pending",
        };
  }
  if (!exists) return episode;
  return {
    ...episode,
    // the progress may have been changed while the file was missing
    state:
      episode.missingState === "watched" && episode.whenFinished
        ? "watched"
        : "pending",
    missingState: undefined,
  };
};

/**
 * Keeps the stored Episodes in line with the files in the vault, which can be
 * removed or put back outside of the app.
 *
 * Only files that the app downloaded are looked for. A file of an Episode that
 * was never downloaded is not picked up, as cancelled and skipped downloads
 * leave incomplete files behind.
 */
export class EpisodeFileService {
  constructor(
    private _storeService: StoreService,
    private _checkFiles: typeof checkEpisodeFiles,
  ) {}

  /** Checks the files of one anime, or of all of them. */
  async check(malId?: number): Promise<void> {
    const vaultPath = (await this._storeService.getUserStore())?.vaultPath;
    if (!vaultPath) return;

    const titles = new Map(
      (await this._storeService.getAnimeList()).map((a) => [a.malId, a.title]),
    );
    const files = (await this._storeService.getEpisodeList()).flatMap((e) => {
      const animeTitle = titles.get(e.malId);
      return e.targetFile &&
        animeTitle !== undefined &&
        (malId === undefined || e.malId === malId) &&
        hasExpectedFile(e)
        ? [{ malId: e.malId, episodeId: e.episodeId, animeTitle, path: e.targetFile }]
        : [];
    });
    if (files.length === 0) return;

    const result = await this._checkFiles(vaultPath, files);
    if (!result) return;

    const existsByEpisode = new Map(
      files.map((file, i) => [
        `${file.malId}-${file.episodeId}`,
        { path: file.path, exists: result[i] },
      ]),
    );
    await this._storeService.updateEpisodes((episode) => {
      const checked = existsByEpisode.get(
        `${episode.malId}-${episode.episodeId}`,
      );
      // the Episode may have been changed during the check, e.g. by starting
      // its download again
      return typeof checked?.exists === "boolean" &&
        checked.path === episode.targetFile &&
        hasExpectedFile(episode)
        ? applyFileCheck(episode, checked.exists)
        : episode;
    });
  }
}
