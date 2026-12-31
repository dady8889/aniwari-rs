import type { JSX } from "react";
import { Check } from "lucide-react";
import { FloatingNavButton } from "./floatingNavButton";

export const ConfirmNavButton = ({
  onClick,
}: {
  onClick?: () => void;
}): JSX.Element => {
  return (
    <FloatingNavButton onClick={onClick} title="Start download">
      <Check className="size-8" />
    </FloatingNavButton>
  );
};
