import {
  MAL_ANIME_STATE,
  MalAnimeEntry,
  MalAnimeState,
  malAddAnime,
  malDeleteAnime,
  malEditAnime,
  malGetAnimeEntry,
  malGetAnimeList,
  malLogin,
  malLogout,
  malRefreshSession,
  malSetFinishDate,
} from "@/lib/tauri";
import type { AnimeService } from "./anime/animeService";
import type { CacheService } from "./cacheService";
import { StoreService } from "./storeService";
import { OfflineError } from "@/lib/offline";

interface MalCredentialsStore {
  sessionId: string;
  csrfToken: string;
  username: string;
}

export interface MalUpdateResult {
  watchedCount: number;
  /** True when the entry was moved from Watching to Completed. */
  completed: boolean;
  /** False when MAL already had the same or a higher count. */
  updated: boolean;
}

export interface MalImportResult {
  /** Locally stored anime that are also on the MAL list. */
  matched: number;
  /** Matched anime whose local progress differed from MAL. */
  changed: number;
}

export class MalService {
  private _pendingUpdates = new Map<
    number,
    Promise<MalUpdateResult | undefined>
  >();

  constructor(
    private _storeService: StoreService,
    private _animeService: AnimeService,
    private _cacheService: CacheService,
  ) {}

  async getUsername(): Promise<string | undefined> {
    const userStore = await this._storeService.getUserStore();
    return userStore?.malUsername;
  }

  async isLoggedIn(): Promise<boolean> {
    return (await this.getCredentials()) !== undefined;
  }

  private async isOffline(): Promise<boolean> {
    return (await this._storeService.getUserStore())?.offlineMode === true;
  }

  private async getCredentials(): Promise<MalCredentialsStore | undefined> {
    const userStore = await this._storeService.getUserStore();
    if (
      !userStore?.malSessionId ||
      !userStore.malCsrfToken ||
      !userStore.malUsername
    ) {
      return undefined;
    }

    return {
      sessionId: userStore.malSessionId,
      csrfToken: userStore.malCsrfToken,
      username: userStore.malUsername,
    };
  }

  /** Opens the MAL login window and stores the captured credentials. */
  async login(): Promise<string> {
    if (await this.isOffline()) {
      throw new OfflineError("MyAnimeList login");
    }

    const credentials = await malLogin().getOrThrow();

    const userStore = await this._storeService.getUserStore();
    if (!userStore) {
      throw new Error("User store is not set.");
    }

    userStore.malSessionId = credentials.mal_session_id;
    userStore.malCsrfToken = credentials.csrf_token;
    userStore.malUsername = credentials.username;
    await this._storeService.setUserStore(userStore);

    return credentials.username;
  }

  /**
   * Re-scrapes the CSRF token with the stored session cookie and persists it.
   * Throws when the session cookie itself is no longer valid.
   */
  private async refreshSession(): Promise<MalCredentialsStore> {
    const userStore = await this._storeService.getUserStore();
    if (!userStore?.malSessionId) {
      throw new Error("Not logged in to MyAnimeList.");
    }

    let sessionInfo;
    try {
      sessionInfo = await malRefreshSession(userStore.malSessionId).getOrThrow();
    } catch (e) {
      throw new Error(
        "Your MyAnimeList session has expired. Please login again in the settings.",
        { cause: e },
      );
    }

    userStore.malCsrfToken = sessionInfo.csrf_token;
    userStore.malUsername = sessionInfo.username;
    await this._storeService.setUserStore(userStore);

    return {
      sessionId: userStore.malSessionId,
      csrfToken: sessionInfo.csrf_token,
      username: sessionInfo.username,
    };
  }

  /** Clears the MAL webview cookies and forgets the stored credentials. */
  async logout(): Promise<void> {
    await malLogout().getOrThrow();

    const userStore = await this._storeService.getUserStore();
    if (userStore) {
      userStore.malSessionId = undefined;
      userStore.malCsrfToken = undefined;
      userStore.malUsername = undefined;
      await this._storeService.setUserStore(userStore);
    }
  }

