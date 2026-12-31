import type { JSX } from "react";
import { Trash2 } from "lucide-react";
import { FloatingNavButton } from "./floatingNavButton";

export const RemoveNavButton = ({
  onClick,
}: {
  onClick?: () => void;
}): JSX.Element => {
  return (
    <FloatingNavButton onClick={onClick} title="Remove from watchlist">
      <Trash2 className="size-8" />
    </FloatingNavButton>
  );
};
