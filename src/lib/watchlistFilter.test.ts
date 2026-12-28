import { describe, expect, test } from "bun:test";
import type { EpisodeStore } from "@/services/storeService";
import {
  getCompletedIds,
  getVisibility,
  isCompleted,
  isHidden,
  matchesFilter,
  type WatchlistFilter,
} from "./watchlistFilter";

const ids = (...n: number[]) => new Set(n);

describe("isCompleted", () => {
  test("needs every episode", () => {
    expect(isCompleted(ids(1, 2, 3), 3)).toBe(true);
    expect(isCompleted(ids(1, 3), 3)).toBe(false);
    expect(isCompleted(undefined, 3)).toBe(false);
  });

  test("episodes past the last one do not make up for missing ones", () => {
    expect(isCompleted(ids(1, 2, 4), 3)).toBe(false);
  });

  test("an unknown episode count is never complete", () => {
    expect(isCompleted(ids(1, 2, 3), undefined)).toBe(false);
    expect(isCompleted(ids(1), 0)).toBe(false);
  });
});

test("getCompletedIds prefers the user's episode count", () => {
  const anime = [1, 2, 3].map((malId) => ({ malId, title: "", imageUrl: "" }));
  const watched = (malId: number, episodeId: number): EpisodeStore => ({
    malId,
    episodeId,
    // the file may be deleted, what counts is that it was watched
    state: "prepared",
    whenFinished: new Date(),
  });
  const completed = getCompletedIds(
    anime,
    [{ malId: 2, mappingType: "single", episodeCountOverride: 2 }],
    [
      watched(1, 1),
      watched(2, 1),
      watched(2, 2),
      watched(3, 1),
      { malId: 3, episodeId: 2, state: "pending" },
    ],
    (malId) => ({ 1: 1, 2: 12, 3: 2 })[malId],
  );
  expect([...completed]).toEqual([1, 2]);
});

describe("visibility", () => {
  test("completed anime are hidden until the user shows them", () => {
    expect(isHidden({}, true)).toBe(true);
    expect(isHidden({}, false)).toBe(false);
    expect(isHidden({ visibility: "visible" }, true)).toBe(false);
    expect(isHidden({ visibility: "hidden" }, false)).toBe(true);
  });

  test("hiding and showing always has the wanted effect", () => {
    for (const completed of [true, false]) {
      for (const hide of [true, false]) {
        const visibility = getVisibility(hide, completed);
        expect(isHidden({ visibility }, completed)).toBe(hide);
      }
    }
  });

  test("an anime that is shown again is still hidden once completed", () => {
    const visibility = getVisibility(false, false);
    expect(isHidden({ visibility }, true)).toBe(true);
  });
});

test("filters", () => {
  const list = [
    { name: "watching", completed: false },
    { name: "done", completed: true },
    { name: "done, shown", completed: true, visibility: "visible" as const },
    { name: "hidden", completed: false, visibility: "hidden" as const },
  ];
  const names = (filter: WatchlistFilter) =>
    list
      .filter((a) => matchesFilter(a, a.completed, filter))
      .map((a) => a.name);

  expect(names("visible")).toEqual(["watching", "done, shown"]);
  expect(names("completed")).toEqual(["done", "done, shown"]);
  expect(names("hidden")).toEqual(["done", "hidden"]);
});
