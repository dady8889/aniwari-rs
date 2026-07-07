import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { useQuery } from "@tanstack/react-query";
import { useUserStore } from "@/hooks/useUserStore";

export const useGetAnime = (id: number) => {
  const animeService = useInjection(TOKENS.animeService);
  const cacheService = useInjection(TOKENS.cacheService);
  const { userStore } = useUserStore();
  const provider = userStore?.apiProvider ?? "jikan";

  const { data, error, isFetching } = useQuery({
    queryKey: ["anime", provider, id],
    queryFn: () =>
      cacheService.fetch(["anime", provider, id], () =>
        animeService.getAnimeById(id),
      ),
    enabled: id > 0,
  });

  return {
    isFetching,
    error: error ?? undefined,
    anime: data,
  };
};
