import { describe, expect, test } from "bun:test";
import { Result } from "typescript-result";
import {
  changeFilePriority,
  FILE_PRIORITY,
  type FilePriority,
  releaseIgnoredEpisodes,
  toFilePriority,
} from "./filePriority";
import { createInMemoryStoreService } from "./storeBacking";
import type { EpisodeState } from "./storeService";

const HASH = "hash";

const fakeSession = (fails = false) => {
  const calls: [string, number, number][] = [];
  return {
    calls,
    setFilePriority: (...call: [string, number, number]) => {
      calls.push(call);
      return Promise.resolve(
        fails ? Result.error(new Error("session gone")) : Result.ok(),
      );
    },
  };
};

/** Episodes 1, 2, ... of a batch, each with its own file. */
const createStore = async (states: EpisodeState[]) => {
  const store = createInMemoryStoreService();
  for (const [i, state] of states.entries()) {
    await store.setEpisode({
      malId: 1,
      episodeId: i + 1,
      state,
      targetFile: `${i + 1}.mkv`,
      torrentInfo: { title: "T", magnetUri: "magnet:?", infoHash: HASH },
    });
  }
  return store;
};

const change = async (
  states: EpisodeState[],
  priority: FilePriority,
  session = fakeSession(),
) => {
  const store = await createStore(states);
  const result = await changeFilePriority({
    infoHash: HASH,
    fileIndex: 0,
    path: "1.mkv",
    priority,
    storeService: store,
    setFilePriority: session.setFilePriority,
  });
  return {
    ok: result.ok,
    calls: session.calls,
    states: (await store.getAnimeEpisodes(1)).map((e) => e.state),
  };
};

describe("changeFilePriority", () => {
  test("skipping a file takes only its Episode out of the download", async () => {
    expect(
      await change(["downloading", "downloading"], FILE_PRIORITY.Skip),
    ).toEqual({
      ok: true,
      calls: [[HASH, 0, 0]],
      states: ["prepared", "downloading"],
    });
  });

  test("a wanted file puts its Episode back to downloading", async () => {
    const { states } = await change(
      ["prepared", "prepared"],
      FILE_PRIORITY.Normal,
    );
    expect(states).toEqual(["downloading", "prepared"]);
  });

  test.each<EpisodeState>(["pending", "watched"])(
    "a %s Episode is left alone",
    async (state) => {
      expect((await change([state], FILE_PRIORITY.Skip)).states).toEqual([
        state,
      ]);
      expect((await change([state], FILE_PRIORITY.High)).states).toEqual([
        state,
      ]);
    },
  );

  test("changes nothing when the session refuses", async () => {
    const { ok, states } = await change(
      ["downloading"],
      FILE_PRIORITY.Skip,
      fakeSession(true),
    );
    expect(ok).toBe(false);
    expect(states).toEqual(["downloading"]);
  });
});

test("releaseIgnoredEpisodes only touches ignored downloads", async () => {
  const store = await createStore([
    "downloading",
    "downloading",
    "pending",
    "watched",
  ]);
  await releaseIgnoredEpisodes({
    infoHash: HASH,
    wantedPaths: ["1.mkv"],
    storeService: store,
  });
  expect((await store.getAnimeEpisodes(1)).map((e) => e.state)).toEqual([
    "downloading",
    "prepared",
    "pending",
    "watched",
  ]);
});

test("any libtorrent priority maps to an offered one", () => {
  expect([0, 1, 2, 3, 4, 5, 6, 7].map(toFilePriority)).toEqual([
    0, 1, 1, 1, 4, 7, 7, 7,
  ]);
});
