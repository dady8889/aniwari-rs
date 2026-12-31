import { useLayoutEffect, useState } from "react";

// Hook to dynamically calculate how many columns and rows fit into the container
export const useGridSize = (
  columnWidth: number,
  rowHeight: number,
  sizeReference: React.RefObject<HTMLDivElement | null>
) => {
  const [columns, setColumns] = useState(3);
  const [visibleRows, setVisibleRows] = useState(0);

  // Layout effect, so the grid is never painted with a wrong number of columns.
  // The referenced element can't be a parent of the component using this, as its
  // ref would not be set yet.
  useLayoutEffect(() => {
    const refNode = sizeReference.current;
    const updateSize = () => {
      let width = window.innerWidth;
      if (refNode?.clientWidth) {
        // The client width includes the padding, which the columns can't use
        const { paddingLeft, paddingRight } = getComputedStyle(refNode);
        width =
          refNode.clientWidth -
          parseFloat(paddingLeft) -
          parseFloat(paddingRight);
      }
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
