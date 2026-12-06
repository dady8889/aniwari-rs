import type { JSX } from "react";
import { Plus } from "lucide-react";
import { FloatingNavButton } from "./floatingNavButton";

export const AddNavButton = ({
  onClick,
}: {
  onClick?: () => void;
}): JSX.Element => {
  return (
    <FloatingNavButton onClick={onClick}>
      <Plus size={32} />
    </FloatingNavButton>
  );
};
