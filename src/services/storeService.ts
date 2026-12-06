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
  hidden: boolean;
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
}

const KEYS = {
  ANIME_LIST: "animeList",
  ANIME_SETTING_LIST: "animeSettingList",
  EPISODE_LIST: "episodeList",
  USER: "user",
} as const;

export class StoreService {
  private _store: KeyValueBacking;
  private _userStore: KeyValueBacking;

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
    if (!userStore) {
      await this.setUserStore({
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

  async setEpisode(episode: EpisodeStore): Promise<void> {
    const episodeList = await this.getEpisodeList();
    const episodeIndex = episodeList.findIndex(
      (ep) => ep.malId === episode.malId && ep.episodeId === episode.episodeId,
    );
    if (episodeIndex < 0) {
      await this._store.set(KEYS.EPISODE_LIST, [...episodeList, episode]);
    } else {
      episodeList[episodeIndex] = episode;
      await this._store.set(KEYS.EPISODE_LIST, episodeList);
    }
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
