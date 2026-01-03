import { createRoute } from "@tanstack/react-router";
import { episodeIdParser, searchTextParser } from "@/routes/schema";
import { animeRoute } from "./root";
import AnimeWatchEpisodePage from "@/pages/anime/animeWatchEpisodePage";

export const animeWatchEpisodeRoute = createRoute({
  getParentRoute: () => animeRoute,
  path: "watch/$episodeId",
  component: AnimeWatchEpisodePage,
  params: {
    parse: episodeIdParser,
  },
  validateSearch: searchTextParser,
});
