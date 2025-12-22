import { LazyStore } from "@tauri-apps/plugin-store";

export interface AnimeListStore {
  malId: number;
  title: string;
  imageUrl: string;
  hidden: boolean;
}

const KEYS = {
  ANIME_LIST: "animeList",
};

export class StoreService {
  private store: LazyStore;

  constructor() {
    this.store = new LazyStore("store.json", { autoSave: true, defaults: {} });
  }

  async addAnimeToList(anime: AnimeListStore) {
    let animeList = await this.getAnimeList();
    if (animeList.some((a) => a.malId === anime.malId)) {
      console.error(`Anime ${anime.malId} already exists in the list`);
      return;
    }

    animeList = [...animeList, anime];

    await this.store.set(KEYS.ANIME_LIST, animeList);
  }

  async getAnimeList() {
    const animeList =
      (await this.store.get<AnimeListStore[]>(KEYS.ANIME_LIST)) ?? [];
    return animeList;
  }

  async removeAnimeFromList(malId: number) {
    let animeList = await this.getAnimeList();
    if (!animeList.some((a) => a.malId === malId)) {
      console.error(`Anime ${malId} does not exist in the list`);
      return;
    }

    animeList = animeList.filter((a) => a.malId !== malId);
    await this.store.set(KEYS.ANIME_LIST, animeList);
  }
}
