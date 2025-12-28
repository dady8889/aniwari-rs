import { useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useCallback } from "react";

export const ReturnArrow = (): JSX.Element => {
  const router = useRouter();
  const goBack = useCallback(() => {
    router.history.back();
  }, [router]);

  return router.history.canGoBack() ? (
    <button
      className="cursor-pointer p-5 text-primary-foreground bg-accent-foreground rounded-e-full"
      onClick={goBack}
    >
      <ArrowLeft size={32} />
    </button>
  ) : (
    <></>
  );
};
