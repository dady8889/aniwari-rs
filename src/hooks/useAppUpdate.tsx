import { ToastAction } from "@/components/ui/toast";
import { toast } from "@/hooks/useToast";
import { useUserStore } from "@/hooks/useUserStore";
import { TOKENS } from "@/services/tokens";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useInjection } from "brandi-react";
import { useCallback, useEffect, useSyncExternalStore } from "react";

/** A window that stays open looks for an update again when it gets the focus. */
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

export const useAppUpdate = () => {
  const updateService = useInjection(TOKENS.updateService);
  const { isLoaded, offlineMode } = useUserStore();
  const state = useSyncExternalStore(
    updateService.subscribe,
    updateService.getState,
  );

  const {
    data: update,
    error,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["appUpdate"],
    queryFn: updateService.check,
    enabled: isLoaded && !offlineMode,
    staleTime: CHECK_INTERVAL_MS,
    retry: false,
  });

  const install = useCallback(async () => {
    if (!update) return;
    try {
      await updateService.install(update);
    } catch (e) {
      console.error(e);
      toast({
        title: "Could not download the update.",
        // the plugin rejects with plain strings
        description: e instanceof Error ? e.message : String(e),
        variant: "destructive",
      });
    }
  }, [updateService, update]);

  return { update, error, isChecking: isFetching, check: refetch, state, install };
};

/** Shows a message on any page of the app when there is a new version. */
export const useUpdateNotification = () => {
  const { update } = useAppUpdate();
  const navigate = useNavigate();
  const version = update?.version;

  useEffect(() => {
    if (!version) return;
    toast({
      title: `Version ${version} is available.`,
      description: "You can install it from the settings.",
      duration: Infinity,
      action: (
        <ToastAction
          className="cursor-pointer"
          altText="Open the settings"
          onClick={() => void navigate({ to: "/settings" })}
        >
          Settings
        </ToastAction>
      ),
    });
  }, [version, navigate]);
};
