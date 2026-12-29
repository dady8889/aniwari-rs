import { describe, expect, test } from "bun:test";
import { packIntoColumns } from "./masonry";

const pack = (heights: number[], columns: number) =>
  packIntoColumns(heights, columns, (height) => height);

describe("packIntoColumns", () => {
  test("the first items line up from left to right", () => {
    expect(pack([5, 3, 4], 3)).toEqual([[5], [3], [4]]);
  });

  test("further items go below the shortest column", () => {
    expect(pack([5, 3, 4, 3, 1], 3)).toEqual([[5], [3, 3], [4, 1]]);
  });

  test("columns without items stay empty", () => {
    expect(pack([2], 3)).toEqual([[2], [], []]);
  });

  test("there is always at least one column", () => {
    expect(pack([1, 2], 0)).toEqual([[1, 2]]);
  });
});
