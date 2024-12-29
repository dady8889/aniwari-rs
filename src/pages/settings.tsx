import { createRoute } from "@tanstack/react-router";
import rootRoute from "./root";

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/settings",
  component: () => {
    return <></>;
  },
});

export default settingsRoute;
