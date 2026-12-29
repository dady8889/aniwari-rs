export const SEASONS = ["winter", "spring", "summer", "fall"] as const;
export type Season = (typeof SEASONS)[number];

export type AnimeApiProvider = "jikan" | "anilist";

export interface AnimeTitle {
  /** "Default" | "English" | "Japanese" | "Synonym" */
  type: string;
  title: string;
}

export type AiringStatus = "upcoming" | "airing" | "finished";

export interface AnimeInfo {
  malId: number;
  /** Link to the anime page on the provider's site (MAL, AniList). */
  url?: string;
  imageUrl: string;
  titles: AnimeTitle[];
  synopsis?: string;
  /** Total number of episodes, if known. */
  episodes?: number;
  /** Number of episodes that have aired, if the provider tells. */
  airedEpisodes?: number;
  /** Absent in data cached by versions that did not store it. */
  status?: AiringStatus;
  season?: Season;
  year?: number;
  /** Weekday the show airs on in Japan, normalized to e.g. "Monday". */
  broadcastDay?: string;
  /**
   * Time the show airs at in Japan, e.g. "00:30". Absent when it is unknown, and
   * in data cached by versions that did not store it.
   */
  broadcastTime?: string;
  /** ISO date the show started airing. */
  airedFrom?: string;
  genres: string[];
  /**
   * Everything the show can be filtered by: the genres and, depending on the
   * provider, also themes, demographics etc. Absent in data cached by versions
   * that did not store it.
   */
  tags?: string[];
}

export interface EpisodeInfo {
  number: number;
  /** Empty string when the title is unknown. */
  title: string;
  /** ISO date, absent when the air date is unknown. */
  aired?: string;
  filler: boolean;
  recap: boolean;
}

export interface Paginated<T> {
  items: T[];
  hasNextPage: boolean;
}

export interface SeasonListEntry {
  year: number;
  seasons: Season[];
}

export interface AnimeProvider {
  /** Minimum delay between consecutive paginated requests. */
  readonly pageDelayMs: number;
  searchAnime(page: number, animeName: string): Promise<Paginated<AnimeInfo>>;
  getAnimeById(malId: number): Promise<AnimeInfo>;
  getEpisodes(page: number, malId: number): Promise<Paginated<EpisodeInfo>>;
  getSchedule(page: number): Promise<Paginated<AnimeInfo>>;
  getSeasonsList(): Promise<SeasonListEntry[]>;
  /** All tags known to the provider, matching {@link AnimeInfo.tags}. */
  getTags(): Promise<string[]>;
  getSeasonAnime(
    year: number,
    season: Season,
    page: number,
  ): Promise<Paginated<AnimeInfo>>;
}
