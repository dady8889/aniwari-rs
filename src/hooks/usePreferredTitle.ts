import { getTitle } from "@/lib/utils";
import { TOKENS } from "@/services/tokens";
import { useUserStore } from "@/hooks/useUserStore";
import { Anime } from "@tutkli/jikan-ts";
import { useInjection } from "brandi-react";
import { useEffect, useState } from "react";

export const usePreferredTitle = (anime: Anime | undefined) => {
  const storeService = useInjection(TOKENS.storeService);
  const { userStore } = useUserStore();
  const [preferredTitle, setPreferredTitle] = useState<string | undefined>(
    undefined,
  );

  useEffect(() => {
    if (!anime) {
      setPreferredTitle(undefined);
      return;
    }

    void (async () => {
      const animeSetting = await storeService.getAnimeSetting(anime.mal_id);
      const type =
        animeSetting?.preferredTitleType ?? userStore?.preferredTitleType;
      const customTitle = animeSetting?.customTitle;
      setPreferredTitle(getTitle(anime, { type, customTitle }));
    })();
  }, [anime, storeService, userStore]);

  return { preferredTitle };
};
