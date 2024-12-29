import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import "./App.css";
import { Input } from "./components/ui/input";
import { Button } from "./components/ui/button";

function App() {
  const [greetMsg, setGreetMsg] = useState("");
  const [name, setName] = useState("");

  async function greet() {
    // Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
    setGreetMsg(await invoke("greet", { name }));
  }

  return (
    <div className="grid grid-cols-[1fr_10rem] h-full">
      <main className="">
        <h1>Welcome to Tauri + React</h1>
        <p>Click on the Tauri, Vite, and React logos to learn more.</p>
        <Input
          onChange={(e) => setName(e.currentTarget.value)}
          placeholder="Enter a name..."
        />
        <Button
          onClick={greet}
        >
          Greet
        </Button>
        <p>{greetMsg}</p>
      </main>
      <nav className="bg-black"></nav>
    </div>
  );
}

export default App;
