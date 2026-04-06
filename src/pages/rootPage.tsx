import Navbar from "@/components/navbar";
import { Outlet } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";

const RootPage = () => {
  return (
    <>
      <main id="main" className="flex flex-col grow min-w-0 bg-primary/5">
        <Outlet />
      </main>
      <Navbar className="mx-5 py-5" />
      <TanStackRouterDevtools />
    </>
  );
};

export default RootPage;
