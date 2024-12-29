import { createRoute } from "@tanstack/react-router";
import rootRoute from "./root";

const watchlistRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/watchlist",
  component: () => {
    return <></>;
  },
});

export default watchlistRoute;
