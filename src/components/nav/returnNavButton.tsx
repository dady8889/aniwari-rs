import type { JSX } from "react";
import { useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useCallback } from "react";
import { FloatingNavButton } from "./floatingNavButton";

export const ReturnNavButton = ({
  onClick,
}: {
  onClick?: () => void;
}): JSX.Element => {
  const router = useRouter();
  const goBack = useCallback(() => {
    router.history.back();
  }, [router]);

  return router.history.canGoBack() ? (
    <FloatingNavButton onClick={onClick ?? goBack} title="Back">
      <ArrowLeft className="size-8" />
    </FloatingNavButton>
  ) : (
    <></>
  );
};
