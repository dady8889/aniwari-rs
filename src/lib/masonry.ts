/**
 * Splits the items into columns of a similar height. Every item goes to the
 * column that is the shortest so far, so the first ones line up at the top from
 * left to right.
 */
export const packIntoColumns = <T>(
  items: T[],
  columnCount: number,
  getHeight: (item: T) => number,
): T[][] => {
  const columns = Array.from({ length: Math.max(1, columnCount) }, () => ({
    height: 0,
    items: [] as T[],
  }));

  for (const item of items) {
    const shortest = columns.reduce((a, b) => (b.height < a.height ? b : a));
    shortest.items.push(item);
    shortest.height += getHeight(item);
  }

  return columns.map((column) => column.items);
};
