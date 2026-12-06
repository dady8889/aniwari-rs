import { StoreService } from "./storeService";

/**
 * The key-value storage a {@link StoreService} persists into. The Tauri
 * `LazyStore` is the production adapter; {@link MemoryBacking} lets
 * store-backed modules run without Tauri (tests).
 */
export interface KeyValueBacking {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
}

/**
 * In-memory {@link KeyValueBacking}. Values are JSON round-tripped on the way
 * in and out, like the Tauri store does over IPC, so callers never share
 * objects with the stored state and dates come back as strings.
 */
export class MemoryBacking implements KeyValueBacking {
  private _data = new Map<string, string>();

  get<T>(key: string): Promise<T | undefined> {
    const json = this._data.get(key);
    return Promise.resolve(
      json === undefined ? undefined : (JSON.parse(json) as T),
    );
  }

  set(key: string, value: unknown): Promise<void> {
    this._data.set(key, JSON.stringify(value));
    return Promise.resolve();
  }
}

/** A {@link StoreService} whose data lives only in memory. */
export const createInMemoryStoreService = (): StoreService =>
  new StoreService({ store: new MemoryBacking(), user: new MemoryBacking() });
