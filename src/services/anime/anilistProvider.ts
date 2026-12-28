import axios, { type AxiosInstance } from "axios";
import { tauriHttpAdapter } from "@/lib/tauriHttpAdapter";
import { KitsuClient } from "./kitsuClient";
import type {
  AiringStatus,
  AnimeInfo,
  AnimeProvider,
  AnimeTitle,
  EpisodeInfo,
  Paginated,
  Season,
  SeasonListEntry,
} from "./types";
import { SEASONS } from "./types";

const ANILIST_BASE_URL = "https://graphql.anilist.co";
/** First year with entries on AniList; used for the generated seasons list. */
const FIRST_SEASON_YEAR = 1960;
/**
 * Maximum number of airingSchedule pages (50 episodes each) fetched per anime.
 * Guards long-runners against AniList's 30 requests/minute rate limit; dates
 * beyond the cap are predicted by the UI instead.
 */
const MAX_AIRING_SCHEDULE_PAGES = 6;
const INTERNAL_PAGE_DELAY_MS = 300;
/** Tags ranked lower (in percent, voted by users) barely describe the show. */
const MIN_TAG_RANK = 20;

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

interface AniListDate {
  year?: number | null;
  month?: number | null;
  day?: number | null;
}

interface AniListMedia {
  idMal?: number | null;
  siteUrl?: string | null;
  title?: {
    romaji?: string | null;
    english?: string | null;
    native?: string | null;
  } | null;
  synonyms?: (string | null)[] | null;
  coverImage?: { large?: string | null } | null;
  description?: string | null;
  episodes?: number | null;
  season?: string | null;
  seasonYear?: number | null;
  startDate?: AniListDate | null;
  genres?: (string | null)[] | null;
  tags?:
    | ({
        name: string;
        rank?: number | null;
        isMediaSpoiler?: boolean | null;
      } | null)[]
    | null;
  status?: string | null;
  nextAiringEpisode?: {
    airingAt?: number | null;
    episode?: number | null;
  } | null;
}

interface AniListPage {
  pageInfo: { hasNextPage: boolean };
  media: AniListMedia[];
}

interface AniListAiringSchedule {
  pageInfo: { hasNextPage: boolean };
  nodes: { episode: number; airingAt: number }[];
}

interface AniListEpisodeMedia {
  episodes?: number | null;
  streamingEpisodes?: ({ title?: string | null } | null)[] | null;
  airingSchedule?: AniListAiringSchedule | null;
}

const MEDIA_FIELDS = `
  idMal
  siteUrl
  title { romaji english native }
  synonyms
  coverImage { large }
  description
  episodes
  season
  seasonYear
  startDate { year month day }
  genres
  tags { name rank isMediaSpoiler }
  status
  nextAiringEpisode { airingAt episode }
`;

const SEARCH_QUERY = `
query ($page: Int, $search: String) {
  Page(page: $page, perPage: 25) {
    pageInfo { hasNextPage }
    media(search: $search, type: ANIME, isAdult: false) { ${MEDIA_FIELDS} }
  }
}`;

const BY_MAL_ID_QUERY = `
query ($malId: Int) {
  Media(idMal: $malId, type: ANIME) { ${MEDIA_FIELDS} }
}`;

const SEASON_QUERY = `
query ($page: Int, $season: MediaSeason, $year: Int) {
  Page(page: $page, perPage: 50) {
    pageInfo { hasNextPage }
    media(season: $season, seasonYear: $year, type: ANIME, isAdult: false, sort: POPULARITY_DESC) { ${MEDIA_FIELDS} }
  }
}`;

const SCHEDULE_QUERY = `
query ($page: Int) {
  Page(page: $page, perPage: 50) {
    pageInfo { hasNextPage }
    media(status: RELEASING, type: ANIME, isAdult: false, sort: POPULARITY_DESC) { ${MEDIA_FIELDS} }
  }
}`;

const TAGS_QUERY = `
query {
  GenreCollection
  MediaTagCollection { name isAdult }
}`;

const EPISODES_QUERY = `
query ($malId: Int, $page: Int) {
  Media(idMal: $malId, type: ANIME) {
    episodes
    streamingEpisodes { title }
    airingSchedule(page: $page, perPage: 50) {
      pageInfo { hasNextPage }
      nodes { episode airingAt }
    }
  }
}`;

const delay = (ms: number) =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** Strips the HTML markup AniList embeds in descriptions. */
function stripHtml(html?: string | null): string | undefined {
  if (!html) {
    return undefined;
  }
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .trim();
}

