import { describe, expect, test } from "bun:test";
import { Result } from "typescript-result";
import type { TorrentState } from "@/lib/tauri";
import { createInMemoryStoreService } from "./storeBacking";
import {
  type EpisodeState,
  finishWatching,
  type StoreService,
} from "./storeService";
import {
  cancelTorrentDownload,
  clearDownloadedTorrents,
  type CancelScope,
} from "./torrentCancel";

const HASH = "batchhash";

const torrentInfo = { title: "Batch", magnetUri: "magnet:?", infoHash: HASH };

/** Records what reached the torrent session instead of calling Tauri. */
const fakeSession = (fails = false) => {
  const calls: { infoHash: string; deleteFiles: boolean }[] = [];
  return {
    calls,
    cancelDownload: (infoHash: string, deleteFiles: boolean) => {
      calls.push({ infoHash, deleteFiles });
      return Promise.resolve(
        fails ? Result.error(new Error("session gone")) : Result.ok(),
      );
    },
  };
};

const storeWithEpisodes = async (
  episodes: { episodeId: number; state: EpisodeState }[],
): Promise<StoreService> => {
  const store = createInMemoryStoreService();
  for (const ep of episodes) {
    await store.setEpisode({ malId: 1, torrentInfo, ...ep });
  }
  return store;
};

const cancel = async (
  store: StoreService,
  scope: CancelScope,
  torrent?: { state: TorrentState; progress: number },
  session = fakeSession(),
) => {
  const result = await cancelTorrentDownload({
    infoHash: HASH,
    torrent,
    scope,
    storeService: store,
    cancelDownload: session.cancelDownload,
  });
  return { result, calls: session.calls };
};

const states = async (store: StoreService) =>
  (await store.getEpisodesByInfoHash(HASH)).map((e) => e.state);

test("an Episode watched while downloading only stays watched with its file", async () => {
  for (const [progress, state] of [
    [1, "watched"],
    [0.4, "prepared"],
  ] as const) {
    const store = await storeWithEpisodes([
      { episodeId: 1, state: "downloading" },
    ]);
    const [episode] = await store.getEpisodesByInfoHash(HASH);
    await store.setEpisode(finishWatching(episode));
    await cancel(store, "episode", { state: "downloading", progress });
    expect(await states(store)).toEqual([state]);
    expect((await store.getEpisode(1, 1))?.whenFinished).toBeDefined();
  }
});

describe("cancelling one Episode (watch page)", () => {
  test("a Batch torrent keeps its files, the other Episodes are on disk", async () => {
    const store = await storeWithEpisodes([
      { episodeId: 1, state: "downloading" },
      { episodeId: 2, state: "downloading" },
      { episodeId: 3, state: "downloading" },
    ]);

    const { calls } = await cancel(store, "episode", {
      state: "downloading",
      progress: 0.4,
    });

    expect(calls).toEqual([{ infoHash: HASH, deleteFiles: false }]);
  });

  test.each<[TorrentState, number]>([
    ["seeding", 1],
    ["finished", 1],
    ["downloading", 1], // progress complete, state not caught up yet
    ["checking_files", 0.3],
    ["checking_resume_data", 0.3],
  ])("a %s torrent at progress %d keeps its files", async (state, progress) => {
    const store = await storeWithEpisodes([
      { episodeId: 1, state: "downloading" },
    ]);

    const { calls } = await cancel(store, "episode", { state, progress });

    expect(calls).toEqual([{ infoHash: HASH, deleteFiles: false }]);
  });

  test("an unfinished single-episode download loses its partial data", async () => {
    const store = await storeWithEpisodes([
      { episodeId: 1, state: "downloading" },
    ]);

    const { calls } = await cancel(store, "episode", {
      state: "downloading",
      progress: 0.4,
    });

    expect(calls).toEqual([{ infoHash: HASH, deleteFiles: true }]);
  });

  test("a torrent with no known status keeps its files", async () => {
    const store = await storeWithEpisodes([
      { episodeId: 1, state: "downloading" },
    ]);

    const { calls } = await cancel(store, "episode", undefined);

    expect(calls).toEqual([{ infoHash: HASH, deleteFiles: false }]);
  });
});

describe("cancelling the whole torrent (torrent status row)", () => {
  test("an unfinished Batch torrent loses its data", async () => {
    const store = await storeWithEpisodes([
      { episodeId: 1, state: "downloading" },
      { episodeId: 2, state: "downloading" },
    ]);

    const { calls } = await cancel(store, "torrent", {
      state: "downloading",
      progress: 0.4,
    });

    expect(calls).toEqual([{ infoHash: HASH, deleteFiles: true }]);
  });

  test("a completed torrent keeps its files", async () => {
    const store = await storeWithEpisodes([
      { episodeId: 1, state: "pending" },
    ]);

    const { calls } = await cancel(store, "torrent", {
      state: "seeding",
      progress: 1,
    });

    expect(calls).toEqual([{ infoHash: HASH, deleteFiles: false }]);
  });
});

