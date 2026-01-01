import { TAURI_EVENTS, TorrentStatusEvent } from "@/lib/tauri";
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

    void listen<TorrentStatusEvent>(
      TAURI_EVENTS.torrentStatus,
      async (event) => {
        this._torrentStatusCache = this._torrentStatusCache
          .filter((x) => x.info_hash !== event.payload.info_hash)
          .concat([event.payload]);
        if (
          event.payload.state == "finished" ||
          event.payload.state == "seeding"
        ) {
          (await this._storeService.getEpisodeList())
            .filter((e) => e.infoHash === event.payload.info_hash)
            .forEach(async (e) => {
              e.state = "pending";
              await this._storeService.setEpisode(e);
            });
        }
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
