import {
  Anime,
  AnimeClient,
  AnimeSeason,
  BASE_URL,
  JikanResponse,
  SchedulesClient,
  SeasonsClient,
} from "@tutkli/jikan-ts";
import axios from "axios";
import axiosTauriApiAdapter from "axios-tauri-api-adapter";

function deduplicateAnime(response: JikanResponse<Anime[]>) {
  response.data = response.data.filter(
    (anime, index, self) =>
      index === self.findIndex((a) => a.mal_id === anime.mal_id),
  );
  return response;
}

export class JikanService {
  private _jikanClient: {
    anime: AnimeClient;
    schedules: SchedulesClient;
    seasons: SeasonsClient;
  };

  constructor() {
    const axiosInstance = axios.create({
      timeout: 5000,
      adapter: axiosTauriApiAdapter,
      baseURL: BASE_URL,
      headers: {
        "Content-Type": "application/json",
      },
    });

    const clientOptions = {
      enableLogging: process.env.NODE_ENV === "development",
      axiosInstance,
    };

    this._jikanClient = {
      anime: new AnimeClient(clientOptions),
      schedules: new SchedulesClient(clientOptions),
      seasons: new SeasonsClient(clientOptions),
    };
  }

  client() {
    return this._jikanClient;
  }

  async searchAnime(page: number, animeName: string) {
    const result = await this.client().anime.getAnimeSearch({
      q: animeName,
      page,
    });
    return deduplicateAnime(result);
  }

  async getAnimeById(id: number) {
    return await this.client().anime.getAnimeById(id);
  }

  async getEpisodes(page: number, id: number) {
    return await this.client().anime.getAnimeEpisodes(id, page);
  }

  async getSchedule(page = 1) {
    const result = await this.client().schedules.getSchedules({
      page,
      sfw: true,
    });
    return deduplicateAnime(result);
  }

  async getSeasonsList() {
    return await this.client().seasons.getSeasonsList();
  }

  async getSeasonAnime(year: number, season: AnimeSeason, page = 1) {
    const result = await this.client().seasons.getSeason(year, season, {
      page,
    });
    return deduplicateAnime(result);
  }
}
