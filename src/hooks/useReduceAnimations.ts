import { useUserStore } from "@/hooks/useUserStore";
import { useLayoutEffect } from "react";

/** Turns off the animations of the app, if the user wants so. See `main.css`. */
export const useReduceAnimations = () => {
  const { userStore, isLoaded } = useUserStore();
  // Nothing moves until the setting is read, so it applies from the first frame
  const isReduced = !isLoaded || (userStore?.reduceAnimations ?? false);

  useLayoutEffect(() => {
    document.documentElement.classList.toggle("reduce-animations", isReduced);
  }, [isReduced]);
};
