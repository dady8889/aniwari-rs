import { describe, expect, test } from "bun:test";
import type { AnimeInfo } from "@/services/anime/types";
import {
  formatAiringDay,
  formatEpisodes,
  formatSeason,
  getAiredEpisodes,
} from "./animeInfo";

const NOW = new Date("2026-12-29T12:00:00Z").getTime();

const anime = (rest: Partial<AnimeInfo>): AnimeInfo => ({
  malId: 1,
  imageUrl: "",
  titles: [],
  genres: [],
  ...rest,
});

describe("getAiredEpisodes", () => {
  test("prefers what the provider says", () => {
    expect(
      getAiredEpisodes(
        anime({ status: "airing", airedEpisodes: 7, airedFrom: "2026-10-05" }),
        NOW,
      ),
    ).toEqual({ count: 7, isEstimated: false });
  });

  test("assumes weekly episodes otherwise, up to the total", () => {
    const airing = { status: "airing", airedFrom: "2026-12-14" } as const;
    expect(getAiredEpisodes(anime(airing), NOW)).toEqual({
      count: 3,
      isEstimated: true,
    });
    expect(getAiredEpisodes(anime({ ...airing, episodes: 2 }), NOW)?.count).toBe(
      2,
    );
  });

  test("does not guess for shows that run for long", () => {
    expect(
      getAiredEpisodes(
        anime({ status: "airing", airedFrom: "1999-10-20" }),
        NOW,
      ),
    ).toBeUndefined();
  });

  test("does not guess without a status, as in older cached data", () => {
    expect(
      getAiredEpisodes(anime({ airedFrom: "2026-12-14" }), NOW),
    ).toBeUndefined();
  });
});

test("formatEpisodes", () => {
  const airing = { status: "airing", airedFrom: "2026-12-14" } as const;
  const format = (rest: Partial<AnimeInfo>, total?: number) =>
    formatEpisodes(anime(rest), total, NOW);

  expect(format({ ...airing, episodes: 12 })).toBe("~3 of 12 aired");
  expect(format(airing)).toBe("~3 aired");
  expect(format(airing, 24)).toBe("~3 of 24 aired");
  expect(format({ status: "airing", airedEpisodes: 5 })).toBe("5 aired");
  expect(format({ status: "finished", episodes: 12 })).toBe("12 episodes");
  expect(format({ status: "finished", episodes: 1 })).toBe("1 episode");
  expect(format({ status: "upcoming", episodes: 12 })).toBe("Not aired yet");
  expect(format({ episodes: 12 })).toBe("12 episodes");
  expect(format({})).toBeUndefined();
});

test("formatSeason and formatAiringDay", () => {
  expect(formatSeason({ season: "fall", year: 2026 })).toBe("Fall 2026");
  expect(formatSeason({ year: 2026 })).toBe("2026");
  expect(formatSeason({ season: "fall" })).toBeUndefined();

  const broadcastDay = "Monday";
  expect(formatAiringDay({ status: "airing", broadcastDay }, "jst")).toBe(
    "Mon",
  );
  expect(
    formatAiringDay({ status: "finished", broadcastDay }, "jst"),
  ).toBeUndefined();
  expect(formatAiringDay({ status: "airing" }, "jst")).toBeUndefined();
});