function toIsoDate(date?: AniListDate | null): string | undefined {
  if (!date?.year || !date.month || !date.day) {
    return undefined;
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.year}-${pad(date.month)}-${pad(date.day)}`;
}

function weekdayOf(date: Date): string {
  return WEEKDAYS[date.getDay()];
}

function toBroadcastDay(media: AniListMedia): string | undefined {
  if (media.nextAiringEpisode?.airingAt) {
    return weekdayOf(new Date(media.nextAiringEpisode.airingAt * 1000));
  }
  // Fall back to the premiere weekday; episodes typically air weekly.
  const start = media.startDate;
  if (start?.year && start.month && start.day) {
    return weekdayOf(new Date(start.year, start.month - 1, start.day));
  }
  return undefined;
}

const STATUSES: Record<string, AiringStatus | undefined> = {
  NOT_YET_RELEASED: "upcoming",
  RELEASING: "airing",
  FINISHED: "finished",
};

function toAnimeInfo(media: AniListMedia): AnimeInfo | undefined {
  if (!media.idMal) {
    return undefined;
  }

  const titles: AnimeTitle[] = [];
  if (media.title?.romaji) {
    titles.push({ type: "Default", title: media.title.romaji });
  }
  if (media.title?.english) {
    titles.push({ type: "English", title: media.title.english });
  }
  if (media.title?.native) {
    titles.push({ type: "Japanese", title: media.title.native });
  }
  for (const synonym of media.synonyms ?? []) {
    if (synonym) {
      titles.push({ type: "Synonym", title: synonym });
    }
  }

  const genres = (media.genres ?? []).filter(
    (genre): genre is string => !!genre,
  );
  // Spoilers are left out, filtering by them would give them away
  const tags = (media.tags ?? []).flatMap((tag) =>
    tag && !tag.isMediaSpoiler && (tag.rank ?? 0) >= MIN_TAG_RANK
      ? [tag.name]
      : [],
  );

  return {
    malId: media.idMal,
    url: media.siteUrl ?? undefined,
    imageUrl: media.coverImage?.large ?? "",
    titles,
    synopsis: stripHtml(media.description),
    episodes: media.episodes ?? undefined,
    airedEpisodes: media.nextAiringEpisode?.episode
      ? media.nextAiringEpisode.episode - 1
      : undefined,
    status: STATUSES[media.status ?? ""],
    season: (media.season?.toLowerCase() as Season) ?? undefined,
    year: media.seasonYear ?? media.startDate?.year ?? undefined,
    broadcastDay: toBroadcastDay(media),
    airedFrom: toIsoDate(media.startDate),
    genres,
    tags: [...genres, ...tags],
  };
}

function toAnimePage(page: AniListPage): Paginated<AnimeInfo> {
  const seen = new Set<number>();
  const items: AnimeInfo[] = [];
  for (const media of page.media) {
    const anime = toAnimeInfo(media);
    if (anime && !seen.has(anime.malId)) {
      seen.add(anime.malId);
      items.push(anime);
    }
  }
  return { items, hasNextPage: page.pageInfo.hasNextPage };
}

/** Parses streaming episode titles like "Episode 12 - The Title". */
function parseStreamingTitles(
  streamingEpisodes: AniListEpisodeMedia["streamingEpisodes"],
): Map<number, string> {
  const titles = new Map<number, string>();
  for (const episode of streamingEpisodes ?? []) {
    const match = episode?.title?.match(/^Episode\s+(\d+)\s*-\s*(.+)$/i);
    if (match) {
      titles.set(parseInt(match[1], 10), match[2].trim());
    }
  }
  return titles;
}

interface EpisodeSourceState {
  /** Air dates by episode number, collected from the AniList airing schedule. */
  datesByNumber: Map<number, string>;
  /** True when Kitsu drives episode pagination (no streaming titles on AniList). */
  useKitsu: boolean;
}

export class AniListProvider implements AnimeProvider {
  /** AniList allows 30 requests/minute while its rate limit is degraded. */
  readonly pageDelayMs = 700;

  private _axios: AxiosInstance;
  private _kitsu = new KitsuClient();
  private _episodeState = new Map<number, EpisodeSourceState>();

  constructor(baseUrl?: string) {
    this._axios = axios.create({
      timeout: 10000,
      adapter: tauriHttpAdapter,
      baseURL: baseUrl?.trim() || ANILIST_BASE_URL,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
    });
  }

  private async query<T>(
    query: string,
    variables: Record<string, unknown>,
  ): Promise<T> {
    const response = await this._axios.post<{
      data?: T;
      errors?: { message: string }[];
    }>("", JSON.stringify({ query, variables }));

    if (response.data.errors?.length) {
      throw new Error(response.data.errors[0].message);
    }
    if (!response.data.data) {
      throw new Error("Empty AniList response");
    }
    return response.data.data;
  }

  async searchAnime(page: number, animeName: string) {
    const data = await this.query<{ Page: AniListPage }>(SEARCH_QUERY, {
      page,
      search: animeName,
    });
    return toAnimePage(data.Page);
  }

  async getAnimeById(malId: number) {
    const data = await this.query<{ Media: AniListMedia }>(BY_MAL_ID_QUERY, {
      malId,
    });
    const anime = toAnimeInfo(data.Media);
    if (!anime) {
      throw new Error(`Anime with MAL id ${malId} not found on AniList`);
    }
    return anime;
  }

  async getSchedule(page: number) {
    const data = await this.query<{ Page: AniListPage }>(SCHEDULE_QUERY, {
      page,
    });
    return toAnimePage(data.Page);
  }

  async getSeasonAnime(year: number, season: Season, page: number) {
    const data = await this.query<{ Page: AniListPage }>(SEASON_QUERY, {
      page,
      season: season.toUpperCase(),
      year,
    });
    return toAnimePage(data.Page);
  }

  /** AniList has no seasons index; generate the plausible range instead. */
  getSeasonsList(): Promise<SeasonListEntry[]> {
    const currentYear = new Date().getFullYear();
    const entries: SeasonListEntry[] = [];
    for (let year = FIRST_SEASON_YEAR; year <= currentYear + 1; year++) {
      entries.push({ year, seasons: [...SEASONS] });
    }
    return Promise.resolve(entries);
  }

  async getTags() {
    const data = await this.query<{
      GenreCollection: string[];
      MediaTagCollection: { name: string; isAdult?: boolean | null }[];
    }>(TAGS_QUERY, {});
    return [
      ...new Set([
        ...data.GenreCollection,
        ...data.MediaTagCollection.filter((tag) => !tag.isAdult).map(
          (tag) => tag.name,
        ),
      ]),
    ];
  }

  /**
   * Episode strategy: air dates come from the AniList airing schedule and
   * titles from its streaming episodes. When no streaming titles exist, Kitsu
   * provides titles and dates instead, paginated 20 per page.
   */
  async getEpisodes(
    page: number,
    malId: number,
  ): Promise<Paginated<EpisodeInfo>> {
    const state = this._episodeState.get(malId);
    if (page === 1 || !state) {
      return await this.getFirstEpisodePage(malId);
    }

    if (!state.useKitsu) {
      // AniList mode returns everything on the first page.
      return { items: [], hasNextPage: false };
    }

    const kitsuPage = await this._kitsu.getEpisodes(page, malId);
    if (!kitsuPage) {
      return { items: [], hasNextPage: false };
    }
    return {
      items: kitsuPage.items.map((episode) => ({
        ...episode,
        aired: episode.aired ?? state.datesByNumber.get(episode.number),
      })),
      hasNextPage: kitsuPage.hasNextPage,
    };
  }

  private async getFirstEpisodePage(
    malId: number,
  ): Promise<Paginated<EpisodeInfo>> {
    const media = await this.query<{ Media: AniListEpisodeMedia }>(
      EPISODES_QUERY,
      { malId, page: 1 },
    );

    const datesByNumber = new Map<number, string>();
    const collectDates = (schedule?: AniListAiringSchedule | null) => {
      for (const node of schedule?.nodes ?? []) {
        datesByNumber.set(
          node.episode,
          new Date(node.airingAt * 1000).toISOString(),
        );
      }
    };

    collectDates(media.Media.airingSchedule);
    let hasMoreDates = media.Media.airingSchedule?.pageInfo.hasNextPage;
    for (
      let schedulePage = 2;
      hasMoreDates && schedulePage <= MAX_AIRING_SCHEDULE_PAGES;
      schedulePage++
    ) {
      await delay(INTERNAL_PAGE_DELAY_MS);
      const more = await this.query<{ Media: AniListEpisodeMedia }>(
        EPISODES_QUERY,
        { malId, page: schedulePage },
      );
      collectDates(more.Media.airingSchedule);
      hasMoreDates = more.Media.airingSchedule?.pageInfo.hasNextPage;
    }

    const titlesByNumber = parseStreamingTitles(media.Media.streamingEpisodes);

    if (titlesByNumber.size === 0) {
      // No streaming titles on AniList; try Kitsu for titles and dates.
      const kitsuPage = await this._kitsu
        .getEpisodes(1, malId)
        .catch(() => undefined);
      if (kitsuPage && kitsuPage.items.length > 0) {
        this._episodeState.set(malId, { datesByNumber, useKitsu: true });
        return {
          items: kitsuPage.items.map((episode) => ({
            ...episode,
            aired: episode.aired ?? datesByNumber.get(episode.number),
          })),
          hasNextPage: kitsuPage.hasNextPage,
        };
      }
    }

    this._episodeState.set(malId, { datesByNumber, useKitsu: false });

    const numbers = new Set<number>([
      ...datesByNumber.keys(),
      ...titlesByNumber.keys(),
    ]);
    const items = [...numbers]
      .sort((a, b) => a - b)
      .map((number) => ({
        number,
        title: titlesByNumber.get(number) ?? "",
        aired: datesByNumber.get(number),
        filler: false,
        recap: false,
      }));

    return { items, hasNextPage: false };
  }
}
