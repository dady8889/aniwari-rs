import { createRoute } from "@tanstack/react-router";
import DownloadsPage from "@/pages/nav/downloadsPage";
import { navRoute } from "./root";

export const downloadsRoute = createRoute({
  getParentRoute: () => navRoute,
  path: "/downloads",
  component: DownloadsPage,
});