describe("Episode states after cancelling", () => {
  const scopes: CancelScope[] = ["episode", "torrent"];

  test.each(scopes)(
    "%s scope: downloading Episodes of an unfinished torrent go back to prepared",
    async (scope) => {
      const store = await storeWithEpisodes([
        { episodeId: 1, state: "downloading" },
        { episodeId: 2, state: "downloading" },
        { episodeId: 3, state: "pending" },
        { episodeId: 4, state: "watched" },
      ]);

      const { result } = await cancel(store, scope, {
        state: "downloading",
        progress: 0.4,
      });

      expect(await states(store)).toEqual([
        "prepared",
        "prepared",
        "pending",
        "watched",
      ]);
      expect(result.ok && result.value.map((e) => e.episodeId)).toEqual([
        1, 2,
      ]);
    },
  );

  test.each(scopes)(
    "%s scope: Episodes of a checking torrent do not stay downloading",
    async (scope) => {
      const store = await storeWithEpisodes([
        { episodeId: 1, state: "downloading" },
      ]);

      await cancel(store, scope, { state: "checking_files", progress: 0.3 });

      expect(await states(store)).toEqual(["prepared"]);
    },
  );

  test.each(scopes)(
    "%s scope: downloading Episodes of a completed torrent become pending",
    async (scope) => {
      // the torrent leaves the session, so the status handler will never
      // see it finish; cancelling has to make the same transition
      const store = await storeWithEpisodes([
        { episodeId: 1, state: "downloading" },
        { episodeId: 2, state: "watched" },
      ]);

      const { result } = await cancel(store, scope, {
        state: "seeding",
        progress: 1,
      });

      expect(await states(store)).toEqual(["pending", "watched"]);
      expect(result.ok && result.value.map((e) => e.episodeId)).toEqual([1]);
    },
  );

  test("a failed cancel changes no Episode", async () => {
    const store = await storeWithEpisodes([
      { episodeId: 1, state: "downloading" },
    ]);

    const { result } = await cancel(
      store,
      "episode",
      { state: "downloading", progress: 0.4 },
      fakeSession(true),
    );

    expect(result.ok).toBe(false);
    expect(await states(store)).toEqual(["downloading"]);
  });
});

describe("clearing downloaded torrents (downloads page)", () => {
  const torrent = (info_hash: string, state: TorrentState, progress = 1) => ({
    info_hash,
    state,
    progress,
  });

  test("drops only the downloaded torrents and keeps their files", async () => {
    const session = fakeSession();

    const result = await clearDownloadedTorrents({
      torrents: [
        torrent("a", "seeding"),
        torrent("b", "downloading", 0.4),
        torrent("c", "finished"),
        // the progress of the check, not of the download
        torrent("d", "checking_files"),
        torrent("e", "downloading_metadata", 0),
      ],
      storeService: createInMemoryStoreService(),
      cancelDownload: session.cancelDownload,
    });

    expect(result).toEqual({ cleared: ["a", "c"], errors: [] });
    expect(session.calls).toEqual([
      { infoHash: "a", deleteFiles: false },
      { infoHash: "c", deleteFiles: false },
    ]);
  });

  test("Episodes stay playable", async () => {
    const store = await storeWithEpisodes([
      { episodeId: 1, state: "downloading" },
      { episodeId: 2, state: "pending" },
      { episodeId: 3, state: "watched" },
    ]);

    await clearDownloadedTorrents({
      torrents: [torrent(HASH, "seeding")],
      storeService: store,
      cancelDownload: fakeSession().cancelDownload,
    });

    expect(await states(store)).toEqual(["pending", "pending", "watched"]);
  });

  test("a refused torrent does not stop the rest", async () => {
    const result = await clearDownloadedTorrents({
      torrents: [torrent("a", "seeding"), torrent("b", "seeding")],
      storeService: createInMemoryStoreService(),
      cancelDownload: (infoHash) =>
        Promise.resolve(
          infoHash === "a"
            ? Result.error(new Error("session gone"))
            : Result.ok(),
        ),
    });

    expect(result.cleared).toEqual(["b"]);
    expect(result.errors.map((e) => e.message)).toEqual(["session gone"]);
  });
});
