import { createRouter } from "@tanstack/react-router";
import indexRoute from "./pages";
import downloadsRoute from "./pages/downloads";
import rootRoute from "./pages/root";
import scheduleRoute from "./pages/schedule";
import settingsRoute from "./pages/settings";
import watchlistRoute from "./pages/watchlist";
import browseRoute from "./pages/browse";

const routeTree = rootRoute.addChildren([
  indexRoute,
  downloadsRoute,
  scheduleRoute,
  settingsRoute,
  watchlistRoute,
  browseRoute
]);

const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export default router;
