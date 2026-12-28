import { pauseTorrent, TAURI_EVENTS, TorrentStatusEvent } from "@/lib/tauri";
import { listen } from "@tauri-apps/api/event";
import { StoreService } from "./storeService";
import { injected } from "brandi";
import { TOKENS } from "./tokens";

export type TorrentStatusEventCallback = () => void;
export type UnsubscribeFn = () => void;

/** A torrent that has just finished downloading, with the Episodes it holds. */
export interface FinishedDownload {
  malId: number;
  episodeIds: number[];
}
export type DownloadsFinishedCallback = (downloads: FinishedDownload[]) => void;

/**
 * A torrent also counts as finished when the missing files are skipped, so the
 * file has to be checked too. A file that the torrent does not report is
 * assumed to be there.
 */
const isFileComplete = (torrent: TorrentStatusEvent, path?: string) =>
  (torrent.file_progress.find((f) => f.path === path)?.progress ?? 1) >= 1;

export class TorrentService {
  _torrentStatusCache: TorrentStatusEvent[];
  _listeners: TorrentStatusEventCallback[];
  _finishedListeners: DownloadsFinishedCallback[];
  /** Torrents whose Episodes are being marked as downloaded right now. */
  private _finishing = new Set<string>();
  _storeService: StoreService;

  constructor(storeService: StoreService) {
    this._torrentStatusCache = [];
    this._listeners = [];
    this._finishedListeners = [];
    this._storeService = storeService;

    void listen<TorrentStatusEvent[]>(
      TAURI_EVENTS.torrentStatus,
      async (event) => {
        const nextStatus = event.payload.sort((a, b) =>
          a.info_hash.localeCompare(b.info_hash),
        );
        const autoStopRatio = (await this._storeService.getUserStore())
          ?.maxSeedRatio;

        const finished: FinishedDownload[] = [];

        // process episode state changes
        for (const event of nextStatus) {
          // the status arrives every second, so the next one can come while the
          // episodes of a large batch are still being written
          if (
            (event.state == "finished" || event.state == "seeding") &&
            !this._finishing.has(event.info_hash)
          ) {
            this._finishing.add(event.info_hash);
            try {
              const finishedEpisodes = (
                await this._storeService.getEpisodeList()
              ).filter(
                (e) =>
                  e.torrentInfo?.infoHash === event.info_hash &&
                  e.state === "downloading" &&
                  isFileComplete(event, e.targetFile),
              );
              // await writes one by one so they are all persisted before
              // emit() below, and so concurrent setEpisode calls cannot
              // overwrite each other's read-modify-write of the episode list
              for (const episode of finishedEpisodes) {
                episode.state = "pending";
                await this._storeService.setEpisode(episode);
              }
              if (finishedEpisodes.length > 0) {
                finished.push({
                  malId: finishedEpisodes[0].malId,
                  episodeIds: finishedEpisodes.map((e) => e.episodeId),
                });
              }
            } finally {
              this._finishing.delete(event.info_hash);
            }
          }

          // check auto-stop of torrents during seed
          if (
            event.state == "seeding" &&
            !event.paused &&
            autoStopRatio !== undefined &&
            event.seed_ratio >= autoStopRatio
          ) {
            await pauseTorrent(event.info_hash);
          }
        }

        this._torrentStatusCache = nextStatus;
        this.emit();
        if (finished.length > 0) {
          this._finishedListeners.forEach((listener) => listener(finished));
        }
      },
    );
  }

  getLastTorrentStatus() {
    return this._torrentStatusCache;
  }

  subscribe(cb: TorrentStatusEventCallback): UnsubscribeFn {
    this._listeners.push(cb);

    return () => {
      this._listeners = this._listeners.filter((f) => f !== cb);
    };
  }

  /** Calls back with all the downloads that finished at the same time. */
  onDownloadsFinished(cb: DownloadsFinishedCallback): UnsubscribeFn {
    this._finishedListeners.push(cb);

    return () => {
      this._finishedListeners = this._finishedListeners.filter((f) => f !== cb);
    };
  }

  private emit() {
    this._listeners.forEach((subscriber) => {
      subscriber();
    });
  }
}

injected(TorrentService, TOKENS.storeService);
