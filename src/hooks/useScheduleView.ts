import { USER_STORE_QUERY_KEY, useUserStore } from "@/hooks/useUserStore";
import type { ScheduleView, UserStore } from "@/services/storeService";
import { TOKENS } from "@/services/tokens";
import { useQueryClient } from "@tanstack/react-query";
import { useInjection } from "brandi-react";
import { useCallback } from "react";

/** The view of the Schedule page, which is remembered between launches. */
export const useScheduleView = () => {
  const storeService = useInjection(TOKENS.storeService);
  const queryClient = useQueryClient();
  const { userStore } = useUserStore();

  const setView = useCallback(
    async (scheduleView: ScheduleView) => {
      const current = await storeService.getUserStore();
      if (!current) return;

      const next: UserStore = { ...current, scheduleView };
      queryClient.setQueryData(USER_STORE_QUERY_KEY, next);
      await storeService.setUserStore(next);
    },
    [storeService, queryClient],
  );

  return { view: userStore?.scheduleView ?? "grid", setView };
};
