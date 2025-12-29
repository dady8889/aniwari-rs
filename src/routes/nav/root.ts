import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "@/routes/rootRoute";

export const navRoute = createRoute({
  id: "nav",
  getParentRoute: () => rootRoute,
});
