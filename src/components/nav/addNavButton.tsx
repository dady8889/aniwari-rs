import type { JSX } from "react";
import { Plus } from "lucide-react";
import { FloatingNavButton } from "./floatingNavButton";

export const AddNavButton = ({
  onClick,
}: {
  onClick?: () => void;
}): JSX.Element => {
  return (
    <FloatingNavButton onClick={onClick} title="Add to watchlist">
      <Plus className="size-8" />
    </FloatingNavButton>
  );
};
