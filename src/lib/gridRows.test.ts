import { describe, expect, test } from "bun:test";
import { getGridRowCount } from "./gridRows";

const grid = { columns: 5, visibleRows: 3 };

describe("getGridRowCount", () => {
  test("without loaders only the items take up rows", () => {
    expect(
      getGridRowCount({ ...grid, itemCount: 12, showLoaders: false }),
    ).toBe(3);
    expect(getGridRowCount({ ...grid, itemCount: 0, showLoaders: false })).toBe(
      0,
    );
  });

  test("loaders fill the screen while there are no items", () => {
    expect(getGridRowCount({ ...grid, itemCount: 0, showLoaders: true })).toBe(
      3,
    );
  });

  test("loaders fill what the items leave empty on the screen", () => {
    expect(getGridRowCount({ ...grid, itemCount: 7, showLoaders: true })).toBe(
      3,
    );
  });

  test("past the screen loaders only complete the last row", () => {
    expect(getGridRowCount({ ...grid, itemCount: 22, showLoaders: true })).toBe(
      5,
    );
  });

  test("a full last row is followed by one row of loaders", () => {
    expect(getGridRowCount({ ...grid, itemCount: 25, showLoaders: true })).toBe(
      6,
    );
  });
});
