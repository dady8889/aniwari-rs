import { TOKENS } from "@/services/ioc";
import { useInjection } from "brandi-react";
import { useFetchPaginated } from "./useFetchPaginated";
import { Anime, JikanResponse } from "@dady8889/jikan-ts";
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
