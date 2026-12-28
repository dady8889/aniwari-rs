import { createRoute } from "@tanstack/react-router";
import WatchlistPage from "@/pages/nav/watchlistPage";
import { navRoute } from "./root";
import { watchlistSearchParser } from "@/routes/schema";

export const watchlistRoute = createRoute({
  getParentRoute: () => navRoute,
  path: "/watchlist",
  component: WatchlistPage,
  validateSearch: watchlistSearchParser,
});
