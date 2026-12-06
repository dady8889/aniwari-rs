import { RefObject, useEffect, useState } from "react";

export const useOverflow = (ref: RefObject<HTMLElement | null>) => {
  const [isOverflowing, setIsOverflowing] = useState(false);

  useEffect(() => {
    const refNode = ref.current;

    const checkOverflow = () => {
      if (refNode) {
        const isOverflow = refNode.scrollWidth > refNode.clientWidth;
        setIsOverflowing(isOverflow);
      }
    };

    checkOverflow();

    const resizeObserver = new ResizeObserver(checkOverflow);
    if (refNode) {
      resizeObserver.observe(refNode);
    }

    return () => {
      if (refNode) {
        resizeObserver.unobserve(refNode);
      }
    };
  }, [ref]);

  return { isOverflowing };
};
