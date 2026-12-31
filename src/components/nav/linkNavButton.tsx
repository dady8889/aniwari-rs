import type { JSX } from "react";
import { Link } from "lucide-react";
import { FloatingNavButton } from "./floatingNavButton";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useCallback } from "react";

export const LinkNavButton = ({ link }: { link: string }): JSX.Element => {
  const handleOpenLink = useCallback(async () => {
    await openUrl(link);
  }, [link]);
  return (
    <FloatingNavButton onClick={handleOpenLink} title="Open website">
      <Link className="size-8" />
    </FloatingNavButton>
  );
};
