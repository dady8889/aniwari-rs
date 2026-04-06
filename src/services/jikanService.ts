import { AnimeClient, BASE_URL } from "@tutkli/jikan-ts";
import axios from "axios";
import axiosTauriApiAdapter from "axios-tauri-api-adapter";

export class JikanService {
  private _jikanClient;

  constructor() {
    this._jikanClient = {
      anime: new AnimeClient({
        enableLogging: process.env.NODE_ENV === "development",
        axiosInstance: axios.create({
          timeout: 5000,
          adapter: axiosTauriApiAdapter,
          baseURL: BASE_URL,
          headers: {
            "Content-Type": "application/json",
          },
        }),
      }),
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

    // Deduplicate results
    result.data = result.data.filter(
      (anime, index, self) =>
        index === self.findIndex((a) => a.mal_id === anime.mal_id),
    );

    return result;
  }

  async getAnimeById(id: number) {
    return await this.client().anime.getAnimeById(id);
  }

  async getEpisodes(page: number, id: number) {
    return await this.client().anime.getAnimeEpisodes(id, page);
  }
}
