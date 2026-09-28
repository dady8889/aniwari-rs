import {
  MAL_ANIME_STATE,
  MalAnimeEntry,
  MalAnimeState,
  malAddAnime,
  malDeleteAnime,
  malEditAnime,
  malGetAnimeList,
  malLogin,
  malLogout,
  malRefreshSession,
} from "@/lib/tauri";
import { StoreService } from "./storeService";

interface MalCredentialsStore {
  sessionId: string;
  csrfToken: string;
  username: string;
}

export class MalService {
  private _pendingUpdates = new Map<number, Promise<number | undefined>>();

  constructor(private _storeService: StoreService) {}

  async getUsername(): Promise<string | undefined> {
    const userStore = await this._storeService.getUserStore();
    return userStore?.malUsername;
  }

  async isLoggedIn(): Promise<boolean> {
    return (await this.getCredentials()) !== undefined;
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

  /**
   * Updates the watched episode count of an anime on the user's MAL page.
   * If the anime is not on the list yet, it is added first (same fallback
   * as the original Aniwari client). No-op when not logged in.
   *
   * Returns the synced episode count, or undefined when not logged in.
   */
  updateAnime(malId: number): Promise<number | undefined> {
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

  private async syncAnime(malId: number): Promise<number | undefined> {
    let credentials = await this.getCredentials();
    if (!credentials) {
      return undefined;
    }

    // count by whenFinished (like the watchlist does), since the state of a
    // watched episode drops back to "prepared" once its file is deleted
    const episodes = await this._storeService.getAnimeEpisodes(malId);
    const watchedCount = episodes.filter((ep) => !!ep.whenFinished).length;

    const edit = (creds: MalCredentialsStore) =>
      malEditAnime(
        creds.sessionId,
        creds.csrfToken,
        creds.username,
        malId,
        watchedCount,
        MAL_ANIME_STATE.Watching,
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

    return watchedCount;
  }

  /** Removes an anime from the user's MAL page. No-op when not logged in. */
  async deleteAnime(malId: number): Promise<void> {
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
