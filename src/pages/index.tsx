import { createRoute } from "@tanstack/react-router";
import rootRoute from "./root";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: () => {
    const [greetMsg, setGreetMsg] = useState("");
    const [name, setName] = useState("");

    async function greet() {
      // Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
      setGreetMsg(await invoke("greet", { name }));
    }

    return (
      <>
        <h1>Welcome to Tauri + React</h1>
        <p>Click on the Tauri, Vite, and React logos to learn more.</p>
        <Input
          onChange={(e) => setName(e.currentTarget.value)}
          placeholder="Enter a name..."
        />
        <Button onClick={greet}>Greet</Button>
        <p>{greetMsg}</p>
      </>
    );
  },
});

export default indexRoute;
