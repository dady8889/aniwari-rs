import { TOKENS } from "@/services/ioc";
import { AnimeEpisode, JikanResponse } from "@dady8889/jikan-ts";
import { useInjection } from "brandi-react";
import { useFetchPaginated } from "./useFetchPaginated";
import { ApiError } from "@/services/jikanService";

export const useGetEpisodes = () => {
  const jikanService = useInjection(TOKENS.jikanService);
  return useFetchPaginated<
    AnimeEpisode,
    JikanResponse<AnimeEpisode[]>,
    [id: number],
    ApiError
  >(jikanService.getEpisodes.bind(jikanService));
};
