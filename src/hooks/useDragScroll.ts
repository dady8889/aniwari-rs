import { useRef, useEffect } from "react";

const DRAG_THRESHOLD = 5;

/**
 * Enables click-and-drag horizontal scrolling on a Radix ScrollArea viewport.
 * Listens in capture phase so it works over interactive children (links).
 * Preserves click-to-navigate: only suppresses click after a real drag.
 */
export const useDragScroll = () => {
  const ref = useRef<HTMLDivElement>(null);
  const state = useRef({
    isDown: false,
    didDrag: false,
    startX: 0,
    scrollLeft: 0,
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      state.current = {
        isDown: true,
        didDrag: false,
        startX: e.clientX,
        scrollLeft: el.scrollLeft,
      };
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!state.current.isDown) return;
      const dx = e.clientX - state.current.startX;
      if (Math.abs(dx) > DRAG_THRESHOLD) {
        state.current.didDrag = true;
      }
      if (state.current.didDrag) {
        el.scrollLeft = state.current.scrollLeft - dx;
      }
    };

    const onMouseUp = () => {
      state.current.isDown = false;
    };

    // Suppress click (link navigation) after a drag
    const onClick = (e: MouseEvent) => {
      if (state.current.didDrag) {
        e.preventDefault();
        e.stopPropagation();
        state.current.didDrag = false;
      }
    };

    // Prevent native browser drag (image/link dragging) which steals mouse events
    const onDragStart = (e: DragEvent) => {
      if (state.current.isDown) {
        e.preventDefault();
      }
    };

    el.addEventListener("mousedown", onMouseDown, true);
    el.addEventListener("dragstart", onDragStart, true);
    el.addEventListener("click", onClick, true);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);

    return () => {
      el.removeEventListener("mousedown", onMouseDown, true);
      el.removeEventListener("dragstart", onDragStart, true);
      el.removeEventListener("click", onClick, true);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, []);

  return ref;
};
