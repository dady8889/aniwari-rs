import { TAURI_EVENTS, TorrentStatusEvent } from "@/lib/tauri";
import { listen } from "@tauri-apps/api/event";

export type TorrentStatusEventCallback = () => void;
export type UnsubscribeFn = () => void;

export class TorrentService {
  _torrentStatusCache: TorrentStatusEvent[];
  _listeners: TorrentStatusEventCallback[];

  constructor() {
    this._torrentStatusCache = [];
    this._listeners = [];

    void listen<TorrentStatusEvent>(TAURI_EVENTS.torrentStatus, (event) => {
      this._torrentStatusCache = this._torrentStatusCache
        .filter((x) => x.info_hash !== event.payload.info_hash)
        .concat([event.payload]);
      this.emit();
    });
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
