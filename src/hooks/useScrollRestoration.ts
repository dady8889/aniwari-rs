import { useRouter } from "@tanstack/react-router";
import { RefObject, useEffect, useLayoutEffect } from "react";

interface ScrollPosition {
  left: number;
  top: number;
}

/** Positions by history entry and scroll area. Lives as long as the app. */
const positions = new Map<string, ScrollPosition>();

const getPositionKey = (
  location: { href: string; state: { __TSR_key?: string } },
  id: string,
) => `${location.state.__TSR_key ?? location.href}:${id}`;

/**
 * Restores the scroll position of an element when the user navigates back to
 * the page. Opening the page anew creates a new history entry, so it starts at
 * the top.
 *
 * The router's own `scrollRestoration` is not used, because it matches elements
 * by their DOM path, which leaks positions between pages sharing a layout, and
 * it restores before asynchronously loaded content is rendered.
 *
 * @param ref - The scrolling element.
 * @param id - Identifies the element, unique within the page.
 * @param ready - Whether the content is rendered, i.e. there is something to scroll.
 */
export const useScrollRestoration = (
  ref: RefObject<HTMLElement | null>,
  id: string,
  ready: boolean,
) => {
  const router = useRouter();

  // Layout effect, so the page is never painted at the top first
  useLayoutEffect(() => {
    if (!ready || !ref.current) return;

    const key = getPositionKey(router.latestLocation, id);
    const position = positions.get(key);
    if (!position) return;

    ref.current.scrollLeft = position.left;
    ref.current.scrollTop = position.top;
    positions.delete(key);
  }, [router, ref, id, ready]);

  useEffect(() => {
    if (!ready) return;

    // Runs while the page being left is still mounted
    return router.subscribe("onBeforeLoad", ({ fromLocation }) => {
      if (!fromLocation || !ref.current) return;

      positions.set(getPositionKey(fromLocation, id), {
        left: ref.current.scrollLeft,
        top: ref.current.scrollTop,
      });
    });
  }, [router, ref, id, ready]);
};
