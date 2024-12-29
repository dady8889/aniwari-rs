import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./rootRoute";
import BrowsePage from "@/pages/browsePage";

export const browseRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/browse",
  component: BrowsePage,
});
