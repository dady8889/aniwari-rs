import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { useFetchPaginated } from "./useFetchPaginated";
import { Anime, JikanResponse } from "@tutkli/jikan-ts";
import { ApiError } from "@/services/jikanService";

export const useSearchAnime = () => {
  const jikanService = useInjection(TOKENS.jikanService);
  return useFetchPaginated<
    Anime,
    JikanResponse<Anime[]>,
    [animeName: string],
    ApiError
  >(jikanService.searchAnime.bind(jikanService));
};
