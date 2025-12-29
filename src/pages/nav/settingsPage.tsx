import { FloatingNav } from "@/components/nav/floatingNav";
import { ReturnNavButton } from "@/components/nav/returnNavButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getVideoFolder } from "@/lib/tauri";
import { TOKENS } from "@/services/ioc";
import { UserStore } from "@/services/storeService";
import { useInjection } from "brandi-react";
import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useDebouncedCallback } from "use-debounce";

const SettingsPage = () => {
  const storeService = useInjection(TOKENS.storeService);
  const [userStore, setUserStore] = useState<UserStore | undefined>();

  useEffect(() => {
    void storeService.getUserStore().then(setUserStore);
  }, [storeService]);

  const saveSettings = useCallback(async () => {
    await storeService.setUserStore(
      userStore ?? {
        vaultPath: "",
      },
    );
  }, [userStore, storeService]);

  const saveSettingsDebounced = useDebouncedCallback(saveSettings, 500);

  const resetVaultPath = useCallback(async () => {
    setUserStore({
      ...userStore,
      vaultPath: await getVideoFolder("Aniwari").getOrThrow(),
    });
    await saveSettingsDebounced();
  }, []);

  return (
    <div>
      <FloatingNav>
        <ReturnNavButton />
      </FloatingNav>
      <div className="grid grid-cols-2 justify-self-center items-center p-5 max-w-3xl gap-5 border-b">
        <div>
          <Label variant="settingHeader">Vault path</Label>
          <p className="text-sm">
            Path to the directory where torrents are downloaded and played from.
          </p>
        </div>
        <div className="flex gap-1">
          <Input
            type="text"
            value={userStore?.vaultPath ?? ""}
            onChange={saveSettingsDebounced}
          />
          <Button
            className="cursor-pointer"
            variant="outline"
            onClick={resetVaultPath}
          >
            <RotateCcw />
          </Button>
        </div>
      </div>
    </div>
  );
};

export default SettingsPage;
