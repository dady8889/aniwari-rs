import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { emit } from "@tauri-apps/api/event";
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import { getFinishedMessage } from "@/lib/downloadMessage";
import type { TorrentState } from "@/lib/tauri";
import { createInMemoryStoreService } from "./storeBacking";
import { type EpisodeState, finishWatching } from "./storeService";
import { type FinishedDownload, TorrentService } from "./torrentService";

const hadWindow = "window" in globalThis;

beforeEach(() => {
  if (!hadWindow) Object.assign(globalThis, { window: globalThis });
  mockIPC(() => undefined, { shouldMockEvents: true });
});

afterEach(() => {
  clearMocks();
  if (!hadWindow) Reflect.deleteProperty(globalThis, "window");
});

/** Lets the event handler, which nobody awaits, run to its end. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

const report = (torrents: Record<string, TorrentState>) =>
  emit(
    "torrent-status",
    Object.entries(torrents).map(([info_hash, state]) => ({
      info_hash,
      state,
      name: info_hash,
      progress: 1,
      paused: false,
      seed_ratio: 0,
      file_progress: [],
    })),
  );

const setup = async (
  episodes: [infoHash: string, episodeId: number, state: EpisodeState][],
) => {
  const store = createInMemoryStoreService();
  for (const [infoHash, episodeId, state] of episodes) {
    await store.setEpisode({
      malId: 1,
      episodeId,
      state,
      torrentInfo: { title: "T", magnetUri: "magnet:?", infoHash },
    });
  }
  const service = new TorrentService(store);
  const finished: FinishedDownload[][] = [];
  const unsubscribe = service.onDownloadsFinished((d) => finished.push(d));
  await settle();
  return { store, finished, unsubscribe };
};

describe("TorrentService.onDownloadsFinished", () => {
  test("reports a finished download once", async () => {
    const { store, finished } = await setup([["a", 5, "downloading"]]);

    await report({ a: "downloading" });
    await settle();
    expect(finished).toEqual([]);

    // two reports in a row, the second before the first is processed
    await Promise.all([report({ a: "seeding" }), report({ a: "seeding" })]);
    await settle();
    await report({ a: "seeding" });
    await settle();

    expect(finished).toEqual([[{ malId: 1, episodeIds: [5] }]]);
    expect((await store.getEpisode(1, 5))?.state).toBe("pending");
  });

  test("reports torrents that finish together at once", async () => {
    const { finished } = await setup([
      ["a", 1, "downloading"],
      ["a", 2, "downloading"],
      ["b", 3, "downloading"],
    ]);

    await report({ a: "finished", b: "seeding" });
    await settle();

    expect(finished).toEqual([
      [
        { malId: 1, episodeIds: [1, 2] },
        { malId: 1, episodeIds: [3] },
      ],
    ]);
  });

  test("stays silent about downloads that finished earlier", async () => {
    const { finished } = await setup([
      ["a", 1, "pending"],
      ["b", 2, "watched"],
    ]);

    await report({ a: "seeding", b: "seeding", unknown: "seeding" });
    await settle();

    expect(finished).toEqual([]);
  });

  test("an Episode watched while downloading ends up watched", async () => {
    const { store } = await setup([["a", 1, "downloading"]]);
    const [episode] = await store.getAnimeEpisodes(1);
    await store.setEpisode(finishWatching(episode));
    // the file is not complete yet
    expect((await store.getEpisode(1, 1))?.state).toBe("downloading");

    await report({ a: "seeding" });
    await settle();
    const [finished] = await store.getAnimeEpisodes(1);
    expect(finished.state).toBe("watched");
    expect(finished.whenFinished).toBeDefined();
    expect(finished.watchedEarly).toBeUndefined();

    // downloaded once more, but not watched again
    await store.setEpisode({ ...finished, state: "downloading" });
    await report({ a: "seeding" });
    await settle();
    expect((await store.getEpisode(1, 1))?.state).toBe("pending");
  });

  test("stops after unsubscribing", async () => {
    const { finished, unsubscribe } = await setup([["a", 1, "downloading"]]);
    unsubscribe();

    await report({ a: "seeding" });
    await settle();

    expect(finished).toEqual([]);
  });
});

describe("skipped files", () => {
  test("only Episodes with a complete file become ready", async () => {
    const store = createInMemoryStoreService();
    const torrentInfo = { title: "T", magnetUri: "magnet:?", infoHash: "a" };
    for (const episodeId of [1, 2]) {
      await store.setEpisode({
        malId: 1,
        episodeId,
        state: "downloading",
        torrentInfo,
        targetFile: `${episodeId}.mkv`,
      });
    }
    const finished: FinishedDownload[][] = [];
    new TorrentService(store).onDownloadsFinished((d) => finished.push(d));
    await settle();

    await emit("torrent-status", [
      {
        info_hash: "a",
        name: "a",
        state: "finished",
        progress: 1,
        paused: false,
        seed_ratio: 0,
        file_progress: [
          { path: "1.mkv", progress: 1, priority: 4 },
          { path: "2.mkv", progress: 0.3, priority: 0 },
        ],
      },
    ]);
    await settle();

    expect(finished).toEqual([[{ malId: 1, episodeIds: [1] }]]);
    expect((await store.getAnimeEpisodes(1)).map((e) => e.state)).toEqual([
      "pending",
      "downloading",
    ]);
  });
});

describe("getFinishedMessage", () => {
  const createStore = async () => {
    const store = createInMemoryStoreService();
    await store.setUserStore({ vaultPath: "", preferredTitleType: "English" });
    await store.addAnimeToList({
      malId: 1,
      title: "Sousou no Frieren",
      imageUrl: "",
      titleVariants: { English: "Frieren" },
    });
    return store;
  };

  test("names the anime by its preferred title", async () => {
    expect(
      await getFinishedMessage(
        [{ malId: 1, episodeIds: [5] }],
        await createStore(),
      ),
    ).toEqual({ title: "Download finished", lines: ["Frieren - Episode 5"] });
  });

  test("sums up many downloads", async () => {
    const downloads = [[1, 2, 3], [4], [5], [6], [7]].map((episodeIds, i) => ({
      malId: i === 1 ? 99 : 1,
      episodeIds,
    }));
    expect(await getFinishedMessage(downloads, await createStore())).toEqual({
      title: "5 downloads finished",
      lines: [
        "Frieren - 3 episodes",
        "Episode 4",
        "Frieren - Episode 5",
        "and 2 more",
      ],
    });
  });
});
