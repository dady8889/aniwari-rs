import { createRouter } from "@tanstack/react-router";
import {
  animeDetailRoute,
  browseRoute,
  downloadsRoute,
  indexRoute,
  rootRoute,
  scheduleRoute,
  settingsRoute,
  watchlistRoute,
} from "./routes";

const routeTree = rootRoute.addChildren([
  indexRoute,
  downloadsRoute,
  scheduleRoute,
  settingsRoute,
  watchlistRoute,
  browseRoute,
  animeDetailRoute,
]);

const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export default router;
