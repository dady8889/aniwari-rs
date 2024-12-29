import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./rootRoute";
import SchedulePage from "@/pages/schedulePage";

export const scheduleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/schedule",
  component: SchedulePage,
});
