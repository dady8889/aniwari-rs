import { createRoute } from "@tanstack/react-router";

import BrowsePage from "@/pages/nav/browsePage";
import { navRoute } from "./root";

export const browseRoute = createRoute({
  getParentRoute: () => navRoute,
  path: "/browse",
  component: BrowsePage,
});
