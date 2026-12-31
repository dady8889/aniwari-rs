import type { JSX } from "react";
import { Pause, Play } from "lucide-react";
import { FloatingNavButton } from "./floatingNavButton";

export const PauseNavButton = ({
  paused,
  onClick,
  title,
}: {
  /** Whether the button resumes instead of pausing. */
  paused: boolean;
  onClick?: () => void;
  title?: string;
}): JSX.Element => {
  return (
    <FloatingNavButton onClick={onClick} title={title}>
      {paused ? <Play className="size-8" /> : <Pause className="size-8" />}
    </FloatingNavButton>
  );
};
