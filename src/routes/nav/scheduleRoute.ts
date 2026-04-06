import { createRoute } from "@tanstack/react-router";
import SchedulePage from "@/pages/nav/schedulePage";
import { navRoute } from "./root";
import { scheduleSearchParser } from "@/routes/schema";

export const scheduleRoute = createRoute({
  getParentRoute: () => navRoute,
  path: "/schedule",
  component: SchedulePage,
  validateSearch: scheduleSearchParser,
});
