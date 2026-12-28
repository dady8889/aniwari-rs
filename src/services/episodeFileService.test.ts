import { describe, expect, test } from "bun:test";
import { EpisodeFileService } from "./episodeFileService";
import { createInMemoryStoreService } from "./storeBacking";
import type { EpisodeStore } from "./storeService";

const whenFinished = new Date("2026-01-01T00:00:00Z");

/** A vault with the given files; null when it is not available. */
const setup = async (
  episodes: Partial<EpisodeStore>[],
  files: string[] | null,
) => {
  const store = createInMemoryStoreService();
  await store.setUserStore({ vaultPath: "D:/Anime" });
  for (const malId of [1, 2]) {
    await store.addAnimeToList({
      malId,
      title: `Anime ${malId}`,
      imageUrl: "",
      hidden: false,
    });
  }
  for (const [i, episode] of episodes.entries()) {
    await store.setEpisode({
      malId: 1,
      episodeId: i + 1,
      state: "pending",
      targetFile: `${i + 1}.mkv`,
      ...episode,
    });
  }

  const vault = {
    files,
    checked: [] as string[],
    onCheck: () => Promise.resolve(),
  };
  const service = new EpisodeFileService(store, async (_, requested) => {
    vault.checked = requested.map((f) => `${f.malId}/${f.path}`);
    await vault.onCheck();
    return vault.files
      ? requested.map((f) => vault.files?.includes(f.path) ?? null)
      : undefined;
  });
  const states = async () =>
    (await store.getEpisodeList()).map((e) => e.state);
  return { store, service, vault, states };
};

describe("EpisodeFileService", () => {
  test("a missing file and its return change the Episode and back", async () => {
    const { store, service, vault, states } = await setup(
      [{}, { state: "watched", whenFinished }, {}],
      ["3.mkv"],
    );

    await service.check();
    expect(await states()).toEqual(["prepared", "prepared", "pending"]);
    // still watched, only not downloaded
    expect((await store.getEpisode(1, 2))?.whenFinished).toBeDefined();

    // a second check must not forget what the state was
    await service.check();
    vault.files = ["1.mkv", "2.mkv", "3.mkv"];
    await service.check();
    expect(await states()).toEqual(["pending", "watched", "pending"]);
  });

  test("an unavailable vault changes nothing", async () => {
    const { service, states } = await setup([{}, { state: "watched" }], null);
    await service.check();
    expect(await states()).toEqual(["pending", "watched"]);
  });

  test("a file that could not be checked changes nothing", async () => {
    const { store, states } = await setup([{}], []);
    await new EpisodeFileService(store, () => Promise.resolve([null])).check();
    expect(await states()).toEqual(["pending"]);
  });

  test("files of Episodes that were not downloaded are ignored", async () => {
    const { service, vault, states } = await setup(
      [
        { state: "prepared" },
        { state: "downloading" },
        { state: "watched", targetFile: undefined },
      ],
      ["1.mkv", "2.mkv"],
    );
    await service.check();
    expect(vault.checked).toEqual([]);
    expect(await states()).toEqual(["prepared", "downloading", "watched"]);
  });

  test("a new download forgets the missing file", async () => {
    const { store, service, vault, states } = await setup([{}], []);
    await service.check();

    // downloaded again and skipped, which leaves an incomplete file behind
    const episode = await store.getEpisode(1, 1);
    if (!episode) throw new Error("no episode");
    await store.setEpisode({ ...episode, state: "downloading" });
    const downloading = await store.getEpisode(1, 1);
    if (!downloading) throw new Error("no episode");
    await store.setEpisode({ ...downloading, state: "prepared" });

    vault.files = ["1.mkv"];
    await service.check();
    expect(await states()).toEqual(["prepared"]);
  });

  test("a download started during the check is left alone", async () => {
    const { store, service, vault, states } = await setup([{}], []);
    vault.onCheck = async () => {
      const episode = await store.getEpisode(1, 1);
      if (episode) await store.setEpisode({ ...episode, state: "downloading" });
    };
    await service.check();
    expect(await states()).toEqual(["downloading"]);
  });

  test("progress reset while the file was missing is respected", async () => {
    const { store, service, vault, states } = await setup(
      [{ state: "watched", whenFinished }],
      [],
    );
    await service.check();
    await store.setWatchedCounts(new Map([[1, 0]]));

    vault.files = ["1.mkv"];
    await service.check();
    expect(await states()).toEqual(["pending"]);
  });

  test("can be limited to one anime", async () => {
    const { service, vault } = await setup([{}, { malId: 2 }], []);
    await service.check(2);
    expect(vault.checked).toEqual(["2/2.mkv"]);
  });
});