  async getAnimeList(
    status: MalAnimeState,
    offset = 0,
  ): Promise<MalAnimeEntry[]> {
    if (await this.isOffline()) {
      throw new OfflineError("The MyAnimeList anime list");
    }

    const credentials = await this.getCredentials();
    if (!credentials) {
      throw new Error("Not logged in to MyAnimeList.");
    }

    return await malGetAnimeList(
      credentials.sessionId,
      credentials.username,
      status,
      offset,
    ).getOrThrow();
  }

  /** Loads every page of the user's MAL list, regardless of the status. */
  private async getFullAnimeList(): Promise<Map<number, MalAnimeEntry>> {
    const entries = new Map<number, MalAnimeEntry>();
    let offset = 0;
    for (;;) {
      const page = await this.getAnimeList(MAL_ANIME_STATE.Any, offset);
      const previousSize = entries.size;
      for (const entry of page) {
        entries.set(entry.anime_id, entry);
      }
      // also stops when MAL keeps repeating the same page
      if (entries.size === previousSize) {
        return entries;
      }
      offset += page.length;
    }
  }

  /**
   * Overwrites the watched episodes of the locally stored anime with the
   * counts from the user's MAL list, even when the local count is higher.
   * Anime that are only stored locally or only on MAL are left alone.
   */
  async importWatchedCounts(): Promise<MalImportResult> {
    if (await this.isOffline()) {
      throw new OfflineError("The MyAnimeList import");
    }
    if (!(await this.isLoggedIn())) {
      throw new Error("Not logged in to MyAnimeList.");
    }

    // let running updates reach MAL first, otherwise an episode watched just
    // now would be reverted
    await Promise.allSettled(this._pendingUpdates.values());

    let entries: Map<number, MalAnimeEntry>;
    try {
      entries = await this.getFullAnimeList();
    } catch {
      // refreshing throws a readable error when the session has expired,
      // otherwise retry once with the refreshed session
      await this.refreshSession();
      entries = await this.getFullAnimeList();
    }

    const counts = new Map<number, number>();
    for (const { malId } of await this._storeService.getAnimeList()) {
      const entry = entries.get(malId);
      if (entry) {
        counts.set(malId, entry.num_watched_episodes);
      }
    }

    const changed = await this._storeService.setWatchedCounts(counts);
    return { matched: counts.size, changed };
  }

  /**
   * Updates the watched episode count of an anime on the user's MAL page.
   * If the anime is not on the list yet, it is added first (same fallback
   * as the original Aniwari client). No-op when not logged in.
   *
   * When every episode known from the metadata is watched and the entry is
   * in the Watching state, it is moved to Completed with today as the
   * finish date.
   *
   * The count on MAL is never lowered; when it already has the same or a
   * higher count, the entry is left untouched.
   *
   * Returns the synced episode count, or undefined when not logged in or
   * when offline mode is enabled.
   */
  async updateAnime(malId: number): Promise<MalUpdateResult | undefined> {
    // offline mode skips the sync entirely; the local watch state stays the
    // source of truth and MAL is updated again on the next online watch
    if (await this.isOffline()) {
      return undefined;
    }

    // updates are fire-and-forget, so queue them per anime; otherwise an
    // older request with a lower count can land on MAL after a newer one
    const previous = this._pendingUpdates.get(malId) ?? Promise.resolve();
    const next = previous
      .catch(() => undefined)
      .then(() => this.syncAnime(malId));
    this._pendingUpdates.set(malId, next);
    void next
      .catch(() => undefined)
      .finally(() => {
        if (this._pendingUpdates.get(malId) === next) {
          this._pendingUpdates.delete(malId);
        }
      });
    return next;
  }

