import { createRoute } from "@tanstack/react-router";
import SettingsPage from "@/pages/nav/settingsPage";
import { navRoute } from "./root";

export const settingsRoute = createRoute({
  getParentRoute: () => navRoute,
  path: "/settings",
  component: SettingsPage,
});
