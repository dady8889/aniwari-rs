import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { useQuery } from "@tanstack/react-query";

export const useGetAnime = (id: number) => {
  const jikanService = useInjection(TOKENS.jikanService);
  const cacheService = useInjection(TOKENS.cacheService);

  const { data, error, isFetching } = useQuery({
    queryKey: ["anime", id],
    queryFn: () =>
      cacheService.fetch(["anime", id], () => jikanService.getAnimeById(id)),
    enabled: id > 0,
  });

  return {
    isFetching,
    error: error ?? undefined,
    anime: data?.data,
  };
};
