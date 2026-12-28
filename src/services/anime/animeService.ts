import type { StoreService } from "../storeService";
import { OfflineError } from "@/lib/offline";
import { AniListProvider } from "./anilistProvider";
import { JikanProvider } from "./jikanProvider";
import type {
  AnimeApiProvider,
  AnimeInfo,
  AnimeProvider,
  EpisodeInfo,
  Paginated,
  Season,
  SeasonListEntry,
} from "./types";

/**
 * Facade over the metadata providers. Reads the provider choice and custom
 * API URL from the user store and rebuilds the active provider whenever
 * either setting changes.
 */
export class AnimeService {
  private _provider?: AnimeProvider;
  private _configKey?: string;

  constructor(private _storeService: StoreService) {}

  private async provider(): Promise<AnimeProvider> {
    const userStore = await this._storeService.getUserStore();

    // hard stop for offline mode: no provider may ever be reached, no matter
    // which caller slipped through the UI level guards
    if (userStore?.offlineMode) {
      throw new OfflineError("Anime metadata");
    }

    const type: AnimeApiProvider = userStore?.apiProvider ?? "jikan";
    const customUrl = userStore?.apiCustomUrls?.[type]?.trim() || undefined;

    const configKey = `${type}|${customUrl ?? ""}`;
    if (!this._provider || this._configKey !== configKey) {
      this._provider =
        type === "anilist"
          ? new AniListProvider(customUrl)
          : new JikanProvider(customUrl);
      this._configKey = configKey;
    }
    return this._provider;
  }

  async getPageDelayMs(): Promise<number> {
    return (await this.provider()).pageDelayMs;
  }

  async searchAnime(
    page: number,
    animeName: string,
  ): Promise<Paginated<AnimeInfo>> {
    return (await this.provider()).searchAnime(page, animeName);
  }

  async getAnimeById(malId: number): Promise<AnimeInfo> {
    return (await this.provider()).getAnimeById(malId);
  }

  async getEpisodes(
    page: number,
    malId: number,
  ): Promise<Paginated<EpisodeInfo>> {
    return (await this.provider()).getEpisodes(page, malId);
  }

  async getSchedule(page: number): Promise<Paginated<AnimeInfo>> {
    return (await this.provider()).getSchedule(page);
  }

  async getSeasonsList(): Promise<SeasonListEntry[]> {
    return (await this.provider()).getSeasonsList();
  }

  async getTags(): Promise<string[]> {
    return (await this.provider()).getTags();
  }

  async getSeasonAnime(
    year: number,
    season: Season,
    page: number,
  ): Promise<Paginated<AnimeInfo>> {
    return (await this.provider()).getSeasonAnime(year, season, page);
  }
}
