import type { JSX } from "react";
import { ReactNode } from "react";

export const FloatingNav = ({
  children,
}: {
  children: ReactNode;
}): JSX.Element => (
  <div className="flex flex-col absolute z-1 bottom-1/2 translate-y-1/2 left-0 gap-3">{children}</div>
);
