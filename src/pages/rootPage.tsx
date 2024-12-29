import Navbar from "@/components/navbar";
import { Outlet } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/router-devtools";

const RootPage = () => {
  return (
    <>
      <main className="flex flex-col flex-grow overflow-y-scroll bg-primary/5 p-5">
        <Outlet />
      </main>
      <Navbar className="ml-5" />
      <TanStackRouterDevtools />
    </>
  );
};

export default RootPage;
