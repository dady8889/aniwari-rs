import { createRoute } from "@tanstack/react-router";
import AnimeDownloadPage from "@/pages/anime/animeDownloadPage";
import { episodeIdOptionalParser, magnetUriParser } from "@/routes/schema";
import { animeRoute } from "./root";

export const animeDownloadRoute = createRoute({
  getParentRoute: () => animeRoute,
  path: "download/{-$episodeId}",
  component: AnimeDownloadPage,
  params: {
    parse: episodeIdOptionalParser,
  },
  validateSearch: magnetUriParser,
});
