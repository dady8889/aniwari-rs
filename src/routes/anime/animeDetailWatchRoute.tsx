import { createRoute } from "@tanstack/react-router";
import AnimeWatchDetailPage from "@/pages/anime/animeWatchDetailPage";
import { animeRoute } from "./root";

export const animeDetailWatchRoute = createRoute({
  getParentRoute: () => animeRoute,
  path: "watch",
  component: AnimeWatchDetailPage,
});
