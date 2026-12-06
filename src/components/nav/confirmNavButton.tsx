import type { JSX } from "react";
import { Check } from "lucide-react";
import { FloatingNavButton } from "./floatingNavButton";

export const ConfirmNavButton = ({
  onClick,
}: {
  onClick?: () => void;
}): JSX.Element => {
  return (
    <FloatingNavButton onClick={onClick}>
      <Check size={32} />
    </FloatingNavButton>
  );
};
