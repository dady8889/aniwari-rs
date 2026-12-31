import type { ScheduleTimeZone } from "@/lib/broadcast";
import type { WatchlistEntry } from "@/lib/watchlistCode";
import { getVideoFolder } from "@/lib/tauri";
import { LazyStore } from "@tauri-apps/plugin-store";
import { AsyncResult } from "typescript-result";
import type { AnimeApiProvider } from "./anime/types";
import type { KeyValueBacking } from "./storeBacking";

export interface FileMappingStore {
  file: string;
  episode?: number;
  relativePath: string;
}

/**
 * Kept well above libtorrent's own default of 3, which used to be the
 * effective cap on how many episodes could download at the same time.
 */
export const DEFAULT_MAX_CONCURRENT_DOWNLOADS = 10;

export type ScheduleView = "grid" | "list";

export interface UserStore {
  vaultPath: string;
  maxSeedRatio?: number;
  maxDownloadSpeed?: number;
  maxUploadSpeed?: number;
  /** Torrents downloading at once; 0 means no limit. */
  maxConcurrentDownloads?: number;
  tvModeScale?: number;
  preferredTitleType?: string;
  fullscreenOnTvMode?: boolean;
  /**
   * Program that plays episodes which are still downloading; the default video
   * player if not set.
   */
  streamPlayerPath?: string;
  /** Turns off the animations and transitions of the app. */
  reduceAnimations?: boolean;
  /** How the Schedule page shows the week; a grid of cards by default. */
  scheduleView?: ScheduleView;
  /** The time zone of broadcast days; the local one by default. */
  scheduleTimeZone?: ScheduleTimeZone;
  apiProvider?: AnimeApiProvider;
  /** Blocks every API request; only cached and locally stored data is used. */
  offlineMode?: boolean;
  /** Base URL override per provider; a missing entry means the official API. */
  apiCustomUrls?: Partial<Record<AnimeApiProvider, string>>;
  malSessionId?: string;
  malCsrfToken?: string;
  malUsername?: string;
}

export interface AnimeListStore {
  malId: number;
  title: string;
  imageUrl: string;
  /** Set by the user; without it, the anime is hidden once it is completed. */
  visibility?: "visible" | "hidden";
  titleVariants?: Record<string, string>;
}

export interface TorrentInfo {
  title: string;
  magnetUri: string;
  infoHash: string;
}

export interface AnimeSettingStore {
  malId: number;
  mappingType: "batch" | "single";
  searchString?: string;
  batchTorrentInfo?: TorrentInfo;
  episodeCountOverride?: number;
  preferredTitleType?: string;
  customTitle?: string;
}

export type EpisodeState =
  | "unset"
  | "prepared"
  | "downloading"
  | "pending"
  | "watched";

export interface EpisodeStore {
  state: EpisodeState;
  malId: number;
  episodeId: number;
  torrentInfo?: TorrentInfo;
  searchString?: string;
  targetFile?: string;
  whenFinished?: Date;
  /**
   * State to return to once the missing file is back. Only set while the
   * episode is `prepared` because its file has disappeared.
   */
  missingState?: "pending" | "watched";
  /**
   * Watched while `downloading`, so the episode becomes `watched` instead of
   * `pending` once its file is complete. Only set until then.
   */
  watchedEarly?: boolean;
}

/** Whether the episode is watched, even if its file is missing by now. */
export const isWatchedEpisode = (episode: EpisodeStore) =>
  episode.state === "watched" || episode.missingState === "watched";

const KEYS = {
  ANIME_LIST: "animeList",
  ANIME_SETTING_LIST: "animeSettingList",
  EPISODE_LIST: "episodeList",
  USER: "user",
} as const;

/**
 * Marks an episode as (un)watched. The state also tracks the download, so an
 * episode that is downloading, or whose file is gone, keeps its state.
 */
const withWatched = (episode: EpisodeStore, watched: boolean): EpisodeStore => {
  if (watched) {
    return {
      ...episode,
      state:
        episode.state === "unset" || episode.state === "pending"
          ? "watched"
          : episode.state,
      whenFinished: episode.whenFinished ?? new Date(),
    };
  }

  let state = episode.state;
  if (state === "watched") {
    if (episode.targetFile) state = "pending";
    else state = episode.torrentInfo ? "prepared" : "unset";
  }
  return {
    ...episode,
    state,
    whenFinished: undefined,
    watchedEarly: undefined,
  };
};

