import { createRouter } from "@tanstack/react-router";
import {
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
]);

const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export default router;
