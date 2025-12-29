import { createRoute } from "@tanstack/react-router";
import AnimeDetailPage from "@/pages/anime/animeDetailPage";
import { animeRoute } from "./root";

export const animeDetailRoute = createRoute({
  getParentRoute: () => animeRoute,
  path: "/",
  component: AnimeDetailPage,
});
