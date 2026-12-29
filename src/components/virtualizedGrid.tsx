import type { JSX } from "react";
import { useGridSize } from "@/hooks/useGridSize";
import { useScrollRestoration } from "@/hooks/useScrollRestoration";
import { getGridRowCount } from "@/lib/gridRows";
import { useVirtualizer } from "@tanstack/react-virtual";
import React, { useEffect, useRef } from "react";
import { ScrollArea, ScrollBar } from "./ui/scroll-area";

/**
 * VirtualizedGrid component to render a grid of items with virtualized rows.
 * Columns are calculated based on the itemWidth and the width of the scroll area.
 * Supports infinite scrolling mechanism using the showLoaders, loader and component props.
 *
 * @param {number} itemHeight - The height of each item in the list.
 * @param {number} itemWidth - The width of each item in the list.
 * @param {number} itemCount - The total number of items in the list.
 * @param {number} overscan - The number of items to render beyond the visible area for smoother scrolling.
 * @param {number} [gap] - Optional gap between items in grid.
 * @param {boolean} [showLoaders] - Fill the empty slots after the items with loaders. Meant for when the number of items is not known yet.
 * @param {number} [loadedCount] - Number of items whose data is loaded, if it differs from itemCount.
 * @param {boolean} [restoreScroll] - Return to the last scroll position when the user navigates back to the page.
 * @param {function} [loader] - Optional function to load more items when the user scrolls past the loaded ones.
 * @param {function} [component] - Optional function to render each slot. Receives a boolean indicating if it's a loader and the item index.
 *   Slots past the last item are rendered as well, to keep the last row aligned.
 *
 * @returns {JSX.Element} The rendered InfiniteScroll component.
 */
export const VirtualizedGrid = ({
  itemHeight,
  itemWidth,
  itemCount,
  overscan,
  gap,
  showLoaders = false,
  loadedCount = itemCount,
  restoreScroll = false,
  loader,
  component,
}: {
  itemHeight: number;
  itemWidth: number;
  itemCount: number;
  overscan: number;
  gap?: number;
  showLoaders?: boolean;
  loadedCount?: number;
  restoreScroll?: boolean;
  loader?: () => void;
  component?: (isLoader: boolean, itemIndex: number) => React.ReactNode;
}): JSX.Element => {
  const padding = gap ?? 20;
  const widthWithPadding = itemWidth + padding;
  const heightWithPadding = itemHeight + padding;

  const scrollViewPortRef = useRef<HTMLDivElement>(null);
  const { columns, visibleRows } = useGridSize(
    widthWithPadding,
    heightWithPadding,
    scrollViewPortRef,
  );

  const rowVirtualizer = useVirtualizer({
    count: getGridRowCount({ itemCount, columns, visibleRows, showLoaders }),
    getScrollElement: () => scrollViewPortRef.current,
    estimateSize: () => heightWithPadding,
    overscan: overscan,
  });

  // The height is only right once the columns are measured (visibleRows > 0)
  useScrollRestoration(
    scrollViewPortRef,
    "grid",
    restoreScroll && itemCount > 0 && visibleRows > 0,
  );

  // Re-measure all rows when item height changes (e.g. TV mode toggle)
  useEffect(() => {
    rowVirtualizer.measure();
  }, [heightWithPadding]);

  // UseEffect to fetch next page when user scrolls past the loaded items
  useEffect(() => {
    const [lastItem] = [...rowVirtualizer.getVirtualItems()].reverse();

    if (!lastItem) {
      return;
    }

    if ((lastItem.index + 1) * columns <= loadedCount) {
      return;
    }

    loader?.();
  }, [loader, rowVirtualizer.getVirtualItems(), columns, loadedCount]);

  return (
    <ScrollArea ref={scrollViewPortRef} gutter className="grow">
      <div
        style={{
          height: `${rowVirtualizer.getTotalSize()}px`,
          width: "100%",
          position: "relative",
        }}
      >
        {rowVirtualizer.getVirtualItems().map((virtualRow) => {
          return (
            <div
              key={virtualRow.index}
              className="flex justify-center"
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: `${virtualRow.size}px`,
                transform: `translateY(${virtualRow.start}px)`,
                gap: `${padding}px`,
              }}
            >
              {Array.from({ length: columns }).map((_, colIndex) => {
                const itemIndex = virtualRow.index * columns + colIndex;
                return (
                  <React.Fragment key={itemIndex}>
                    {component?.(
                      showLoaders && itemIndex >= itemCount,
                      itemIndex,
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          );
        })}
      </div>
      <ScrollBar orientation="vertical" />
    </ScrollArea>
  );
};
