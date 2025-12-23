import { LazyStore } from "@tauri-apps/plugin-store";

export interface AnimeListStore {
  malId: number;
  title: string;
  imageUrl: string;
  hidden: boolean;
}

export interface AnimeSettingStore {
  malId: number;
  mappingType: "batch" | "single";
  searchString?: string;
}

const KEYS = {
  ANIME_LIST: "animeList",
  ANIME_SETTING_LIST: "animeSettingList",
};

export class StoreService {
  private store: LazyStore;

  constructor() {
    this.store = new LazyStore("store.json", { autoSave: true, defaults: {} });
  }

  async addAnimeToList(anime: AnimeListStore): Promise<void> {
    let animeList = await this.getAnimeList();
    if (animeList.some((a) => a.malId === anime.malId)) {
      console.error(`Anime ${anime.malId} already exists in the list`);
      return;
    }

    animeList = [...animeList, anime];

    await this.store.set(KEYS.ANIME_LIST, animeList);
    await this.setAnimeSetting({
      malId: anime.malId,
      mappingType: "single",
      searchString: `${anime.title} @ep`,
    });
  }

  async getAnimeList(): Promise<AnimeListStore[]> {
    const animeList =
      (await this.store.get<AnimeListStore[]>(KEYS.ANIME_LIST)) ?? [];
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
    await this.store.set(KEYS.ANIME_LIST, animeList);
  }

  async getAnimeSettingsList(): Promise<AnimeSettingStore[]> {
    const animeSettingList =
      (await this.store.get<AnimeSettingStore[]>(KEYS.ANIME_SETTING_LIST)) ??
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
      await this.store.set(KEYS.ANIME_SETTING_LIST, [
        ...animeSettings,
        animeSetting,
      ]);
    } else {
      animeSettings[animeSettingsIndex] = animeSetting;
      await this.store.set(KEYS.ANIME_SETTING_LIST, animeSettings);
    }
  }
}
