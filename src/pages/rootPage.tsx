import Navbar from "@/components/navbar";
import { Toaster } from "@/components/ui/toaster";
import { TvModeProvider } from "@/contexts/tvModeContext";
import { useUpdateNotification } from "@/hooks/useAppUpdate";
import { useDownloadNotifications } from "@/hooks/useDownloadNotifications";
import { useEpisodeFileCheck } from "@/hooks/useEpisodeFileCheck";
import { useReduceAnimations } from "@/hooks/useReduceAnimations";
import { Outlet } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";

const RootPage = () => {
  useDownloadNotifications();
  useEpisodeFileCheck();
  useUpdateNotification();
  useReduceAnimations();

  return (
    <TvModeProvider>
      <main id="main" className="flex flex-col grow min-w-0 bg-primary/5">
        <Outlet />
      </main>
      <Navbar className="mx-5 py-5" />
      <Toaster />
      <TanStackRouterDevtools />
    </TvModeProvider>
  );
};

export default RootPage;
