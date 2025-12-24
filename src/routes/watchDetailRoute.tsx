import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./rootRoute";
import WatchDetailPage from "@/pages/watchDetailPage";

export const watchDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/anime/$id/watch",
  component: WatchDetailPage,
});
