import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "@/routes/rootRoute";
import { animeIdParser } from "./schema";

export const animeRoute = createRoute({
  path: "/anime/$animeId",
  getParentRoute: () => rootRoute,
  params: {
    parse: animeIdParser,
  },
});
