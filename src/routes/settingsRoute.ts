import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./rootRoute";
import SettingsPage from "@/pages/settingsPage";

export const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/settings",
  component: SettingsPage,
});
