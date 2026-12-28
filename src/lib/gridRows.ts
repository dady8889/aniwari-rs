/**
 * Number of rows a grid needs for `itemCount` items.
 *
 * With `showLoaders` the grid is still waiting for an unknown number of items:
 * loaders take the slots left over in the last row and any row that is still
 * empty on the screen. There is always room for at least one loader, so
 * scrolling to it can request the next page.
 */
export const getGridRowCount = ({
  itemCount,
  columns,
  visibleRows,
  showLoaders,
}: {
  itemCount: number;
  columns: number;
  visibleRows: number;
  showLoaders: boolean;
}): number =>
  showLoaders
    ? Math.max(Math.ceil((itemCount + 1) / columns), visibleRows)
    : Math.ceil(itemCount / columns);
