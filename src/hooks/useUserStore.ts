import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { useQuery } from "@tanstack/react-query";

export const USER_STORE_QUERY_KEY = ["userStore"] as const;

export const useUserStore = () => {
  const storeService = useInjection(TOKENS.storeService);

  const { data: userStore, isPending } = useQuery({
    queryKey: USER_STORE_QUERY_KEY,
    queryFn: () => storeService.getUserStore(),
  });

  return {
    userStore,
    // queries depending on a setting must stay disabled until the store has
    // been read from disk, otherwise they run with the default value - e.g.
    // requesting data from the API while offline mode is enabled
    isLoaded: !isPending,
    offlineMode: userStore?.offlineMode ?? false,
  };
};
