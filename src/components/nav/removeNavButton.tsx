import type { JSX } from "react";
import { Trash2 } from "lucide-react";
import { FloatingNavButton } from "./floatingNavButton";

export const RemoveNavButton = ({
  onClick,
}: {
  onClick?: () => void;
}): JSX.Element => {
  return (
    <FloatingNavButton onClick={onClick}>
      <Trash2 size={32} />
    </FloatingNavButton>
  );
};
