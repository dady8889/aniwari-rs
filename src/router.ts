import { createRouter } from "@tanstack/react-router";
import { indexRoute, rootRoute } from "./routes";
import {
  browseRoute,
  downloadsRoute,
  navRoute,
  scheduleRoute,
  settingsRoute,
  watchlistRoute,
} from "./routes/nav";
import {
  animeDetailRoute,
  animeDetailWatchRoute,
  animeDownloadRoute,
  animeMagnetSearchRoute,
  animeRoute,
  animeSettingsRoute,
  animeWatchEpisodeRoute,
} from "./routes/anime";

const navRouteTree = navRoute.addChildren([
  browseRoute,
  downloadsRoute,
  scheduleRoute,
  settingsRoute,
  watchlistRoute,
]);

const animeRouteTree = animeRoute.addChildren([
  animeDetailRoute,
  animeDetailWatchRoute,
  animeDownloadRoute,
  animeMagnetSearchRoute,
  animeSettingsRoute,
  animeWatchEpisodeRoute,
]);

const routeTree = rootRoute.addChildren([
  indexRoute,
  navRouteTree,
  animeRouteTree,
]);

const router = createRouter({ routeTree });
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export default router;
