import Navbar from "@/components/navbar";
import { Outlet } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/router-devtools";

const RootPage = () => {
  return (
    <>
      <main className="flex flex-col flex-auto">
        <Outlet />
      </main>
      <Navbar className="ml-5" />
      <TanStackRouterDevtools />
    </>
  );
};

export default RootPage;
