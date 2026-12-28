import type { JSX } from "react";
export const FloatingNavButton = ({
  children,
  onClick,
  title,
  disabled,
}: {
  children: JSX.Element;
  onClick?: () => void;
  title?: string;
  disabled?: boolean;
}): JSX.Element => {
  return (
    <button
      className="cursor-pointer p-5 text-primary-foreground bg-accent-foreground rounded-e-full disabled:cursor-default disabled:opacity-50"
      onClick={onClick}
      title={title}
      aria-label={title}
      disabled={disabled}
    >
      {children}
    </button>
  );
};
