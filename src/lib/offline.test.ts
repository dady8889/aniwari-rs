import { describe, expect, test } from "bun:test";
import { DEFAULT_OFFLINE_EPISODE_COUNT, resolveEpisodeCount } from "./offline";

describe("resolveEpisodeCount", () => {
  test("the override wins over the fetched count", () => {
    expect(
      resolveEpisodeCount({ override: 13, fetched: 24, offlineMode: false }),
    ).toBe(13);
  });

  test("the override wins over everything while offline", () => {
    expect(
      resolveEpisodeCount({
        override: 13,
        fetched: 24,
        stored: 30,
        offlineMode: true,
      }),
    ).toBe(13);
  });

  test("an override of 0 is honoured, not treated as missing", () => {
    expect(
      resolveEpisodeCount({ override: 0, fetched: 24, offlineMode: false }),
    ).toBe(0);
  });

  test("without an override the fetched count is used", () => {
    expect(resolveEpisodeCount({ fetched: 24, offlineMode: false })).toBe(24);
  });

  test("online with nothing known resolves to 0", () => {
    expect(resolveEpisodeCount({ stored: 5, offlineMode: false })).toBe(0);
  });

  test("offline with nothing known falls back to the stored episodes", () => {
    expect(resolveEpisodeCount({ stored: 5, offlineMode: true })).toBe(5);
  });

  test("offline with nothing stored falls back to the default", () => {
    expect(resolveEpisodeCount({ offlineMode: true })).toBe(
      DEFAULT_OFFLINE_EPISODE_COUNT,
    );
  });
});
