import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import type { MalAnimeEntry } from "@/lib/tauri";
import type { AnimeService } from "./anime/animeService";
import type { CacheService } from "./cacheService";
import { MalService } from "./malService";
import { createInMemoryStoreService } from "./storeBacking";
import type { EpisodeStore, StoreService } from "./storeService";

const torrentInfo = { title: "T", magnetUri: "magnet:?", infoHash: "hash" };
const whenFinished = new Date("2026-01-01T00:00:00Z");

const entry = (anime_id: number, num_watched_episodes: number) => ({
  status: 1,
  anime_id,
  num_watched_episodes,
});

/** Serves the MAL list in pages, optionally failing the first requests. */
const mockMal = (
  list: MalAnimeEntry[],
  { pageSize = 300, failures = 0 } = {},
) => {
  const calls: string[] = [];
  mockIPC((cmd, args) => {
    calls.push(cmd);
    if (cmd === "mal_refresh_session") {
      return { csrf_token: "fresh", username: "user" };
    }
    if (cmd === "mal_get_anime_list") {
      if (failures-- > 0) throw new Error("rejected");
      const { offset, status } = args as { offset: number; status: number };
      expect(status).toBe(7);
      return list.slice(offset, offset + pageSize);
    }
    if (cmd === "plugin:log|log") return;
    throw new Error(`Unexpected command ${cmd}`);
  });
  return calls;
};

const createStore = async (
  animeIds: number[],
  episodes: EpisodeStore[] = [],
) => {
  const store = createInMemoryStoreService();
  await store.setUserStore({
    vaultPath: "D:/Anime",
    malSessionId: "session",
    malCsrfToken: "csrf",
    malUsername: "user",
  });
  for (const malId of animeIds) {
    await store.addAnimeToList({
      malId,
      title: `Anime ${malId}`,
      imageUrl: "",
      hidden: false,
    });
  }
  for (const episode of episodes) await store.setEpisode(episode);
  return store;
};

// the import uses neither the metadata nor its cache
const createMal = (store: StoreService) =>
  new MalService(store, {} as AnimeService, {} as CacheService);

const watchedIds = async (store: StoreService, malId: number) =>
  (await store.getAnimeEpisodes(malId))
    .filter((ep) => !!ep.whenFinished)
    .map((ep) => ep.episodeId)
    .sort((a, b) => a - b);

const hadWindow = "window" in globalThis;

beforeEach(() => {
  if (!hadWindow) Object.assign(globalThis, { window: globalThis });
});

afterEach(() => {
  clearMocks();
  if (!hadWindow) Reflect.deleteProperty(globalThis, "window");
});

describe("MalService.importWatchedCounts", () => {
  test("only touches anime that are both stored locally and on MAL", async () => {
    const store = await createStore(
      [1, 2],
      [{ malId: 2, episodeId: 1, state: "watched", whenFinished }],
    );
    mockMal([entry(1, 3), entry(99, 5)]);

    expect(await createMal(store).importWatchedCounts()).toEqual({
      matched: 1,
      changed: 1,
    });

    expect(await watchedIds(store, 1)).toEqual([1, 2, 3]);
    expect(await watchedIds(store, 2)).toEqual([1]);
    expect(await store.getAnimeEpisodes(99)).toEqual([]);
    expect((await store.getAnimeList()).map((a) => a.malId)).toEqual([1, 2]);
  });

  test("lowers a higher local count and fills the gaps", async () => {
    const store = await createStore(
      [1, 2],
      [
        ...[2, 5, 6].map((episodeId): EpisodeStore => ({
          malId: 1,
          episodeId,
          state: "watched",
          whenFinished,
        })),
        { malId: 2, episodeId: 1, state: "watched", whenFinished },
      ],
    );
    mockMal([entry(1, 3), entry(2, 0)]);

    await createMal(store).importWatchedCounts();

    expect(await watchedIds(store, 1)).toEqual([1, 2, 3]);
    expect(await watchedIds(store, 2)).toEqual([]);
    expect((await store.getEpisode(1, 6))?.state).toBe("unset");
  });

  test("keeps finish dates and reports no change when already in sync", async () => {
    const store = await createStore(
      [1],
      [{ malId: 1, episodeId: 1, state: "watched", whenFinished }],
    );
    mockMal([entry(1, 1)]);

    expect(await createMal(store).importWatchedCounts()).toEqual({
      matched: 1,
      changed: 0,
    });
    // dates come back from the store as strings
    expect(await store.getAnimeEpisodes(1)).toMatchObject([
      { whenFinished: whenFinished.toISOString() },
    ]);
  });

  test("keeps the download of an episode", async () => {
    const download = { malId: 1, torrentInfo, targetFile: "ep.mkv" };
    const store = await createStore(
      [1],
      [
        { ...download, episodeId: 1, state: "pending" },
        { ...download, episodeId: 2, state: "downloading" },
        { ...download, episodeId: 3, state: "watched", whenFinished },
      ],
    );
    mockMal([entry(1, 2)]);

    await createMal(store).importWatchedCounts();

    const episodes = await store.getAnimeEpisodes(1);
    expect(episodes.map((ep) => ep.state)).toEqual([
      "watched",
      "downloading",
      "pending",
    ]);
    expect(episodes.every((ep) => ep.targetFile === "ep.mkv")).toBe(true);
    expect(await watchedIds(store, 1)).toEqual([1, 2]);
  });

  test("reads every page of the list", async () => {
    const store = await createStore([1, 5]);
    mockMal(
      [1, 2, 3, 4, 5].map((id) => entry(id, 1)),
      { pageSize: 2 },
    );

    const result = await createMal(store).importWatchedCounts();

    expect(result.matched).toBe(2);
    expect(await watchedIds(store, 5)).toEqual([1]);
  });

  test("retries once with a refreshed session", async () => {
    const store = await createStore([1]);
    const calls = mockMal([entry(1, 1)], { failures: 1 });

    await createMal(store).importWatchedCounts();

    expect(calls).toContain("mal_refresh_session");
    expect((await store.getUserStore())?.malCsrfToken).toBe("fresh");
    expect(await watchedIds(store, 1)).toEqual([1]);
  });

  test("leaves the local progress alone when the list cannot be read", async () => {
    const store = await createStore(
      [1],
      [{ malId: 1, episodeId: 1, state: "watched", whenFinished }],
    );
    mockMal([entry(1, 0)], { failures: 2 });

    let error: unknown;
    await createMal(store)
      .importWatchedCounts()
      .catch((e: unknown) => (error = e));

    expect(error).toBeInstanceOf(Error);
    expect(await watchedIds(store, 1)).toEqual([1]);
  });
});
