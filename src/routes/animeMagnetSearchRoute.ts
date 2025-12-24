import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./rootRoute";
import MagnetSearchPage from "@/pages/magnetSearchPage";

export const animeMagnetSearchRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/anime/$id/search/$episode",
  component: MagnetSearchPage,
});
