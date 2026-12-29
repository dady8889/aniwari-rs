import {
  Anime,
  AnimeClient,
  AnimeEpisode,
  GenresClient,
  JikanResponse,
  loggingAfterResponse,
  loggingBeforeError,
  loggingBeforeRequest,
  SchedulesClient,
  SeasonsClient,
} from "@tutkli/jikan-ts";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import ky from "ky";
import type {
  AiringStatus,
  AnimeInfo,
  AnimeProvider,
  EpisodeInfo,
  Paginated,
  Season,
  SeasonListEntry,
} from "./types";

/**
 * Tenrai, a public API that follows the Jikan v4 schema. The original
 * api.jikan.moe is deprecated.
 */
export const DEFAULT_JIKAN_URL = "https://api.tenrai.org/v1";

/** Normalize Jikan broadcast days ("Mondays") to weekday names ("Monday"). */
const normalizeBroadcastDay = (day?: string | null) =>
  day ? day.replace(/s$/i, "") : undefined;

const STATUSES: Record<string, AiringStatus | undefined> = {
  "Not yet aired": "upcoming",
  "Currently Airing": "airing",
  "Finished Airing": "finished",
};

function toAnimeInfo(anime: Anime): AnimeInfo {
  const titles = anime.titles?.length
    ? anime.titles
    : [{ type: "Default", title: anime.title ?? anime.title_japanese ?? "" }];

  return {
    malId: anime.mal_id,
    url: anime.url,
    imageUrl: anime.images.jpg.image_url,
    titles,
    synopsis: anime.synopsis ?? undefined,
    episodes: anime.episodes ?? undefined,
    status: STATUSES[anime.status ?? ""],
    season: anime.season ?? undefined,
    year: anime.year ?? undefined,
    broadcastDay: normalizeBroadcastDay(anime.broadcast?.day),
    broadcastTime: anime.broadcast?.time ?? undefined,
    airedFrom: anime.aired?.from ?? undefined,
    genres: anime.genres?.map((genre) => genre.name) ?? [],
    tags: [
      anime.genres,
      anime.explicit_genres,
      anime.themes,
      anime.demographics,
    ].flatMap((group) => group?.map((tag) => tag.name) ?? []),
  };
}

function toEpisodeInfo(episode: AnimeEpisode): EpisodeInfo {
  return {
    number: episode.mal_id,
    title:
      episode.title || episode.title_romanji || episode.title_japanese || "",
    aired: episode.aired ?? undefined,
    filler: !!episode.filler,
    recap: !!episode.recap,
  };
}

function toAnimePage(response: JikanResponse<Anime[]>): Paginated<AnimeInfo> {
  const seen = new Set<number>();
  const items: AnimeInfo[] = [];
  for (const anime of response.data) {
    if (!seen.has(anime.mal_id)) {
      seen.add(anime.mal_id);
      items.push(toAnimeInfo(anime));
    }
  }
  return { items, hasNextPage: response.pagination?.has_next_page ?? false };
}

export class JikanProvider implements AnimeProvider {
  /** Tenrai allows 4 requests per second and 120 per minute. */
  readonly pageDelayMs = 500;

  private _client: {
    anime: AnimeClient;
    genres: GenresClient;
    schedules: SchedulesClient;
    seasons: SeasonsClient;
  };

  constructor(baseUrl?: string) {
    const enableLogging = process.env.NODE_ENV === "development";

    // jikan-ts 3 uses ky; route its requests through the Tauri HTTP plugin
    // (bypasses webview CORS), as the axios adapter did before.
    const kyInstance = ky.create({
      prefixUrl: baseUrl?.trim() || DEFAULT_JIKAN_URL,
      timeout: 5000,
      retry: 0,
      fetch: tauriFetch,
      headers: {
        "Content-Type": "application/json",
      },
      hooks: enableLogging
        ? {
            beforeRequest: [loggingBeforeRequest],
            afterResponse: [loggingAfterResponse],
            beforeError: [loggingBeforeError],
          }
        : {},
    });

    const clientOptions = { enableLogging, kyInstance };

    this._client = {
      anime: new AnimeClient(clientOptions),
      genres: new GenresClient(clientOptions),
      schedules: new SchedulesClient(clientOptions),
      seasons: new SeasonsClient(clientOptions),
    };
  }

  async searchAnime(page: number, animeName: string) {
    return toAnimePage(
      await this._client.anime.getAnimeSearch({ q: animeName, page }),
    );
  }

  async getAnimeById(malId: number) {
    const response = await this._client.anime.getAnimeById(malId);
    return toAnimeInfo(response.data);
  }

  async getEpisodes(page: number, malId: number) {
    const response = await this._client.anime.getAnimeEpisodes(malId, page);
    return {
      items: response.data.map(toEpisodeInfo),
      hasNextPage: response.pagination?.has_next_page ?? false,
    };
  }

  async getSchedule(page: number) {
    return toAnimePage(
      await this._client.schedules.getSchedules({ page, sfw: true }),
    );
  }

  async getSeasonsList(): Promise<SeasonListEntry[]> {
    const response = await this._client.seasons.getSeasonsList();
    return response.data.map((entry) => ({
      year: entry.year,
      seasons: entry.seasons,
    }));
  }

  /** Without a filter, the endpoint also returns themes and demographics. */
  async getTags() {
    const response = await this._client.genres.getAnimeGenres();
    return [...new Set(response.data.map((genre) => genre.name))];
  }

  async getSeasonAnime(year: number, season: Season, page: number) {
    return toAnimePage(
      await this._client.seasons.getSeason(year, season, { page }),
    );
  }
}
