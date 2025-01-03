import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./rootRoute";
import { AnimeSettingsPage } from "@/pages/animeSettingsPage";

export const animeSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/anime/$id/settings",
  component: AnimeSettingsPage,
});