/**
 * The episode after the user has watched it. If its file is still being
 * downloaded, the state follows once it is complete.
 */
export const finishWatching = (episode: EpisodeStore): EpisodeStore => ({
  ...withWatched(episode, true),
  whenFinished: new Date(),
  watchedEarly: episode.state === "downloading" ? true : undefined,
  missingState: episode.missingState && "watched",
});

/** The episode after its file has been downloaded. */
export const finishDownloading = (episode: EpisodeStore): EpisodeStore => ({
  ...episode,
  state: episode.watchedEarly ? "watched" : "pending",
});

/** Drops what only has a meaning in another state. */
const normalize = (episode: EpisodeStore): EpisodeStore => {
  // e.g. downloading the episode again makes the missing file irrelevant
  if (episode.state !== "prepared" && episode.missingState !== undefined) {
    episode = { ...episode, missingState: undefined };
  }
  if (episode.state !== "downloading" && episode.watchedEarly !== undefined) {
    episode = { ...episode, watchedEarly: undefined };
  }
  return episode;
};

export class StoreService {
  private _store: KeyValueBacking;
  private _userStore: KeyValueBacking;
  /** Settles after the last requested change of the episode list. */
  private _episodeChange: Promise<void> = Promise.resolve();

  static getDefaultVaultPath(): AsyncResult<string, Error> {
    return getVideoFolder("Aniwari");
  }

  /**
   * Persists into the Tauri store files by default; pass other backings (e.g.
   * `MemoryBacking`) to use the store without Tauri.
   */
  constructor(backings?: { store: KeyValueBacking; user: KeyValueBacking }) {
    this._store =
      backings?.store ??
      new LazyStore("store.json", { autoSave: true, defaults: {} });
    this._userStore =
      backings?.user ??
      new LazyStore("user.json", { autoSave: true, defaults: {} });
  }

  async init(): Promise<StoreService> {
    const userStore = await this.getUserStore();
    // the path is empty if an earlier start could not find the default one
    if (!userStore?.vaultPath) {
      await this.setUserStore({
        ...userStore,
        vaultPath: await StoreService.getDefaultVaultPath().getOrDefault(""),
      });
    }

    return this;
  }

  async addAnimeToList(anime: AnimeListStore): Promise<void> {
    let animeList = await this.getAnimeList();
    if (animeList.some((a) => a.malId === anime.malId)) {
      console.error(`Anime ${anime.malId} already exists in the list`);
      return;
    }

    animeList = [...animeList, anime];

    await this._store.set(KEYS.ANIME_LIST, animeList);
    await this.setAnimeSetting({
      malId: anime.malId,
      mappingType: "single",
      searchString: `${anime.title} @ep`,
    });
  }

  async getAnimeList(): Promise<AnimeListStore[]> {
    const animeList =
      (await this._store.get<AnimeListStore[]>(KEYS.ANIME_LIST)) ?? [];
    return animeList;
  }

  async getAnime(malId: number): Promise<AnimeListStore | undefined> {
    const anime = await this.getAnimeList();
    return anime.find((a) => a.malId === malId);
  }

  async removeAnimeFromList(malId: number): Promise<void> {
    let animeList = await this.getAnimeList();
    if (!animeList.some((a) => a.malId === malId)) {
      console.error(`Anime ${malId} does not exist in the list`);
      return;
    }

    animeList = animeList.filter((a) => a.malId !== malId);
    await this._store.set(KEYS.ANIME_LIST, animeList);
  }

  async setAnimeVisibility(
    malId: number,
    visibility: AnimeListStore["visibility"],
  ): Promise<void> {
    const animeList = await this.getAnimeList();
    await this._store.set(
      KEYS.ANIME_LIST,
      animeList.map((a) => (a.malId === malId ? { ...a, visibility } : a)),
    );
  }

  async getAnimeSettingsList(): Promise<AnimeSettingStore[]> {
    const animeSettingList =
      (await this._store.get<AnimeSettingStore[]>(KEYS.ANIME_SETTING_LIST)) ??
      [];
    return animeSettingList;
  }

  async getAnimeSetting(malId: number): Promise<AnimeSettingStore | undefined> {
    const animeSettings = await this.getAnimeSettingsList();
    return animeSettings.find((setting) => setting.malId === malId);
  }

