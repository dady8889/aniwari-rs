import { pauseTorrent, TAURI_EVENTS, TorrentStatusEvent } from "@/lib/tauri";
import { listen } from "@tauri-apps/api/event";
import { StoreService } from "./storeService";
import { injected } from "brandi";
import { TOKENS } from "./tokens";

export type TorrentStatusEventCallback = () => void;
export type UnsubscribeFn = () => void;

export class TorrentService {
  _torrentStatusCache: TorrentStatusEvent[];
  _listeners: TorrentStatusEventCallback[];
  _storeService: StoreService;

  constructor(storeService: StoreService) {
    this._torrentStatusCache = [];
    this._listeners = [];
    this._storeService = storeService;

    void listen<TorrentStatusEvent[]>(
      TAURI_EVENTS.torrentStatus,
      async (event) => {
        const nextStatus = event.payload.sort((a, b) =>
          a.info_hash.localeCompare(b.info_hash),
        );
        const autoStopRatio = (await this._storeService.getUserStore())
          ?.maxSeedRatio;

        // process episode state changes
        for (const event of nextStatus) {
          if (event.state == "finished" || event.state == "seeding") {
            const finishedEpisodes = (
              await this._storeService.getEpisodeList()
            ).filter(
              (e) =>
                e.torrentInfo?.infoHash === event.info_hash &&
                e.state === "downloading",
            );
            // await writes one by one so they are all persisted before
            // emit() below, and so concurrent setEpisode calls cannot
            // overwrite each other's read-modify-write of the episode list
            for (const episode of finishedEpisodes) {
              episode.state = "pending";
              await this._storeService.setEpisode(episode);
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

  private emit() {
    this._listeners.forEach((subscriber) => {
      subscriber();
    });
  }
}

injected(TorrentService, TOKENS.storeService);
