import { createRoute } from "@tanstack/react-router";
import AnimeMagnetSearchPage from "@/pages/anime/animeMagnetSearchPage";
import { episodeIdParser, searchTextParser } from "@/routes/schema";
import { animeRoute } from "./root";

export const animeMagnetSearchRoute = createRoute({
  getParentRoute: () => animeRoute,
  path: "search/$episodeId",
  component: AnimeMagnetSearchPage,
  params: {
    parse: episodeIdParser,
  },
  validateSearch: searchTextParser,
});
