import { cn } from "@/lib/utils";
import type { CSSProperties, ReactNode } from "react";

/** Keeps the last cards of a large screen from appearing too late. */
const MAX_ORDER = 20;

/**
 * Lets the cards inside pop in after the ones with a lower order. The length of
 * one step is part of the `pop-in` animation. Does not affect the layout.
 */
export const PopInOrder = ({
  order,
  animate = true,
  onDone,
  children,
}: {
  order: number;
  /** Pass false for cards that should simply be there. */
  animate?: boolean;
  /**
   * Called once the cards popped in. Turn `animate` off then, if they can be
   * moved, as the browser plays the animation again for a moved element.
   */
  onDone?: () => void;
  children: ReactNode;
}) => (
  <div
    className={cn("contents", !animate && "*:animate-none!")}
    onAnimationEnd={(e) => {
      if (e.animationName === "pop-in") onDone?.();
    }}
    style={{ "--pop-in-order": Math.min(order, MAX_ORDER) } as CSSProperties}
  >
    {children}
  </div>
);
