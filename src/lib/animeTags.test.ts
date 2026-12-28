import { describe, expect, test } from "bun:test";
import { hasAllTags } from "./animeTags";

const anime = {
  genres: ["Comedy", "Fantasy"],
  tags: ["Comedy", "Fantasy", "Isekai"],
};

describe("hasAllTags", () => {
  test("matches everything when no tags are selected", () => {
    expect(hasAllTags(anime, [])).toBe(true);
    expect(hasAllTags({ genres: [] }, [])).toBe(true);
  });

  test("requires every selected tag", () => {
    expect(hasAllTags(anime, ["Comedy", "Isekai"])).toBe(true);
    expect(hasAllTags(anime, ["Comedy", "Horror"])).toBe(false);
  });

  test("falls back to the genres for data cached without tags", () => {
    expect(hasAllTags({ genres: ["Comedy"] }, ["Comedy"])).toBe(true);
    expect(hasAllTags({ genres: ["Comedy"] }, ["Isekai"])).toBe(false);
  });
});
