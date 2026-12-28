import { describe, expect, test } from "bun:test";
import { createInMemoryStoreService } from "@/services/storeBacking";
import {
  decodeWatchlist,
  encodeWatchlist,
  fromRanges,
  toRanges,
  type WatchlistEntry,
} from "./watchlistCode";

const entry = (malId: number, rest: Partial<WatchlistEntry> = {}) => ({
  malId,
  title: `Anime ${malId}`,
  imageUrl: `https://cdn.myanimelist.net/images/anime/${malId}.jpg`,
  watched: [],
  mappingType: "single" as const,
  ...rest,
});

const failure = (code: string) =>
  decodeWatchlist(code).then(
    () => "",
    (e: unknown) => (e as Error).message,
  );

test("episodes are written as ranges", () => {
  expect(toRanges([3, 1, 2, 5, 7, 8, 8])).toBe("1-3,5,7-8");
  expect(toRanges([])).toBe("");
  expect(fromRanges("1-3,5,7-8")).toEqual([1, 2, 3, 5, 7, 8]);
  expect(fromRanges("")).toEqual([]);
});

describe("watchlist codes", () => {
  const full = entry(1, {
    title: "葬送のフリーレン",
    titleVariants: { English: "Frieren", Japanese: "葬送のフリーレン" },
    visibility: "hidden",
    watched: [1, 2, 3, 5],
    mappingType: "batch",
    searchString: "Frieren @ep 1080p",
    episodeCountOverride: 28,
    preferredTitleType: "Custom",
    customTitle: "Frieren 🧝",
  });

  test("survive a round trip", async () => {
    const code = await encodeWatchlist([
      full,
      entry(2),
      entry(3, { visibility: "visible" }),
    ]);
    expect(code).toMatch(/^aniwari1\.[\w-]+$/);
    const decoded = await decodeWatchlist(code);
    expect(decoded[0]).toEqual(full);
    expect(decoded[2].visibility).toBe("visible");
    expect(decoded[1]).toMatchObject(entry(2));
    expect(decoded[1].visibility).toBeUndefined();
  });

  test("may be broken into lines", async () => {
    const code = await encodeWatchlist([full]);
    const broken = `\n ${code.replace(/.{20}/g, "$&\r\n")} `;
    expect(await decodeWatchlist(broken)).toEqual([full]);
  });

  test("are much shorter than JSON", async () => {
    const entries = Array.from({ length: 100 }, (_, i) =>
      entry(i + 1, { watched: Array.from({ length: 12 }, (_, e) => e + 1) }),
    );
    const code = await encodeWatchlist(entries);
    expect(code.length).toBeLessThan(JSON.stringify(entries).length / 5);
  });

  test("that cannot be used are explained", async () => {
    const code = await encodeWatchlist([full]);
    expect(await failure("hello")).toContain("not an Aniwari");
    expect(await failure('[{"malId":1}]')).toContain("not an Aniwari");
    expect(await failure(code.replace("aniwari1", "aniwari2"))).toContain(
      "newer version",
    );
    expect(await failure(code.slice(0, -10))).toContain("not complete");
    const middle = code.length / 2;
    const flipped = code[middle | 0] === "A" ? "B" : "A";
    expect(
      await failure(
        code.slice(0, middle) + flipped + code.slice((middle | 0) + 1),
      ),
    ).toContain("damaged");
  });

  test("with unexpected content are refused or cleaned", async () => {
    expect(await failure(await encodeWatchlist([entry(-1)]))).toContain(
      "cannot be read",
    );
    const [decoded] = await decodeWatchlist(
      await encodeWatchlist([entry(1, { imageUrl: "file:///C:/secret.png" })]),
    );
    expect(decoded.imageUrl).toBe("");
    expect(fromRanges("1-999999999")).toHaveLength(5000);
  });

  test("that unpack to something huge are refused", async () => {
    const code = await encodeWatchlist([
      entry(1, { title: "a".repeat(11 * 1024 * 1024) }),
    ]);
    expect(await failure(code)).toContain("damaged");
  });
});

describe("importing into a store", () => {
  const add = (store: ReturnType<typeof createInMemoryStoreService>) =>
    store.addAnimeToList({
      malId: 1,
      title: "Mine",
      imageUrl: "",
      visibility: "hidden",
    });

  test("an exported watchlist can be restored elsewhere", async () => {
    const source = createInMemoryStoreService();
    await add(source);
    await source.setAnimeSetting({
      malId: 1,
      mappingType: "batch",
      searchString: "mine @ep",
      customTitle: "Custom",
      batchTorrentInfo: { title: "T", magnetUri: "magnet:?", infoHash: "h" },
    });
    await source.setWatchedCounts(new Map([[1, 3]]));

    const target = createInMemoryStoreService();
    const code = await encodeWatchlist(await source.exportWatchlist());
    expect(await target.importWatchlist(await decodeWatchlist(code))).toEqual({
      added: 1,
      watched: 3,
    });

    expect(await target.getAnimeList()).toEqual(await source.getAnimeList());
    // downloads are not part of the code
    expect(await target.getAnimeSetting(1)).toEqual({
      malId: 1,
      mappingType: "batch",
      searchString: "mine @ep",
      customTitle: "Custom",
    });
    expect((await target.getAnimeEpisodes(1)).map((e) => e.state)).toEqual([
      "watched",
      "watched",
      "watched",
    ]);
  });

  test("only adds to what is already there", async () => {
    const store = createInMemoryStoreService();
    await add(store);
    await store.setWatchedCounts(new Map([[1, 2]]));
    await store.setEpisode({
      malId: 1,
      episodeId: 3,
      state: "downloading",
      targetFile: "3.mkv",
    });

    const entries = [
      entry(1, { title: "Theirs", watched: [3, 4], searchString: "theirs" }),
      entry(2),
      entry(2),
    ];
    expect(await store.importWatchlist(entries)).toEqual({
      added: 1,
      watched: 2,
    });

    expect((await store.getAnimeList()).map((a) => a.title)).toEqual([
      "Mine",
      "Anime 2",
    ]);
    expect((await store.getAnimeSetting(1))?.searchString).toBe("Mine @ep");
    const episodes = await store.getAnimeEpisodes(1);
    expect(episodes.every((e) => e.whenFinished)).toBe(true);
    // the running download is not disturbed
    expect(episodes.find((e) => e.episodeId === 3)?.state).toBe("downloading");

    expect(await store.importWatchlist(entries)).toEqual({
      added: 0,
      watched: 0,
    });
  });
});
