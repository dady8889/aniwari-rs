import { createRouter } from "@tanstack/react-router";
import {
  animeDetailRoute,
  browseRoute,
  downloadsRoute,
  indexRoute,
  rootRoute,
  scheduleRoute,
  settingsRoute,
  watchDetailRoute,
  watchlistRoute,
  animeSettingsRoute,
  animeMagnetSearchRoute,
  animeDownloadRoute,
} from "./routes";

const routeTree = rootRoute.addChildren([
  indexRoute,
  downloadsRoute,
  scheduleRoute,
  settingsRoute,
  watchlistRoute,
  browseRoute,
  animeDetailRoute,
  watchDetailRoute,
  animeSettingsRoute,
  animeMagnetSearchRoute,
  animeDownloadRoute
]);

const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export default router;
