import type { JSX } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import React, { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { ScrollArea, ScrollBar } from "./ui/scroll-area";

/**
 * VirtualizedTable component to render a table of items with virtualized rows.
 * Supports infinite scrolling mechanism using the forceRows, loader and component props.
 *
 * @param {number} itemHeight - The height of each item in the list.
 * @param {number} itemCount - The total number of items in the list.
 * @param {number} overscan - The number of items to render beyond the visible area for smoother scrolling.
 * @param {number} [gap] - Optional gap between items in grid.
 * @param {function} [forceRows] - Optional function to force a specific number of rows.
 * @param {function} [loader] - Optional function to load more items when the user scrolls to the bottom.
 * @param {function} [component] - Optional function to render each item. Receives a boolean indicating if it's a loader row and the item index.
 *
 * @returns {JSX.Element} The rendered InfiniteScroll component.
 */
export const VirtualizedTable = ({
  itemHeight,
  itemCount,
  overscan,
  gap,
  forceRows,
  loader,
  component,
  className,
}: {
  itemHeight: number;
  itemCount: number;
  overscan: number;
  gap?: number;
  forceRows?: (rows: number) => number;
  loader?: () => void;
  component?: (isLoaderRow: boolean, itemIndex: number) => React.ReactNode;
  className?: string;
}): JSX.Element => {
  const padding = gap ?? 20;
  const heightWithPadding = itemHeight + padding;

  const scrollViewPortRef = useRef<HTMLDivElement>(null);

  const rowVirtualizer = useVirtualizer({
    count: forceRows ? forceRows(itemCount) : itemCount,
    getScrollElement: () => scrollViewPortRef.current,
    estimateSize: () => heightWithPadding,
    overscan: overscan,
  });

  const virtualItems = rowVirtualizer.getVirtualItems();
  const lastItem = virtualItems[virtualItems.length - 1];

  // UseEffect to fetch next page when user scrolls to the bottom
  useEffect(() => {
    if (!lastItem) {
      return;
    }

    if (lastItem.index < itemCount) {
      return;
    }

    loader?.();
  }, [lastItem?.index, loader, itemCount]);

  return (
    <ScrollArea ref={scrollViewPortRef} className={cn("h-full", className)}>
      <div
        style={{
          height: `${rowVirtualizer.getTotalSize()}px`,
          width: "100%",
          position: "relative",
        }}
      >
        {virtualItems.map((virtualRow) => {
          const isLoaderRow = virtualRow.index > itemCount - 1;

          return (
            <div
              key={virtualRow.index}
              className="flex"
              style={{
                position: "absolute",
                left: 0,
                width: "100%",
                height: `${virtualRow.size}px`,
                transform: `translateY(${virtualRow.start}px)`,
                gap: `${padding}px`,
                paddingRight: "1rem",
              }}
            >
              <React.Fragment key={virtualRow.index}>
                {component?.(isLoaderRow, virtualRow.index)}
              </React.Fragment>
            </div>
          );
        })}
      </div>
      <ScrollBar orientation="vertical" />
    </ScrollArea>
  );
};
