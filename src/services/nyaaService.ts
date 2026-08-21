import axios from "axios";
import { tauriHttpAdapter } from "@/lib/tauriHttpAdapter";
import { parse } from "node-html-parser";
import { AsyncResult, Result } from "typescript-result";
import { setupCache } from "axios-cache-interceptor";
import { OfflineError } from "@/lib/offline";
import type { StoreService } from "./storeService";

export enum SearchParams {
  query = "q",
  category = "c",
  filter = "f",
  sort = "s",
  order = "o",
  page = "[",
}

export enum Filter {
  NoFilter = "0",
  NoRemakes = "1",
  TrustedOnly = "2",
}

export enum Category {
  All = "0_0",
  Anime = "1_0",
  AnimeMusicVideo = "1_1",
  AnimeEnglish = "1_2",
  AnimeNonEnglish = "1_3",
  AnimeRaw = "1_4",
  Audio = "2_0",
  AudioLossless = "2_1",
  AudioLossy = "2_2",
  Literature = "3_0",
  LiteratureEnglish = "3_1",
  LiteratureNonEnglish = "3_2",
  LiteratureRaw = "3_3",
  LiveAction = "4_0",
  LiveActionEnglish = "4_1",
  LiveActionIdolPromotionalVideo = "4_2",
  LiveActionNonEnglish = "4_3",
  LiveActionRaw = "4_4",
  Pictures = "5_0",
  PicturesGraphics = "5_1",
  PicturesPhotoos = "5_2",
  Software = "6_0",
  SoftwareApplications = "6_1",
  SoftwareGames = "6_2",
}

export enum SortColumn {
  Comments = "comments",
  Size = "size",
  Date = "id",
  Seeders = "seeders",
  Leechers = "leechers",
  Downloads = "downloads",
}

export enum SortOrder {
  Ascending = "asc",
  Descending = "desc",
}

export interface Torrent {
  infoHash: string;
  title: string;
  category: Category;
  link: string;
  downloadLink: string;
  magnetLink: string;
  size: number;
  date: Date;
  seeders: number;
  leechers: number;
  totalDownloads: number;
  sizeString: string;
}

export interface SearchOptions {
  category?: Category;
  filter?: Filter;
  sort?: {
    column: SortColumn;
    order: SortOrder;
  };
  page?: number;
}

export interface SearchResponse {
  torrents: Torrent[];
  previous?: boolean;
  next?: boolean;
}

export class NyaaService {
  private _axiosInstance;
  private _baseUrl = "https://nyaa.si";

  constructor(private _storeService: StoreService) {
    this._axiosInstance = setupCache(
      axios.create({
        timeout: 5000,
        adapter: tauriHttpAdapter,
        responseType: "text",
        headers: {
          "Content-Type": "text/html",
        },
      }),
    );
  }

  parseBatchSearchString(searchString: string): string {
    const additionRegex = /@(ep|EP)(?:\+(\d+))?/g;
    return searchString.replace(additionRegex, "").replace(/\s+/g, " ").trim();
  }

  parseSearchString(searchString: string, episode: number): string {
    const additionRegex = /@(ep|EP)(?:\+(\d+))?/g;
    return searchString.replace(additionRegex, (_match, numberType, addStr) => {
      let episodeIndex = episode;
      if (addStr) {
        episodeIndex += parseInt(addStr as string, 10);
      }
      if (numberType === "ep") {
        return episodeIndex.toString().padStart(2, "0");
      } else {
        // 'EP'
        return episodeIndex.toString();
      }
    });
  }

  async search(
    query: string,
    options?: SearchOptions,
  ): Promise<SearchResponse> {
    // hard stop for offline mode: Nyaa must not be contacted at all
    if ((await this._storeService.getUserStore())?.offlineMode) {
      throw new OfflineError("Torrent search");
    }

    const url = new URL(this._baseUrl);

    url.searchParams.set(SearchParams.query, query);
    url.searchParams.set(
      SearchParams.category,
      options?.category || Category.All,
    );
    url.searchParams.set(
      SearchParams.filter,
      options?.filter || Filter.NoFilter,
    );

    if (options?.sort) {
      url.searchParams.set(SearchParams.sort, options.sort.column);
      url.searchParams.set(SearchParams.order, options.sort.order);
    }

    if (options?.page) {
      url.searchParams.set(SearchParams.page, options.page.toString());
    }

    const searchResponse: SearchResponse = { torrents: [] };

    const response = await this._axiosInstance.get(url.href);
    const document = parse(response.data as string);

    const rows = document.querySelectorAll("tbody tr");

    const previous = document
      .querySelector(".pagination li:first-child:not(.disabled) a")
      ?.getAttribute("href");
    const next = document
      .querySelector(".pagination li:last-child:not(.disabled) a")
      ?.getAttribute("href");

    searchResponse.previous = previous !== undefined;
    searchResponse.next = next !== undefined;

    rows.forEach((row) => {
      const category = row
        .querySelector("td:nth-child(1) a")
        ?.getAttribute("href")
        ?.split("=")[1];
      const titleLink = row.querySelector("td:nth-child(2) a:not(.comments)");
      const title = titleLink?.text ?? "";
      const link = this._baseUrl + (titleLink?.getAttribute("href") ?? "");
      const downloadLink =
        row
          .querySelector("td:nth-child(3) a:nth-child(1)")
          ?.getAttribute("href") ?? "";
      const magnetLink =
        row
          .querySelector("td:nth-child(3) a:nth-child(2)")
          ?.getAttribute("href") ?? "";
      const infoHash = magnetLink?.match(/btih:(.+?)&/)?.at(1) ?? "";
      const sizeString = row.querySelector("td:nth-child(4)")?.text ?? "0 KiB";
      const date = new Date(
        Number.parseInt(
          row
            .querySelector("td:nth-child(5)")
            ?.getAttribute("data-timestamp") ?? "0",
        ),
      );
      const seeders = Number.parseInt(
        row.querySelector("td:nth-child(6)")?.text ?? "0",
      );
      const leechers = Number.parseInt(
        row.querySelector("td:nth-child(7)")?.text ?? "0",
      );
      const totalDownloads = Number.parseInt(
        row.querySelector("td:nth-child(8)")?.text ?? "0",
      );

      const [sizeNumber, sizeUnit] = sizeString.split(" ");

      let size = Number.parseFloat(sizeNumber);

      switch (sizeUnit) {
        case "KiB":
          size *= 1000;
          break;
        case "MiB":
          size *= 1000000;
          break;
        case "GiB":
          size *= 1000000000;
          break;
        case "TiB":
          size *= 1000000000000;
          break;
      }

      searchResponse.torrents.push({
        infoHash,
        title,
        category: category as Category,
        link,
        downloadLink,
        magnetLink,
        size,
        date,
        seeders,
        leechers,
        totalDownloads,
        sizeString,
      });
    });

    return searchResponse;
  }

  searchForAnime(
    searchText: string,
    page: number,
  ): AsyncResult<SearchResponse, Error> {
    return Result.fromAsyncCatching(
      this.search(searchText, {
        page,
        category: Category.AnimeEnglish,
        sort: {
          column: SortColumn.Date,
          order: SortOrder.Descending,
        },
      }),
    );
  }
}