  async setAnimeSetting(animeSetting: AnimeSettingStore): Promise<void> {
    const animeSettings = await this.getAnimeSettingsList();
    const animeSettingsIndex = animeSettings.findIndex(
      (setting) => setting.malId === animeSetting.malId,
    );
    if (animeSettingsIndex < 0) {
      await this._store.set(KEYS.ANIME_SETTING_LIST, [
        ...animeSettings,
        animeSetting,
      ]);
    } else {
      animeSettings[animeSettingsIndex] = animeSetting;
      await this._store.set(KEYS.ANIME_SETTING_LIST, animeSettings);
    }
  }

  async getEpisodeList(): Promise<EpisodeStore[]> {
    const episodeList =
      (await this._store.get<EpisodeStore[]>(KEYS.EPISODE_LIST)) ?? [];
    return episodeList;
  }

  async getEpisode(
    malId: number,
    episodeId: number,
  ): Promise<EpisodeStore | undefined> {
    const episodeList = await this.getEpisodeList();
    return episodeList.find(
      (ep) => ep.malId === malId && ep.episodeId === episodeId,
    );
  }

  async getEpisodesByInfoHash(infoHash: string) {
    const episodeList = await this.getEpisodeList();
    return episodeList.filter((ep) => ep.torrentInfo?.infoHash === infoHash);
  }

  async getAnimeEpisodes(malId: number): Promise<EpisodeStore[]> {
    const episodeList = await this.getEpisodeList();
    return episodeList.filter((ep) => ep.malId === malId);
  }

  /**
   * Changes the episode list. A change reads the whole list and writes it back,
   * so they run one after another, otherwise they would undo each other.
   * Nothing is written if `change` returns the same list.
   */
  private _changeEpisodes(
    change: (episodes: EpisodeStore[]) => EpisodeStore[],
  ): Promise<void> {
    const result = this._episodeChange.then(async () => {
      const episodeList = await this.getEpisodeList();
      const nextList = change(episodeList);
      if (nextList !== episodeList) {
        await this._store.set(KEYS.EPISODE_LIST, nextList.map(normalize));
      }
    });
    // a failed change must not stop the following ones
    this._episodeChange = result.catch(() => undefined);
    return result;
  }

  /**
   * Replaces the stored episode. Prefer `updateEpisode` if it depends on what
   * is stored, as that may have changed since it was read.
   */
  async setEpisode(episode: EpisodeStore): Promise<void> {
    await this.updateEpisode(episode.malId, episode.episodeId, () => episode);
  }

  /** Updates one episode, which is `unset` if it is not stored yet. */
  async updateEpisode(
    malId: number,
    episodeId: number,
    update: (episode: EpisodeStore) => EpisodeStore,
  ): Promise<void> {
    await this._changeEpisodes((episodeList) => {
      const index = episodeList.findIndex(
        (ep) => ep.malId === malId && ep.episodeId === episodeId,
      );
      return index < 0
        ? [...episodeList, update({ state: "unset", malId, episodeId })]
        : episodeList.map((ep, i) => (i === index ? update(ep) : ep));
    });
  }

  /**
   * Updates the stored episodes in a single write, or in none if `update`
   * returns every episode unchanged.
   */
  async updateEpisodes(
    update: (episode: EpisodeStore) => EpisodeStore,
  ): Promise<void> {
    await this._changeEpisodes((episodeList) => {
      const nextList = episodeList.map(update);
      return nextList.some((episode, i) => episode !== episodeList[i])
        ? nextList
        : episodeList;
    });
  }

  /**
   * Overwrites the watched progress of the given anime (MAL id to watched
   * count): episodes 1 to count become watched, all the others unwatched.
   * Downloads are left alone. Returns how many anime were changed.
   */
  async setWatchedCounts(counts: Map<number, number>): Promise<number> {
    const changed = new Set<number>();
    const stored = new Map<number, Set<number>>();

    // a single write, since every one persists the whole episode list
    await this._changeEpisodes((episodeList) => {
      const nextList = episodeList.map((episode) => {
        const count = counts.get(episode.malId);
        if (count === undefined) return episode;

        const episodeIds = stored.get(episode.malId) ?? new Set<number>();
        episodeIds.add(episode.episodeId);
        stored.set(episode.malId, episodeIds);

        const watched = episode.episodeId <= count;
        if (watched !== !!episode.whenFinished) {
          changed.add(episode.malId);
        }
        return withWatched(episode, watched);
      });

      for (const [malId, count] of counts) {
        for (let episodeId = 1; episodeId <= count; episodeId++) {
          if (stored.get(malId)?.has(episodeId)) continue;
          changed.add(malId);
          nextList.push(withWatched({ state: "unset", malId, episodeId }, true));
        }
      }

      return nextList;
    });
    return changed.size;
  }

