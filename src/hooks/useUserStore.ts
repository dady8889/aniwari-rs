import { TOKENS } from "@/services/tokens";
import { UserStore } from "@/services/storeService";
import { useInjection } from "brandi-react";
import { useEffect, useState } from "react";

export const useUserStore = () => {
  const storeService = useInjection(TOKENS.storeService);
  const [userStore, setUserStore] = useState<UserStore | undefined>();

  useEffect(() => {
    void storeService.getUserStore().then(setUserStore);
  }, [storeService]);

  return {
    userStore,
  };
};
