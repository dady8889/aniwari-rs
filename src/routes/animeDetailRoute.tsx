import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./rootRoute";
import AnimeDetailPage from "@/pages/animeDetailPage";

export const animeDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/anime/$id",
  component: AnimeDetailPage,
});
