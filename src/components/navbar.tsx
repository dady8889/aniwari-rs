import { Link } from "@tanstack/react-router";
import { Button } from "./ui/button";

const Navbar = ({ className }: { className: string }) => {
  return (
    <nav
      className={`${className} flex flex-col justify-center w-[128px] h-full gap-5 py-5`}
    >
      <Button size={"nav"} variant={"nav"} asChild>
        <Link to="/watchlist">Watchlist</Link>
      </Button>
      <Button size={"nav"} variant={"nav"} asChild>
        <Link to="/schedule">Schedule</Link>
      </Button>
      <Button size={"nav"} variant={"nav"} asChild>
        <Link to="/browse">Browse</Link>
      </Button>
      <Button size={"nav"} variant={"nav"} asChild>
        <Link to="/downloads">Downloads</Link>
      </Button>
      <Button size={"nav"} variant={"nav"} asChild>
        <Link to="/settings">Settings</Link>
      </Button>
    </nav>
  );
};

export default Navbar;
