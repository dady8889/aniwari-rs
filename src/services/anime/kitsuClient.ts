import axios, { type AxiosInstance } from "axios";
import { tauriHttpAdapter } from "@/lib/tauriHttpAdapter";
import type { EpisodeInfo, Paginated } from "./types";

const KITSU_BASE_URL = "https://kitsu.io/api/edge";
const PAGE_SIZE = 20;

interface KitsuMappingResponse {
  data: {
    relationships?: {
      item?: { data?: { type: string; id: string } | null };
    };
  }[];
  included?: { type: string; id: string }[];
}

interface KitsuEpisodesResponse {
  data: {
    attributes: {
      canonicalTitle?: string | null;
      number?: number | null;
      relativeNumber?: number | null;
      airdate?: string | null;
    };
  }[];
  links?: { next?: string };
}

/**
 * Minimal Kitsu client used as an episode-title fallback for anime that have
 * no streaming episode data on AniList. Kitsu reads require no authentication.
 */
export class KitsuClient {
  private _axios: AxiosInstance;
  private _kitsuIdByMalId = new Map<number, string | undefined>();

  constructor() {
    this._axios = axios.create({
      timeout: 5000,
      adapter: tauriHttpAdapter,
      baseURL: KITSU_BASE_URL,
      headers: {
        Accept: "application/vnd.api+json",
      },
    });
  }

  /** Resolves a MAL id to a Kitsu anime id via Kitsu's external-site mappings. */
  private async resolveKitsuId(malId: number): Promise<string | undefined> {
    if (this._kitsuIdByMalId.has(malId)) {
      return this._kitsuIdByMalId.get(malId);
    }

    const response = await this._axios.get<KitsuMappingResponse>("/mappings", {
      params: {
        "filter[externalSite]": "myanimelist/anime",
        "filter[externalId]": String(malId),
        include: "item",
      },
    });

    const mapping = response.data.data?.[0];
    const item =
      mapping?.relationships?.item?.data ??
      response.data.included?.find((resource) => resource.type === "anime");
    const kitsuId = item?.type === "anime" ? item.id : undefined;

    this._kitsuIdByMalId.set(malId, kitsuId);
    return kitsuId;
  }

  /**
   * Fetches one page (20 items) of episodes for the given MAL id. Returns
   * undefined when the anime has no Kitsu mapping.
   */
  async getEpisodes(
    page: number,
    malId: number,
  ): Promise<Paginated<EpisodeInfo> | undefined> {
    const kitsuId = await this.resolveKitsuId(malId);
    if (!kitsuId) {
      return undefined;
    }

    const response = await this._axios.get<KitsuEpisodesResponse>(
      `/anime/${kitsuId}/episodes`,
      {
        params: {
          "page[limit]": String(PAGE_SIZE),
          "page[offset]": String((page - 1) * PAGE_SIZE),
          sort: "number",
        },
      },
    );

    const items: EpisodeInfo[] = [];
    for (const episode of response.data.data) {
      const number =
        episode.attributes.number ?? episode.attributes.relativeNumber;
      if (!number || number < 1) {
        continue;
      }
      items.push({
        number,
        title: episode.attributes.canonicalTitle ?? "",
        aired: episode.attributes.airdate ?? undefined,
        filler: false,
        recap: false,
      });
    }

    return { items, hasNextPage: !!response.data.links?.next };
  }
}
