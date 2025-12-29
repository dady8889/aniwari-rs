import { createRoute } from "@tanstack/react-router";
import AnimeDownloadPage from "@/pages/anime/animeDownloadPage";
import { episodeIdParser, magnetUriParser } from "@/routes/schema";
import { animeRoute } from "./root";

export const animeDownloadRoute = createRoute({
  getParentRoute: () => animeRoute,
  path: "download/$episodeId",
  component: AnimeDownloadPage,
  params: {
    parse: episodeIdParser,
  },
  validateSearch: magnetUriParser,
});
