import { afterAll, afterEach, describe, expect, spyOn, test } from "bun:test";
import { Result } from "typescript-result";
import { createInMemoryStoreService } from "./storeBacking";
import { StoreService } from "./storeService";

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