  private async syncAnime(
    malId: number,
  ): Promise<MalUpdateResult | undefined> {
    let credentials = await this.getCredentials();
    if (!credentials) {
      return undefined;
    }

    // count by whenFinished (like the watchlist does), since the state of a
    // watched episode drops back to "prepared" once its file is deleted
    const episodes = await this._storeService.getAnimeEpisodes(malId);
    const watchedCount = episodes.filter((ep) => !!ep.whenFinished).length;

    const entry = await this.getListEntry(credentials, malId);
    const malCount = entry?.num_watched_episodes ?? 0;

    // only complete entries that are in Watching (or not on the list yet, as
    // they get added as Watching), so other states picked on MAL are kept
    const complete =
      (entry === undefined || entry.status === MAL_ANIME_STATE.Watching) &&
      (await this.isFinishedByMetadata(malId, watchedCount));

    // the count on MAL must never go down, e.g. after rewatching an older
    // episode or when the progress was made in another client
    if (entry && watchedCount <= malCount && !complete) {
      return { watchedCount: malCount, completed: false, updated: false };
    }

    const syncedCount = Math.max(watchedCount, malCount);
    const status = complete
      ? MAL_ANIME_STATE.Completed
      : MAL_ANIME_STATE.Watching;

    const edit = (creds: MalCredentialsStore) =>
      malEditAnime(
        creds.sessionId,
        creds.csrfToken,
        creds.username,
        malId,
        syncedCount,
        status,
      ).getOrThrow();

    if (!(await edit(credentials))) {
      // the edit can fail because of a stale CSRF token, so refresh it
      // and retry before assuming the anime is not on the list
      credentials = await this.refreshSession();

      if (!(await edit(credentials))) {
        // still failing means the anime is not on the user's list yet,
        // so we have to add it first
        await malAddAnime(
          credentials.sessionId,
          credentials.csrfToken,
          credentials.username,
          malId,
          MAL_ANIME_STATE.Watching,
        ).getOrThrow();

        if (!(await edit(credentials))) {
          throw new Error(`Could not update anime ${malId} on MyAnimeList.`);
        }
      }
    }

    if (complete) {
      try {
        await malSetFinishDate(
          credentials.sessionId,
          credentials.csrfToken,
          credentials.username,
          malId,
          new Date(),
        ).getOrThrow();
      } catch (e) {
        throw new Error(
          "The anime was marked as completed, but its finish date could not be set.",
          { cause: e },
        );
      }
    }

    return { watchedCount: syncedCount, completed: complete, updated: true };
  }

  /**
   * True when the metadata knows the total episode count and all of them
   * are watched. Unknown metadata is never treated as finished.
   */
  private async isFinishedByMetadata(
    malId: number,
    watchedCount: number,
  ): Promise<boolean> {
    try {
      // same cache key as useGetAnime, so the fetched metadata is reused
      const provider =
        (await this._storeService.getUserStore())?.apiProvider ?? "jikan";
      const anime = await this._cacheService.fetch(
        ["anime", provider, malId],
        () => this._animeService.getAnimeById(malId),
      );
      return !!anime.episodes && watchedCount >= anime.episodes;
    } catch (e) {
      console.warn(`Could not get the metadata of anime ${malId}.`, e);
      return false;
    }
  }

  /**
   * Finds the anime on the user's MAL list, or undefined when it is not
   * there. Throws when the list cannot be read, since syncing blindly could
   * lower the count on MAL.
   */
  private async getListEntry(
    credentials: MalCredentialsStore,
    malId: number,
  ): Promise<MalAnimeEntry | undefined> {
    const fetchEntry = async (creds: MalCredentialsStore) =>
      (await malGetAnimeEntry(
        creds.sessionId,
        creds.username,
        malId,
      ).getOrThrow()) ?? undefined;

    try {
      return await fetchEntry(credentials);
    } catch {
      // refreshing throws a readable error when the session has expired,
      // otherwise retry once with the refreshed session
      return await fetchEntry(await this.refreshSession());
    }
  }

  /** Removes an anime from the user's MAL page. No-op when not logged in. */
  async deleteAnime(malId: number): Promise<void> {
    if (await this.isOffline()) {
      return;
    }

    const credentials = await this.getCredentials();
    if (!credentials) {
      return;
    }

    const remove = (creds: MalCredentialsStore) =>
      malDeleteAnime(
        creds.sessionId,
        creds.csrfToken,
        creds.username,
        malId,
      ).getOrThrow();

    try {
      await remove(credentials);
    } catch {
      // the delete can fail because of a stale CSRF token, so refresh it
      // and retry once
      await remove(await this.refreshSession());
    }
  }
}
