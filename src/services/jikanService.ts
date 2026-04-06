import { AnimeClient, BASE_URL } from "@tutkli/jikan-ts";
import axios from "axios";
import axiosTauriApiAdapter from "axios-tauri-api-adapter";
import { Result } from "typescript-result";

export class ApiError extends Error {
  readonly type = "api-error";
}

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

  searchAnime(page: number, animeName: string) {
    const fetchResult = Result.try(
      () =>
        this.client().anime.getAnimeSearch({
          q: animeName,
          // sort: "desc",
          // order_by: "mal_id",
          page,
        }),
      (error) =>
        new ApiError("Failed to fetch anime data for query.", { cause: error }),
    );

    return Result.fromAsync(
      fetchResult.map((result) => {
        // Sort from Jikan doesn't work correctly, need to do it manually
        // result.data.sort((a, b) => a.mal_id - b.mal_id);

        // Duplicities, for some reason
        result.data = result.data.filter(
          (anime, index, self) =>
            index === self.findIndex((a) => a.mal_id === anime.mal_id),
        );

        return result;
      }),
    );
  }

  getAnimeById(id: number) {
    const fetchResult = Result.try(
      () => this.client().anime.getAnimeById(id),
      (error) => new ApiError("Failed to fetch anime by ID.", { cause: error }),
    );

    return Result.fromAsync(fetchResult);
  }

  getEpisodes(page: number, id: number) {
    const fetchResult = Result.try(
      () => this.client().anime.getAnimeEpisodes(id, page),
      (error) =>
        new ApiError("Failed to fetch episodes data.", { cause: error }),
    );

    return Result.fromAsync(fetchResult);
  }
}
