import React from "react";
import ReactDOM from "react-dom/client";
import "./main.css";
import { RouterProvider } from "@tanstack/react-router";
import router from "./router";
import { ContainerProvider } from "brandi-react";
import { container } from "./services/ioc";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ContainerProvider container={container}>
      <RouterProvider router={router} />
    </ContainerProvider>
  </React.StrictMode>
);
