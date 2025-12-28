import { useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useCallback } from "react";
import { FloatingNavButton } from "./floatingNavButton";

export const ReturnNavButton = (): JSX.Element => {
  const router = useRouter();
  const goBack = useCallback(() => {
    router.history.back();
  }, [router]);

  return router.history.canGoBack() ? (
    <FloatingNavButton onClick={goBack}>
      <ArrowLeft size={32} />
    </FloatingNavButton>
  ) : (
    <></>
  );
};
