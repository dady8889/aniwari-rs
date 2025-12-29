import { createRoute } from "@tanstack/react-router";
import AnimeSettingsPage from "@/pages/anime/animeSettingsPage";
import { animeRoute } from "./root";

export const animeSettingsRoute = createRoute({
  getParentRoute: () => animeRoute,
  path: "settings",
  component: AnimeSettingsPage,
});
