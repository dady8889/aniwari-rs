import { Link } from "@tanstack/react-router";
import { Button } from "./ui/button";
import {
  CalendarDays,
  CloudDownload,
  ListCheck,
  Search,
  Settings,
  Tv2,
} from "lucide-react";
import { useTvMode } from "@/contexts/tvModeContext";
import { ReactNode } from "react";
import { Toggle } from "./ui/toggle";

const NavbarButton = ({
  href,
  title,
  icon,
}: {
  href: string;
  title: string;
  icon?: ReactNode;
}) => (
  <Button className="py-2" size={"nav"} variant={"nav"} asChild>
    <Link className="flex flex-col" to={href}>
      {icon}
      <p>{title}</p>
    </Link>
  </Button>
);

const Navbar = ({ className }: { className: string }) => {
  const { tvMode, toggle } = useTvMode();

  return (
    <nav className={`${className} flex flex-col justify-center h-full gap-5`}>
      <div id="nav__top-block" className="flex grow relative">
      </div>
      <NavbarButton
        href="/watchlist"
        title="Watchlist"
        icon={<ListCheck className="ml-2 min-h-12 min-w-12" />}
      />
      <NavbarButton
        href="/schedule"
        title="Schedule"
        icon={<CalendarDays className="min-h-12 min-w-12" />}
      />
      <NavbarButton
        href="/browse"
        title="Browse"
        icon={<Search className="min-h-12 min-w-12" />}
      />
      <NavbarButton
        href="/downloads"
        title="Downloads"
        icon={<CloudDownload className="min-h-12 min-w-12" />}
      />
      <NavbarButton
        href="/settings"
        title="Settings"
        icon={<Settings className="min-h-12 min-w-12" />}
      />
      <div id="nav__bottom-block" className="flex grow relative min-h-10">
        <Toggle variant={"outline"} pressed={tvMode} onPressedChange={toggle} className="group cursor-pointer absolute bottom-0 w-full">
          <Tv2 className="group-data-[state=on]:fill-foreground" />
          TV Mode
        </Toggle>
      </div>
    </nav>
  );
};

export default Navbar;
