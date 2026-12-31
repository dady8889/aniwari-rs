import type { JSX } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import React, { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { useTvMode } from "@/contexts/tvModeContext";
import { panelClassName } from "./section";
import { ScrollArea, ScrollBar } from "./ui/scroll-area";

/**
 * VirtualizedTable component to render a card with virtualized rows.
 * Supports infinite scrolling mechanism using the forceRows, loader and component props.
 *
 * @param {number} [itemHeight] - The height of each item in the list. Grows with the text in TV mode.
 * @param {number} itemCount - The total number of items in the list.
 * @param {number} overscan - The number of items to render beyond the visible area for smoother scrolling.
 * @param {function} [forceRows] - Optional function to force a specific number of rows.
 * @param {function} [loader] - Optional function to load more items when the user scrolls to the bottom.
 * @param {function} [component] - Optional function to render each item. Receives a boolean indicating if it's a loader row and the item index.
 *
 * @returns {JSX.Element} The rendered InfiniteScroll component.
 */
export const VirtualizedTable = ({
  itemHeight = 48,
  itemCount,
  overscan,
  forceRows,
  loader,
  component,
  className,
}: {
  itemHeight?: number;
  itemCount: number;
  overscan: number;
  forceRows?: (rows: number) => number;
  loader?: () => void;
  component?: (isLoaderRow: boolean, itemIndex: number) => React.ReactNode;
  className?: string;
}): JSX.Element => {
  const { tvScale } = useTvMode();
  const rowHeight = Math.round(itemHeight * tvScale);
  const rowCount = forceRows ? forceRows(itemCount) : itemCount;

  const scrollViewPortRef = useRef<HTMLDivElement>(null);

  const rowVirtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollViewPortRef.current,
    estimateSize: () => rowHeight,
    overscan: overscan,
  });

  // Measure the rows again when their height changes (e.g. TV mode toggle)
  useEffect(() => {
    rowVirtualizer.measure();
  }, [rowHeight]);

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
    <ScrollArea
      ref={scrollViewPortRef}
      gutter
      className={cn("h-full", className)}
    >
      <div
        className={cn(
          panelClassName,
          "relative box-content overflow-hidden",
          rowCount === 0 && "hidden",
        )}
        style={{ height: `${rowVirtualizer.getTotalSize()}px` }}
      >
        {virtualItems.map((virtualRow) => {
          const isLoaderRow = virtualRow.index > itemCount - 1;

          return (
            <div
              key={virtualRow.index}
              className={cn(
                "flex items-center",
                virtualRow.index < rowCount - 1 && "border-b",
              )}
              style={{
                position: "absolute",
                left: 0,
                width: "100%",
                height: `${virtualRow.size}px`,
                transform: `translateY(${virtualRow.start}px)`,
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
