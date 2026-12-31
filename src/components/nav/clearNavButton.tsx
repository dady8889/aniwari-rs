import type { JSX } from "react";
import { BrushCleaning } from "lucide-react";
import { FloatingNavButton } from "./floatingNavButton";

export const ClearNavButton = ({
  onClick,
  title,
  disabled,
}: {
  onClick?: () => void;
  title?: string;
  disabled?: boolean;
}): JSX.Element => {
  return (
    <FloatingNavButton onClick={onClick} title={title} disabled={disabled}>
      <BrushCleaning className="size-8" />
    </FloatingNavButton>
  );
};
