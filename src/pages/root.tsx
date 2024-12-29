import Navbar from "@/components/navbar";
import { Outlet, createRootRoute } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/router-devtools";

const rootRoute = createRootRoute({
  component: () => (
    <>
      <main className="flex flex-col flex-auto">
        <Outlet />
      </main>
      <Navbar className="ml-5" />
      <TanStackRouterDevtools />
    </>
  ),
});

export default rootRoute;
