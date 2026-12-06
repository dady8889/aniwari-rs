import type { JSX } from "react";
export const FloatingNavButton = ({
  children,
  onClick,
}: {
  children: JSX.Element;
  onClick?: () => void;
}): JSX.Element => {
  return (
    <button
      className="cursor-pointer p-5 text-primary-foreground bg-accent-foreground rounded-e-full"
      onClick={onClick}
    >
      {children}
    </button>
  );
};
