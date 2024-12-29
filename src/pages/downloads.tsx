import { createRoute } from "@tanstack/react-router";
import rootRoute from "./root";

const downloadsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/downloads",
  component: () => {
    return <></>;
  },
});

export default downloadsRoute;
