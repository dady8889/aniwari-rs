import { createRoute } from "@tanstack/react-router";
import rootRoute from "./root";

const scheduleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/schedule",
  component: () => {
    return <></>;
  },
});

export default scheduleRoute;
