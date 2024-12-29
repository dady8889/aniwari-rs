import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./rootRoute";
import WatchlistPage from "@/pages/watchlistPage";

export const watchlistRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/watchlist",
  component: WatchlistPage,
});
