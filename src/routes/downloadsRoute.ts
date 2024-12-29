import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./rootRoute";
import DownloadsPage from "@/pages/downloadsPage";

export const downloadsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/downloads",
  component: DownloadsPage,
});

