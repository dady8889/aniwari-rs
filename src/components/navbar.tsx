import { Link } from "@tanstack/react-router";
import { Button } from "./ui/button";

const Navbar = ({ className }: { className: string }) => {
  return (
    <nav
      className={`${className} flex flex-col justify-center w-[128px] h-full gap-5`}
    >
      <Button size={"nav"} variant={"nav"} asChild>
        <Link to="/">List</Link>
      </Button>
      <Button size={"nav"}>Schedule</Button>
      <Button size={"nav"}>Downloads</Button>
      <Button size={"nav"}>Settings</Button>
    </nav>
  );
};

export default Navbar;
