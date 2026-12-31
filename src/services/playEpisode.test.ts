import { describe, expect, test } from "bun:test";
import { Result } from "typescript-result";
import type { TorrentStatusEvent } from "@/lib/tauri";
import { canPlay, playEpisode } from "./playEpisode";
import { createInMemoryStoreService } from "./storeBacking";
import type { EpisodeStore } from "./storeService";

const torrentInfo = { title: "T", magnetUri: "magnet:?", infoHash: "hash" };

const episode = (changes: Partial<EpisodeStore> = {}): EpisodeStore => ({
  malId: 1,
  episodeId: 1,
  state: "downloading",
  torrentInfo,
  targetFile: "01.mkv",
  ...changes,
});

const setup = async (
  stored: EpisodeStore,
  { error, offlineMode }: { error?: Error; offlineMode?: boolean } = {},
) => {
  const storeService = createInMemoryStoreService();
  await storeService.setUserStore({
    vaultPath: "D:/Anime",
    streamPlayerPath: "C:/mpv.exe",
    offlineMode,
  });
  await storeService.addAnimeToList({ malId: 1, title: "Show", imageUrl: "" });
  await storeService.setEpisode(stored);

  const calls: unknown[][] = [];
  const record =
    (name: string) =>
    (...args: unknown[]) => {
      calls.push([name, ...args]);
      return Result.fromAsync(
        Promise.resolve(error ? Result.error(error) : Result.ok()),
      );
    };
  const play = () =>
    playEpisode({
      malId: 1,
      episodeId: 1,
      storeService,
      open: record("open"),
      stream: record("stream"),
    });
  return { play, calls };
};

describe("playEpisode", () => {
  test("streams an Episode that is still downloading", async () => {
    const { play, calls } = await setup(episode());
    await play();
    expect(calls).toEqual([
      ["stream", "hash", "01.mkv", "C:/mpv.exe"],
    ]);
  });

  test.each(["pending", "watched"] as const)(
    "opens the file of a %s Episode",
    async (state) => {
      const { play, calls } = await setup(episode({ state }));
      await play();
      expect(calls).toEqual([["open", "D:/Anime", 1, "Show", "01.mkv"]]);
    },
  );

  test("fails with the reason", async () => {
    const { play } = await setup(episode(), {
      error: new Error("No player."),
    });
    expect((await play()).error?.message).toBe("No player.");
  });

  test.each<Partial<EpisodeStore>>([
    { targetFile: undefined },
    { torrentInfo: undefined },
    { state: "prepared" },
  ])("does not open what is not there: %p", async (changes) => {
    const { play, calls } = await setup(episode(changes));
    expect((await play()).ok).toBe(false);
    expect(calls).toEqual([]);
  });
});

test("offline mode plays files, but no downloads", async () => {
  const file = await setup(episode({ state: "pending" }), {
    offlineMode: true,
  });
  expect((await file.play()).ok).toBe(true);

  const download = await setup(episode(), { offlineMode: true });
  expect((await download.play()).ok).toBe(false);
  expect(download.calls).toEqual([]);
});

describe("canPlay", () => {
  const torrent = (paths: string[]): TorrentStatusEvent => ({
    info_hash: "hash",
    name: "T",
    progress: 0,
    state: "downloading",
    paused: false,
    seed_ratio: 0,
    file_progress: paths.map((path) => ({ path, progress: 0, priority: 4 })),
  });

  test("needs a running download that knows the file", () => {
    const torrents = [torrent(["01.mkv", "02.mkv"])];
    expect(canPlay(episode(), torrents, false)).toBe(true);
    expect(canPlay(episode(), torrents, true)).toBe(false);
    expect(canPlay(episode(), [torrent([])], false)).toBe(false);
    expect(canPlay(episode(), [], false)).toBe(false);
  });

  test("a downloaded Episode needs its file, but no torrent", () => {
    for (const state of ["pending", "watched"] as const) {
      expect(canPlay(episode({ state }), [], true)).toBe(true);
      expect(canPlay(episode({ state, targetFile: undefined }), [], true)).toBe(
        false,
      );
    }
    expect(
      canPlay(episode({ state: "prepared" }), [torrent(["01.mkv"])], false),
    ).toBe(false);
    expect(canPlay(undefined, [], false)).toBe(false);
  });
});
