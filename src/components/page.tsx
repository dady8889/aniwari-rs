import { cn } from "@/lib/utils";
import type { ReactNode } from "react";
import { FloatingNav } from "./nav/floatingNav";
import { ScrollArea } from "./ui/scroll-area";

interface PageProps {
  /** Buttons on the left edge. The content leaves room for them. */
  nav?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** A page that fills the window, whose content scrolls on its own. */
export const Page = ({ nav, className, children }: PageProps) => (
  <div
    className={cn(
      "flex grow flex-col gap-5 overflow-hidden p-5",
      nav !== undefined && "pl-26",
      className,
    )}
  >
    {nav !== undefined && <FloatingNav>{nav}</FloatingNav>}
    {children}
  </div>
);

/** A page that scrolls as a whole, with its sections in a centered column. */
export const ScrollPage = ({ nav, className, children }: PageProps) => (
  <div className="flex grow flex-col overflow-hidden">
    {nav !== undefined && <FloatingNav>{nav}</FloatingNav>}
    <ScrollArea className="flex-1 [&>[data-radix-scroll-area-viewport]>div]:block!">
      <div className={cn("p-5", nav !== undefined && "pl-26")}>
        <div
          className={cn(
            "@container mx-auto flex max-w-3xl flex-col gap-8",
            className,
          )}
        >
          {children}
        </div>
      </div>
    </ScrollArea>
  </div>
);
