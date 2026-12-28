import type { JSX } from "react";
import { Pause, Play } from "lucide-react";
import { FloatingNavButton } from "./floatingNavButton";

export const PauseNavButton = ({
  paused,
  onClick,
  title,
  disabled,
}: {
  /** Whether the button resumes instead of pausing. */
  paused: boolean;
  onClick?: () => void;
  title?: string;
  disabled?: boolean;
}): JSX.Element => {
  return (
    <FloatingNavButton onClick={onClick} title={title} disabled={disabled}>
      {paused ? <Play size={32} /> : <Pause size={32} />}
    </FloatingNavButton>
  );
};
