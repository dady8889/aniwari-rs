import Navbar from "@/components/navbar";
import { Outlet } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/router-devtools";

const RootPage = () => {
  return (
    <>
      <main id="main" className="flex flex-col flex-grow bg-primary/5 p-5">
        <Outlet />
      </main>
      <Navbar className="mx-5 py-5" />
      <TanStackRouterDevtools />
    </>
  );
};

export default RootPage;