  /** The watchlist with its settings and progress, but without downloads. */
  async exportWatchlist(): Promise<WatchlistEntry[]> {
    const settings = new Map(
      (await this.getAnimeSettingsList()).map((s) => [s.malId, s]),
    );
    const watched = new Map<number, number[]>();
    for (const episode of await this.getEpisodeList()) {
      if (!episode.whenFinished) continue;
      watched.set(episode.malId, [
        ...(watched.get(episode.malId) ?? []),
        episode.episodeId,
      ]);
    }

    return (await this.getAnimeList()).map((anime) => {
      const setting = settings.get(anime.malId);
      return {
        ...anime,
        watched: watched.get(anime.malId) ?? [],
        mappingType: setting?.mappingType ?? "single",
        searchString: setting?.searchString,
        episodeCountOverride: setting?.episodeCountOverride,
        preferredTitleType: setting?.preferredTitleType,
        customTitle: setting?.customTitle,
      };
    });
  }

  /**
   * Adds the missing anime and marks episodes as watched. Nothing is removed or
   * unwatched, and anime that are already in the watchlist keep their settings.
   */
  async importWatchlist(
    entries: WatchlistEntry[],
  ): Promise<{ added: number; watched: number }> {
    const animeList = await this.getAnimeList();
    const known = new Set(animeList.map((a) => a.malId));
    const added = entries.filter((entry) => {
      const isNew = !known.has(entry.malId);
      known.add(entry.malId);
      return isNew;
    });

    if (added.length > 0) {
      const addedIds = new Set(added.map((entry) => entry.malId));
      // settings outlive the removal of their anime from the watchlist
      const settings = (await this.getAnimeSettingsList()).filter(
        (setting) => !addedIds.has(setting.malId),
      );
      await this._store.set(KEYS.ANIME_SETTING_LIST, [
        ...settings,
        ...added.map(
          (entry): AnimeSettingStore => ({
            malId: entry.malId,
            mappingType: entry.mappingType,
            searchString: entry.searchString ?? `${entry.title} @ep`,
            episodeCountOverride: entry.episodeCountOverride,
            preferredTitleType: entry.preferredTitleType,
            customTitle: entry.customTitle,
          }),
        ),
      ]);
      await this._store.set(KEYS.ANIME_LIST, [
        ...animeList,
        ...added.map(
          ({ malId, title, imageUrl, visibility, titleVariants }): AnimeListStore => ({
            malId,
            title,
            imageUrl,
            visibility,
            titleVariants,
          }),
        ),
      ]);
    }

    const toWatch = new Map<number, Set<number>>();
    for (const { malId, watched } of entries) {
      toWatch.set(
        malId,
        new Set([...(toWatch.get(malId) ?? []), ...watched]),
      );
    }
    let watched = 0;
    await this._changeEpisodes((episodes) => {
      const episodeList = episodes.map((episode) => {
        const isListed = toWatch.get(episode.malId)?.delete(episode.episodeId);
        if (!isListed || episode.whenFinished) return episode;
        watched++;
        return withWatched(episode, true);
      });
      for (const [malId, episodeIds] of toWatch) {
        for (const episodeId of episodeIds) {
          watched++;
          episodeList.push(
            withWatched({ state: "unset", malId, episodeId }, true),
          );
        }
      }
      return watched > 0 ? episodeList : episodes;
    });

    return { added: added.length, watched };
  }

  async getUserStore(): Promise<UserStore | undefined> {
    return await this._userStore.get(KEYS.USER);
  }

  async setUserStore(userStore: UserStore): Promise<void> {
    await this._userStore.set(KEYS.USER, userStore);
  }

  async setEpisodeFileMapping(
    malId: number,
    episodeId: number,
    targetFile?: string,
  ): Promise<void> {
    const episode = await this.getEpisode(malId, episodeId);
    if (!episode) {
      console.error(
        `Episode ${malId} - ${episodeId} does not exist in the list`,
      );
      return;
    }
    episode.targetFile = targetFile;
    await this.setEpisode(episode);
  }
}
