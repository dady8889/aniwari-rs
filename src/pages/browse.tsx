import { createRoute } from "@tanstack/react-router";
import rootRoute from "./root";

const browseRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/browse",
  component: () => {
    return <></>;
  },
});

export default browseRoute;
