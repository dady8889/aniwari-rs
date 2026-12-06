import { describe, expect, test } from "bun:test";
import { parseBatchSearchString, parseSearchString } from "./searchString";

describe("parseSearchString", () => {
  test("@ep is replaced with the zero-padded episode number", () => {
    expect(parseSearchString("[SubsPlease] Frieren - @ep (1080p)", 3)).toBe(
      "[SubsPlease] Frieren - 03 (1080p)",
    );
  });

  test("@ep does not pad numbers that already have two digits", () => {
    expect(parseSearchString("Frieren @ep", 12)).toBe("Frieren 12");
    expect(parseSearchString("One Piece @ep", 1071)).toBe("One Piece 1071");
  });

  test("@EP is replaced without padding", () => {
    expect(parseSearchString("Frieren @EP", 3)).toBe("Frieren 3");
  });

  test("@ep+N offsets the episode number (split-cour numbering)", () => {
    expect(parseSearchString("Frieren S2 - @ep+28", 1)).toBe(
      "Frieren S2 - 29",
    );
    expect(parseSearchString("Show @ep+2", 5)).toBe("Show 07");
    expect(parseSearchString("Show @EP+2", 5)).toBe("Show 7");
  });

  test("every placeholder in the string is replaced", () => {
    expect(parseSearchString("@ep|@EP+1", 4)).toBe("04|5");
  });

  test("a string without placeholders is left as is", () => {
    expect(parseSearchString("Frieren batch", 4)).toBe("Frieren batch");
  });
});

describe("parseBatchSearchString", () => {
  test("placeholders are removed and whitespace collapsed", () => {
    expect(parseBatchSearchString("[SubsPlease] Frieren - @ep (1080p)")).toBe(
      "[SubsPlease] Frieren - (1080p)",
    );
  });

  test("offset placeholders are removed as well", () => {
    expect(parseBatchSearchString("  Frieren   @ep+28  ")).toBe("Frieren");
    expect(parseBatchSearchString("Frieren @EP")).toBe("Frieren");
  });
});
