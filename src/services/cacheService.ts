import { LazyStore } from "@tauri-apps/plugin-store";
import type { QueryKey } from "@tanstack/react-query";

interface CacheEntry<T> {
  data: T;
  /** Epoch ms when this entry was written. */
  timestamp: number;
}

/**
 * Disk-backed, in-memory cache for query data.
 *
 * Wraps a query function and persists its result to disk so the app keeps
 * working without internet. On a successful fetch the fresh value is cached;
 * if the fetch fails (e.g. offline) any previously cached value is served as a
 * fallback regardless of age. Otherwise entries are considered fresh for
 * {@link CacheService.DEFAULT_TTL_MS} (30 minutes).
 *
 * This complements React Query's own caching by surviving app restarts and by
 * tolerating network failures.
 */
export class CacheService {
  static readonly DEFAULT_TTL_MS = 30 * 60 * 1000;

  private _store: LazyStore;
  private _memory = new Map<string, CacheEntry<unknown>>();

  constructor() {
    this._store = new LazyStore("cache.json", { autoSave: true, defaults: {} });
  }

  /** Loads the persisted cache from disk into memory. */
  async init(): Promise<CacheService> {
    const entries = await this._store.entries<CacheEntry<unknown>>();
    for (const [key, value] of entries) {
      this._memory.set(key, value);
    }
    return this;
  }

  /**
   * Returns cached data when fresh, otherwise runs `fetcher` and caches the
   * result. If `fetcher` throws (e.g. no internet) a stale cached value is
   * returned when available; only when there is nothing cached does the error
   * propagate.
   */
  async fetch<T>(
    key: QueryKey,
    fetcher: () => Promise<T>,
    ttlMs: number = CacheService.DEFAULT_TTL_MS,
  ): Promise<T> {
    const cacheKey = CacheService.serializeKey(key);
    const cached = this._memory.get(cacheKey) as CacheEntry<T> | undefined;

    if (cached && Date.now() - cached.timestamp < ttlMs) {
      return cached.data;
    }

    try {
      const data = await fetcher();
      await this.set(cacheKey, data);
      return data;
    } catch (error) {
      if (cached) {
        console.warn(
          `[cacheService] fetch failed for ${cacheKey}, serving stale cache`,
          error,
        );
        return cached.data;
      }
      throw error;
    }
  }

  /**
   * Returns the cached value regardless of its age, or undefined when nothing
   * is cached. Used by offline mode, which must never run a fetcher.
   */
  get<T>(key: QueryKey): T | undefined {
    const cached = this._memory.get(CacheService.serializeKey(key)) as
      | CacheEntry<T>
      | undefined;
    return cached?.data;
  }

  /** Removes a single entry from memory and disk. */
  async invalidate(key: QueryKey): Promise<void> {
    const cacheKey = CacheService.serializeKey(key);
    this._memory.delete(cacheKey);
    await this._store.delete(cacheKey);
  }

  /** Clears the entire cache from memory and disk. */
  async clear(): Promise<void> {
    this._memory.clear();
    await this._store.clear();
  }

  private async set<T>(cacheKey: string, data: T): Promise<void> {
    const entry: CacheEntry<T> = { data, timestamp: Date.now() };
    this._memory.set(cacheKey, entry);
    await this._store.set(cacheKey, entry);
  }

  private static serializeKey(key: QueryKey): string {
    return JSON.stringify(key);
  }
}
