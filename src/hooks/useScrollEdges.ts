import { RefObject, useEffect, useState } from "react";

/** Scroll offsets can be fractional, so the end may never be hit exactly. */
const EDGE_TOLERANCE = 1;

/**
 * Tracks whether an element has more content to scroll to on either side.
 *
 * @param ref - The scrolling element. Its first child must wrap the content.
 */
export const useScrollEdges = (ref: RefObject<HTMLElement | null>) => {
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const update = () => {
      const maxScrollLeft = el.scrollWidth - el.clientWidth;
      setCanScrollLeft(el.scrollLeft > EDGE_TOLERANCE);
      setCanScrollRight(el.scrollLeft < maxScrollLeft - EDGE_TOLERANCE);
    };

    update();
    el.addEventListener("scroll", update, { passive: true });

    // The content is observed too, as it grows once the data is loaded
    const resizeObserver = new ResizeObserver(update);
    resizeObserver.observe(el);
    if (el.firstElementChild) resizeObserver.observe(el.firstElementChild);

    return () => {
      el.removeEventListener("scroll", update);
      resizeObserver.disconnect();
    };
  }, [ref]);

  return { canScrollLeft, canScrollRight };
};
