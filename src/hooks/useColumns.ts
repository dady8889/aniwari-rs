import { useState, useEffect } from "react";

// Hook to dynamically calculate the number of columns based on the width of the container
export const useColumns = (
  columnWidth: number,
  sizeReference: React.RefObject<HTMLDivElement | null>
) => {
  const [columns, setColumns] = useState(3);

  useEffect(() => {
    const refNode = sizeReference.current;
    const updateColumns = () => {
      const width = refNode?.clientWidth || window.innerWidth;
      const newColumns = Math.max(1, Math.floor(width / columnWidth));
      setColumns(newColumns);
    };

    const resizeObserver = new ResizeObserver(updateColumns);
    if (refNode) {
      resizeObserver.observe(refNode);
    }

    updateColumns();

    return () => {
      if (refNode) {
        resizeObserver.unobserve(refNode);
      }
    };
  }, [columnWidth, sizeReference]);

  return columns;
};
