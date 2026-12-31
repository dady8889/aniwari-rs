import { afterAll, afterEach, describe, expect, spyOn, test } from "bun:test";
import { Result } from "typescript-result";
import { createInMemoryStoreService } from "./storeBacking";
import {
  type EpisodeStore,
  finishDownloading,
  finishWatching,
  StoreService,
} from "./storeService";

describe("StoreService (in-memory backing)", () => {
  test("adding an anime also creates its default setting", async () => {
    const store = createInMemoryStoreService();

    await store.addAnimeToList({
      malId: 52991,
      title: "Sousou no Frieren",
      imageUrl: "https://example.invalid/frieren.jpg",
    });

    expect((await store.getAnimeList()).map((a) => a.malId)).toEqual([52991]);
    expect(await store.getAnimeSetting(52991)).toEqual({
      malId: 52991,
      mappingType: "single",
      searchString: "Sousou no Frieren @ep",
    });
  });

  test("setEpisode inserts, then replaces the record with the same identity", async () => {
    const store = createInMemoryStoreService();

    await store.setEpisode({ malId: 1, episodeId: 1, state: "prepared" });
    await store.setEpisode({ malId: 1, episodeId: 2, state: "prepared" });
    await store.setEpisode({ malId: 1, episodeId: 1, state: "downloading" });

    expect((await store.getAnimeEpisodes(1)).map((e) => e.state)).toEqual([
      "downloading",
      "prepared",
    ]);
  });

  test("returned records are copies, like the persisted store", async () => {
    const store = createInMemoryStoreService();
    await store.setEpisode({ malId: 1, episodeId: 1, state: "prepared" });

    const episode = await store.getEpisode(1, 1);
    if (!episode) throw new Error("episode was not stored");
    episode.state = "watched";

    expect((await store.getEpisode(1, 1))?.state).toBe("prepared");
  });

  test("user settings live in their own backing", async () => {
    const store = createInMemoryStoreService();
    expect(await store.getUserStore()).toBeUndefined();

    await store.setUserStore({ vaultPath: "D:/Anime", offlineMode: true });

    expect(await store.getUserStore()).toEqual({
      vaultPath: "D:/Anime",
      offlineMode: true,
    });
    expect(await store.getAnimeList()).toEqual([]);
  });
});

describe("StoreService.init", () => {
  const defaultPath = spyOn(StoreService, "getDefaultVaultPath");
  defaultPath.mockImplementation(() =>
    Result.fromAsync(Promise.resolve(Result.ok("/home/me/Videos/Aniwari"))),
  );
  afterEach(() => defaultPath.mockClear());
  afterAll(() => defaultPath.mockRestore());

  test("a first start gets the default vault path", async () => {
    const store = await createInMemoryStoreService().init();

    expect(await store.getUserStore()).toEqual({
      vaultPath: "/home/me/Videos/Aniwari",
    });
  });

  test("an empty vault path is replaced, the other settings are kept", async () => {
    const store = createInMemoryStoreService();
    await store.setUserStore({ vaultPath: "", offlineMode: true });

    await store.init();

    expect(await store.getUserStore()).toEqual({
      vaultPath: "/home/me/Videos/Aniwari",
      offlineMode: true,
    });
  });

  test("a chosen vault path is left alone", async () => {
    const store = createInMemoryStoreService();
    await store.setUserStore({ vaultPath: "D:/Anime" });

    await store.init();

    expect(await store.getUserStore()).toEqual({ vaultPath: "D:/Anime" });
    expect(defaultPath).not.toHaveBeenCalled();
  });
});

describe("finishing an Episode", () => {
  const episode = (changes: Partial<EpisodeStore>): EpisodeStore => ({
    malId: 1,
    episodeId: 1,
    state: "unset",
    ...changes,
  });

  test("being watched waits for the file", () => {
    for (const [before, after] of [
      [{ state: "unset" }, { state: "watched" }],
      [{ state: "pending" }, { state: "watched" }],
      [{ state: "watched" }, { state: "watched" }],
      [{ state: "downloading" }, { state: "downloading", watchedEarly: true }],
      // the download was cancelled in the meantime
      [{ state: "prepared" }, { state: "prepared" }],
      [
        { state: "prepared", missingState: "pending" },
        { state: "prepared", missingState: "watched" },
      ],
    ] satisfies [Partial<EpisodeStore>, Partial<EpisodeStore>][]) {
      const watched = finishWatching(episode(before));
      expect(watched.whenFinished).toBeDefined();
      expect({ ...watched, whenFinished: undefined }).toEqual({
        ...episode(after),
        whenFinished: undefined,
      });
    }
  });

  test("changes at the same time do not undo each other", async () => {
    const watch = (store: StoreService) =>
      store.updateEpisode(1, 1, finishWatching);
    const download = (store: StoreService) =>
      store.updateEpisodes((e) =>
        e.state === "downloading" ? finishDownloading(e) : e,
      );
    for (const changes of [
      [watch, download],
      [download, watch],
    ]) {
      const store = createInMemoryStoreService();
      await store.setEpisode(episode({ state: "downloading" }));
      await store.setEpisode(episode({ episodeId: 2, state: "downloading" }));
      await Promise.all(changes.map((change) => change(store)));

      const [first, second] = await store.getAnimeEpisodes(1);
      expect(first.state).toBe("watched");
      expect(first.whenFinished).toBeDefined();
      expect(second.state).toBe("pending");
    }
  });

  test("a change that fails does not stop the next one", async () => {
    const store = createInMemoryStoreService();
    const failing = store.updateEpisode(1, 1, () => {
      throw new Error("broken");
    });
    const next = store.updateEpisode(1, 1, finishWatching);
    expect(await failing.catch((e: Error) => e.message)).toBe("broken");
    await next;
    expect((await store.getEpisode(1, 1))?.state).toBe("watched");
  });
});
