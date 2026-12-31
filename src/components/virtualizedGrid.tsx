import type { JSX } from "react";
import { useGridSize } from "@/hooks/useGridSize";
import { useScrollRestoration } from "@/hooks/useScrollRestoration";
import { getGridRowCount } from "@/lib/gridRows";
import { useVirtualizer } from "@tanstack/react-virtual";
import React, { useEffect, useRef, useState } from "react";
import { PopInOrder } from "./popInOrder";
import { ScrollArea, ScrollBar } from "./ui/scroll-area";

/** How long after opening the page its rows still pop in one after another. */
const ENTRY_MS = 300;

/** Holds one item, and keeps the way it appears for as long as it is there. */
const GridSlot = ({
  order,
  followOrder,
  isMoved,
  children,
}: {
  order: number;
  /** Whether the order may still change, e.g. as the scroll is restored. */
  followOrder: boolean;
  /** Whether the item was already on the page, so it must not pop in again. */
  isMoved: boolean;
  children: React.ReactNode;
}) => {
  const [keptOrder, setKeptOrder] = useState(order);
  const [animate, setAnimate] = useState(!isMoved);

  if (followOrder && order !== keptOrder) {
    setKeptOrder(order);
  }

  return (
    <PopInOrder
      order={keptOrder}
      animate={animate}
      onDone={() => setAnimate(false)}
    >
      {children}
    </PopInOrder>
  );
};

/** One row of the grid, whose items pop in from left to right. */
const GridRow = ({
  rowsBefore,
  isEntering,
  columns,
  style,
  renderSlot,
}: {
  /** Number of visible rows above this one. */
  rowsBefore: number;
  /** Whether the page has just been opened. */
  isEntering: boolean;
  columns: number;
  style: React.CSSProperties;
  renderSlot: (columnIndex: number) => {
    key: string;
    isMoved: boolean;
    content: React.ReactNode;
  };
}) => {
  const isMountedRef = useRef(false);
  useEffect(() => {
    isMountedRef.current = true;
  }, []);

  // A row that is scrolled in doesn't wait for the ones above it, but new items
  // in rows that are already there come one after another
  const firstOrder =
    isEntering || isMountedRef.current ? rowsBefore * columns : 0;

  return (
    <div className="flex justify-center" style={style}>
      {Array.from({ length: columns }).map((_, columnIndex) => {
        const { key, isMoved, content } = renderSlot(columnIndex);
        return (
          <GridSlot
            key={key}
            order={firstOrder + columnIndex}
            followOrder={isEntering}
            isMoved={isMoved}
          >
            {content}
          </GridSlot>
        );
      })}
    </div>
  );
};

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
 * @param {function} [getItemKey] - Identifies an item. Needed when items can change their index, so they don't pop in again when they move.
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
  getItemKey = (itemIndex) => itemIndex,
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
  getItemKey?: (itemIndex: number) => React.Key | undefined;
  component?: (isLoader: boolean, itemIndex: number) => React.ReactNode;
}): JSX.Element => {
  const padding = gap ?? 20;
  const widthWithPadding = itemWidth + padding;
  const heightWithPadding = itemHeight + padding;

  const [openedAt] = useState(() => performance.now());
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

  const isEntering = performance.now() - openedAt < ENTRY_MS;
  const firstVisibleRow = Math.floor(
    (rowVirtualizer.scrollOffset ?? 0) / heightWithPadding,
  );

  // The items on the page before this render
  const shownKeysRef = useRef<ReadonlySet<string>>(new Set());
  const renderedKeys = new Set<string>();
  useEffect(() => {
    shownKeysRef.current = renderedKeys;
  });

  const renderSlot = (itemIndex: number) => {
    const isItem = itemIndex < itemCount;
    const key = isItem
      ? `item-${getItemKey(itemIndex) ?? itemIndex}`
      : `slot-${itemIndex}`;
    const isMoved = isItem && shownKeysRef.current.has(key);
    if (isItem) renderedKeys.add(key);

    return {
      key,
      isMoved,
      content: component?.(showLoaders && !isItem, itemIndex),
    };
  };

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
            <GridRow
              key={virtualRow.index}
              rowsBefore={Math.max(0, virtualRow.index - firstVisibleRow)}
              isEntering={isEntering}
              columns={columns}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: `${virtualRow.size}px`,
                transform: `translateY(${virtualRow.start}px)`,
                gap: `${padding}px`,
              }}
              renderSlot={(columnIndex) =>
                renderSlot(virtualRow.index * columns + columnIndex)
              }
            />
          );
        })}
      </div>
      <ScrollBar orientation="vertical" />
    </ScrollArea>
  );
};
