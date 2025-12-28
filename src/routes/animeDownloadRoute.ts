import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./rootRoute";
import AnimeDownloadPage from "@/pages/animeDownloadPage";

export const animeDownloadRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/anime/$id/download/$episode",
  component: AnimeDownloadPage,
});
