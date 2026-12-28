import { useScrollEdges } from "@/hooks/useScrollEdges";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PointerEvent, RefObject, useCallback, useEffect, useRef } from "react";

/** Full scrolling speed, in pixels per second. */
const SCROLL_SPEED = 700;
/** Time to reach the full speed, so that merely crossing the area barely scrolls. */
const RAMP_UP_MS = 500;

const ScrollChevron = ({
  side,
  visible,
  scrollRef,
  className,
}: {
  side: "left" | "right";
  visible: boolean;
  scrollRef: RefObject<HTMLElement | null>;
  className?: string;
}) => {
  const frame = useRef<number | undefined>(undefined);

  const stop = useCallback(() => {
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    frame.current = undefined;
  }, []);

  // Stops at the end of the list, and when the page is left while scrolling
  useEffect(() => {
    if (!visible) stop();
    return stop;
  }, [visible, stop]);

  const start = (e: PointerEvent) => {
    // A pressed button means the list is being dragged across the chevron
    if (e.buttons !== 0) return stop();
    if (!visible || frame.current !== undefined) return;

    const direction = side === "left" ? -1 : 1;
    const startTime = performance.now();
    let lastTime = startTime;
    // Browsers may round scroll offsets, so only whole pixels are scrolled
    let pending = 0;

    const step = (time: number) => {
      const elapsed = Math.max(0, time - lastTime);
      const ramp = Math.min(1, Math.max(0, time - startTime) / RAMP_UP_MS);
      lastTime = Math.max(lastTime, time);

      pending += (SCROLL_SPEED * ramp * elapsed) / 1000;
      const pixels = Math.trunc(pending);
      pending -= pixels;
      if (pixels > 0) scrollRef.current?.scrollBy(direction * pixels, 0);

      frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };

  const Icon = side === "left" ? ChevronLeft : ChevronRight;

  return (
    <div
      // Pointer only, the focusable cards scroll into view on their own
      aria-hidden
      data-side={side}
      onPointerEnter={start}
      // Starts scrolling once a drag that ended over the chevron is released
      onPointerMove={start}
      onPointerLeave={stop}
      className={cn(
        "absolute inset-y-0 z-10 flex w-16 items-center from-black/80 to-transparent text-white",
        "transition-[opacity,visibility] duration-300",
        // Touch users swipe, so the chevron is only a hint there
        "pointer-coarse:pointer-events-none",
        side === "left"
          ? "left-0 justify-start bg-linear-to-r"
          : "right-0 justify-end bg-linear-to-l",
        !visible && "invisible opacity-0",
        className,
      )}
    >
      <Icon className="size-10 drop-shadow-md" />
    </div>
  );
};

/**
 * Chevrons over the edges of a horizontally scrollable element, each shown only
 * while there is more content on its side. Hovering one scrolls the element.
 * Must be rendered next to the scrolling element, inside a `relative isolate`
 * container.
 */
export const ScrollChevrons = ({
  scrollRef,
  className,
}: {
  scrollRef: RefObject<HTMLElement | null>;
  className?: string;
}) => {
  const { canScrollLeft, canScrollRight } = useScrollEdges(scrollRef);

  return (
    <>
      <ScrollChevron
        side="left"
        visible={canScrollLeft}
        scrollRef={scrollRef}
        className={className}
      />
      <ScrollChevron
        side="right"
        visible={canScrollRight}
        scrollRef={scrollRef}
        className={className}
      />
    </>
  );
};
