import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { useQuery } from "@tanstack/react-query";

export const USER_STORE_QUERY_KEY = ["userStore"] as const;

export const useUserStore = () => {
  const storeService = useInjection(TOKENS.storeService);

  const { data: userStore } = useQuery({
    queryKey: USER_STORE_QUERY_KEY,
    queryFn: () => storeService.getUserStore(),
  });

  return { userStore };
};
