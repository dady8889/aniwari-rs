import React from "react";
import ReactDOM from "react-dom/client";
import rootRoute from "./pages/root";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import "./main.css";
import indexRoute from "./pages";

const routeTree = rootRoute.addChildren([indexRoute]);
const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>
);
