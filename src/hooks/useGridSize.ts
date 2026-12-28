import { useState, useEffect } from "react";

// Hook to dynamically calculate how many columns and rows fit into the container
export const useGridSize = (
  columnWidth: number,
  rowHeight: number,
  sizeReference: React.RefObject<HTMLDivElement | null>
) => {
  const [columns, setColumns] = useState(3);
  const [visibleRows, setVisibleRows] = useState(0);

  useEffect(() => {
    const refNode = sizeReference.current;
    const updateSize = () => {
      const width = refNode?.clientWidth || window.innerWidth;
      setColumns(Math.max(1, Math.floor(width / columnWidth)));
      setVisibleRows(Math.ceil((refNode?.clientHeight ?? 0) / rowHeight));
    };

    const resizeObserver = new ResizeObserver(updateSize);
    if (refNode) {
      resizeObserver.observe(refNode);
    }

    updateSize();

    return () => {
      if (refNode) {
        resizeObserver.unobserve(refNode);
      }
    };
  }, [columnWidth, rowHeight, sizeReference]);

  return { columns, visibleRows };
};
