import { SettingsRow } from "@/components/settingsLayout";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useAppUpdate } from "@/hooks/useAppUpdate";
import { useUserStore } from "@/hooks/useUserStore";
import { Download, RefreshCw } from "lucide-react";

/** The setting that looks for a new version of the app and installs it. */
export const AppUpdateRow = () => {
  const { offlineMode } = useUserStore();
  const { update, error, isChecking, check, state, install } = useAppUpdate();

  const getDescription = () => {
    if (state.status === "installing") {
      return "Closing the app to install the update.";
    }
    if (update) {
      return `Version ${update.version} is available. The app closes to install it and starts again on its own.`;
    }
    if (offlineMode || isChecking) {
      return "Looks for a new version of the app when it starts.";
    }
    return error
      ? "Could not look for a new version of the app."
      : "You have the latest version of the app.";
  };

  const getControl = () => {
    if (state.status !== "idle") {
      const percent =
        state.status === "downloading" && state.progress !== undefined
          ? Math.round(state.progress * 100)
          : undefined;
      return (
        <div className="flex w-full flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            {state.status === "installing"
              ? "Installing…"
              : `Downloading… ${percent === undefined ? "" : `${percent} %`}`}
          </p>
          <Progress
            aria-label="Progress of the update"
            value={state.status === "installing" ? 100 : (percent ?? 0)}
          />
        </div>
      );
    }
    if (offlineMode) {
      return (
        <p className="text-sm text-muted-foreground">
          Unavailable in offline mode.
        </p>
      );
    }
    return update ? (
      <Button className="cursor-pointer" onClick={install}>
        <Download />
        Update and restart
      </Button>
    ) : (
      <Button
        className="cursor-pointer"
        variant="outline"
        disabled={isChecking}
        onClick={() => check()}
      >
        <RefreshCw className={isChecking ? "animate-spin" : undefined} />
        Check for updates
      </Button>
    );
  };

  return (
    <SettingsRow title="App updates" description={getDescription()}>
      {getControl()}
    </SettingsRow>
  );
};
