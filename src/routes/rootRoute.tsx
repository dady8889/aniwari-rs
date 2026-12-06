import type { JSX } from "react";
import RootPage from "@/pages/rootPage";
import { ErrorEmpty } from "@/components/errorEmpty";
import { createRootRoute, ErrorComponentProps } from "@tanstack/react-router";
import Navbar from "@/components/navbar";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";

export const rootRoute = createRootRoute({
  component: RootPage,
  errorComponent: (props: ErrorComponentProps): JSX.Element => (
    <>
      <main id="main" className="flex flex-col grow bg-primary/5">
        <ErrorEmpty
          error={
            props.error instanceof Error
              ? props.error
              : new Error(String(props.error))
          }
        />
      </main>
      <Navbar className="mx-5 py-5" />
      <TanStackRouterDevtools />
    </>
  ),
});
