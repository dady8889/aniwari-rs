import { Link } from "@tanstack/react-router";
import { Button } from "./ui/button";
import { CalendarDays, CloudDownload, ListCheck, Search, Settings } from "lucide-react";
import { ReactNode } from "react";

const NavbarButton = ({
  href,
  title,
  icon,
}: {
  href: string;
  title: string;
  icon?: ReactNode;
}) => (
  <Button size={"nav"} variant={"nav"} asChild>
    <Link className="flex flex-col" to={href}>
      {icon}
      <p>{title}</p>
    </Link>
  </Button>
);

const Navbar = ({ className }: { className: string }) => {
  return (
    <nav className={`${className} flex flex-col justify-center h-full gap-5`}>
      <NavbarButton
        href="/watchlist"
        title="Watchlist"
        icon={<ListCheck className="ml-2 min-h-[48px] min-w-[48px]" />}
      />
      <NavbarButton
        href="/schedule"
        title="Schedule"
        icon={<CalendarDays className="min-h-[48px] min-w-[48px]" />}
      />
      <NavbarButton
        href="/browse"
        title="Browse"
        icon={<Search className="min-h-[48px] min-w-[48px]" />}
      />
      <NavbarButton
        href="/downloads"
        title="Downloads"
        icon={<CloudDownload className="min-h-[48px] min-w-[48px]" />}
      />
      <NavbarButton
        href="/settings"
        title="Settings"
        icon={<Settings className="min-h-[48px] min-w-[48px]" />}
      />
    </nav>
  );
};

export default Navbar;
