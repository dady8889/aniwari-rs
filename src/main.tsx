// has to come first, to also log errors of the other modules
import "./lib/logForwarding";
import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/inter";
import "./main.css";
import { RouterProvider } from "@tanstack/react-router";
import router from "./router";
import { ContainerProvider } from "brandi-react";
import { container } from "./services/ioc";
import { shouldRetryQuery } from "./lib/retry";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: shouldRetryQuery,
      staleTime: 5 * 60 * 1000,
    },
  },
});

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ContainerProvider container={container}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ContainerProvider>
  </React.StrictMode>
);
