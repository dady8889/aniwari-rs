import type { JSX } from "react";
import { useColumns } from "@/hooks/useColumns";
import { useVirtualizer } from "@tanstack/react-virtual";
import React, { useCallback, useEffect, useRef } from "react";
import { ScrollArea, ScrollBar } from "./ui/scroll-area";

/**
 * VirtualizedGrid component to render a grid of items with virtualized rows.
 * Columns are calculated based on the itemWidth and the width of the scroll area.
 * Supports infinite scrolling mechanism using the forceRows, loader and component props.
 *
 * @param {number} itemHeight - The height of each item in the list.
 * @param {number} itemWidth - The width of each item in the list.
 * @param {number} itemCount - The total number of items in the list.
 * @param {number} overscan - The number of items to render beyond the visible area for smoother scrolling.
 * @param {number} [gap] - Optional gap between items in grid.
 * @param {function} [forceRows] - Optional function to force a specific number of rows.
 * @param {function} [loader] - Optional function to load more items when the user scrolls to the bottom.
 * @param {function} [component] - Optional function to render each item. Receives a boolean indicating if it's a loader row and the item index.
 *
 * @returns {JSX.Element} The rendered InfiniteScroll component.
 */
export const VirtualizedGrid = ({
  itemHeight,
  itemWidth,
  itemCount,
  overscan,
  gap,
  forceRows,
  loader,
  component,
}: {
  itemHeight: number;
  itemWidth: number;
  itemCount: number;
  overscan: number;
  gap?: number;
  forceRows?: (rows: number) => number;
  loader?: () => void;
  component?: (isLoaderRow: boolean, itemIndex: number) => React.ReactNode;
}): JSX.Element => {
  const padding = gap ?? 20;
  const widthWithPadding = itemWidth + padding;
  const heightWithPadding = itemHeight + padding;

  const scrollViewPortRef = useRef<HTMLDivElement>(null);
  const columns = useColumns(widthWithPadding, scrollViewPortRef);
  const calculateRows = useCallback(
    (itemsCount: number) => {
      return Math.ceil(itemsCount / columns);
    },
    [columns],
  );

  const rowVirtualizer = useVirtualizer({
    count: forceRows
      ? forceRows(calculateRows(itemCount))
      : calculateRows(itemCount),
    getScrollElement: () => scrollViewPortRef.current,
    estimateSize: () => heightWithPadding,
    overscan: overscan,
  });

  // Re-measure all rows when item height changes (e.g. TV mode toggle)
  useEffect(() => {
    rowVirtualizer.measure();
  }, [heightWithPadding]);

  // UseEffect to fetch next page when user scrolls to the bottom
  useEffect(() => {
    const [lastItem] = [...rowVirtualizer.getVirtualItems()].reverse();

    if (!lastItem) {
      return;
    }

    if (lastItem.index < calculateRows(itemCount)) {
      return;
    }

    loader?.();
  }, [loader, rowVirtualizer.getVirtualItems(), columns]);

  return (
    <ScrollArea ref={scrollViewPortRef}>
      <div
        style={{
          height: `${rowVirtualizer.getTotalSize()}px`,
          width: "100%",
          position: "relative",
        }}
      >
        {rowVirtualizer.getVirtualItems().map((virtualRow) => {
          const isLoaderRow = virtualRow.index > calculateRows(itemCount) - 1;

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
                    {component?.(isLoaderRow, itemIndex)}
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
