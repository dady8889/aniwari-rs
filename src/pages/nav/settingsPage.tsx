import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { DEFAULT_TV_MODE_FONT_SIZE, useTvMode } from "@/contexts/tvModeContext";
import { getVideoFolder, initSession } from "@/lib/tauri";
import { UserStore } from "@/services/storeService";
import { TOKENS } from "@/services/tokens";
import { useQueryClient } from "@tanstack/react-query";
import { useInjection } from "brandi-react";
import { USER_STORE_QUERY_KEY } from "@/hooks/useUserStore";
import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useDebouncedCallback } from "use-debounce";

const SettingsPage = () => {
  const storeService = useInjection(TOKENS.storeService);
  const cacheService = useInjection(TOKENS.cacheService);
  const queryClient = useQueryClient();
  const { setTvFontSize } = useTvMode();
  const [userStore, setUserStore] = useState<UserStore | undefined>();

  useEffect(() => {
    void storeService.getUserStore().then(setUserStore);
  }, [storeService]);

  const saveSettings = useCallback(async () => {
    const currentUserStore = await storeService.getUserStore();
    if (!userStore) {
      return;
    }

    await storeService.setUserStore(userStore);
    void queryClient.invalidateQueries({ queryKey: USER_STORE_QUERY_KEY });

    // reinitialize session with new session parameters
    if (
      userStore.vaultPath !== currentUserStore?.vaultPath ||
      userStore.maxUploadSpeed !== currentUserStore?.maxUploadSpeed ||
      userStore.maxDownloadSpeed !== currentUserStore?.maxDownloadSpeed
    ) {
      await initSession(
        userStore.vaultPath,
        userStore.maxUploadSpeed ?? 0,
        userStore.maxDownloadSpeed ?? 0,
      );
    }

    // drop cached metadata when the provider or its URL changes
    if (
      userStore.apiProvider !== currentUserStore?.apiProvider ||
      userStore.apiCustomUrl !== currentUserStore?.apiCustomUrl
    ) {
      await cacheService.clear();
      await queryClient.invalidateQueries();
    }
  }, [userStore, storeService, cacheService, queryClient]);

  // flushOnExit persists a pending save when the page unmounts or the app is
  // hidden; without it the trailing call is silently dropped
  const saveSettingsDebounced = useDebouncedCallback(saveSettings, 500, {
    flushOnExit: true,
  });

  const setSetting = useCallback(
    async (onSet: (userStore: UserStore) => void) => {
      if (!userStore) {
        return;
      }
      onSet(userStore);
      setUserStore({ ...userStore });
      await saveSettingsDebounced();
    },
    [userStore, setUserStore, saveSettingsDebounced],
  );

  return (
    <div>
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
            onChange={(e) => setSetting((u) => (u.vaultPath = e.target.value))}
          />
          <Button
            className="cursor-pointer"
            variant="outline"
            onClick={() =>
              setSetting(
                async (u) =>
                  (u.vaultPath = await getVideoFolder("Aniwari").getOrThrow()),
              )
            }
          >
            <RotateCcw />
          </Button>
        </div>
        <div>
          <Label variant="settingHeader">Seed auto-stop</Label>
          <p className="text-sm">
            Automatically pause torrents from seeding upon reaching at least the
            target ratio.
          </p>
        </div>
        <div className="flex gap-1">
          <Input
            type="number"
            placeholder="Never"
            value={userStore?.maxSeedRatio ?? ""}
            step={0.1}
            min={0}
            onChange={(e) =>
              setSetting((u) => (u.maxSeedRatio = parseFloat(e.target.value)))
            }
          />
          <Button
            className="cursor-pointer"
            variant="outline"
            onClick={() => setSetting((u) => (u.maxSeedRatio = undefined))}
          >
            <RotateCcw />
          </Button>
        </div>
        <div>
          <Label variant="settingHeader">Max. download speed</Label>
          <p className="text-sm">
            Sets the maximum download speed per whole session in kBps.
          </p>
        </div>
        <div className="flex gap-1">
          <Input
            type="number"
            placeholder="Unlimited"
            value={userStore?.maxDownloadSpeed ?? ""}
            step={1000}
            min={0}
            onChange={(e) =>
              setSetting(
                (u) => (u.maxDownloadSpeed = parseFloat(e.target.value)),
              )
            }
          />
          <Button
            className="cursor-pointer"
            variant="outline"
            onClick={() => setSetting((u) => (u.maxDownloadSpeed = undefined))}
          >
            <RotateCcw />
          </Button>
        </div>
        <div>
          <Label variant="settingHeader">Max. upload speed</Label>
          <p className="text-sm">
            Sets the maximum upload speed per whole session in kBps.
          </p>
        </div>
        <div className="flex gap-1">
          <Input
            type="number"
            placeholder="Unlimited"
            value={userStore?.maxUploadSpeed ?? ""}
            step={1000}
            min={0}
            onChange={(e) =>
              setSetting((u) => (u.maxUploadSpeed = parseFloat(e.target.value)))
            }
          />
          <Button
            className="cursor-pointer"
            variant="outline"
            onClick={() => setSetting((u) => (u.maxUploadSpeed = undefined))}
          >
            <RotateCcw />
          </Button>
        </div>
        <div>
          <Label variant="settingHeader">Metadata provider</Label>
          <p className="text-sm">
            API used to fetch anime information. Jikan (MyAnimeList) offers the
            richest episode data; AniList uses Kitsu as a fallback for episode
            titles.
          </p>
        </div>
        <Select
          value={userStore?.apiProvider ?? "jikan"}
          onValueChange={(x) =>
            setSetting(
              (u) =>
                (u.apiProvider = x === "anilist" ? "anilist" : undefined),
            )
          }
        >
          <SelectTrigger>
            <SelectValue placeholder="Jikan (MyAnimeList)" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="jikan">Jikan (MyAnimeList)</SelectItem>
            <SelectItem value="anilist">AniList (+ Kitsu)</SelectItem>
          </SelectContent>
        </Select>
        <div>
          <Label variant="settingHeader">Custom API URL</Label>
          <p className="text-sm">
            Overrides the base URL of the selected metadata provider, e.g. a
            self-hosted Jikan instance. Leave empty to use the official API.
          </p>
        </div>
        <div className="flex gap-1">
          <Input
            type="text"
            placeholder={
              (userStore?.apiProvider ?? "jikan") === "anilist"
                ? "https://graphql.anilist.co"
                : "https://api.jikan.moe/v4"
            }
            value={userStore?.apiCustomUrl ?? ""}
            onChange={(e) =>
              setSetting(
                (u) => (u.apiCustomUrl = e.target.value.trim() || undefined),
              )
            }
          />
          <Button
            className="cursor-pointer"
            variant="outline"
            onClick={() => setSetting((u) => (u.apiCustomUrl = undefined))}
          >
            <RotateCcw />
          </Button>
        </div>
        <div>
          <Label variant="settingHeader">Preferred title type</Label>
          <p className="text-sm">
            Default title language used when displaying anime titles.
          </p>
        </div>
        <Select
          value={userStore?.preferredTitleType ?? "default"}
          onValueChange={(x) =>
            setSetting(
              (u) => (u.preferredTitleType = x === "default" ? undefined : x),
            )
          }
        >
          <SelectTrigger>
            <SelectValue placeholder="Default" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="default">Default</SelectItem>
            <SelectItem value="English">English</SelectItem>
            <SelectItem value="Japanese">Japanese</SelectItem>
            <SelectItem value="Synonym">Synonym</SelectItem>
          </SelectContent>
        </Select>
        <div>
          <Label variant="settingHeader">Fullscreen on TV Mode</Label>
          <p className="text-sm">
            Automatically enter or exit fullscreen when toggling TV Mode. Use
            F11 to toggle fullscreen at any time.
          </p>
        </div>
        <Switch
          checked={userStore?.fullscreenOnTvMode ?? false}
          onCheckedChange={(checked) =>
            setSetting((u) => (u.fullscreenOnTvMode = checked))
          }
        />
        <div>
          <Label variant="settingHeader">TV Mode scale</Label>
          <p className="text-sm">
            Layout will scale according to the value in this field. The number
            represents the default font size in pixels.
          </p>
        </div>
        <div className="flex gap-1">
          <Input
            type="number"
            placeholder={`${DEFAULT_TV_MODE_FONT_SIZE}`}
            value={userStore?.tvModeScale ?? ""}
            step={1}
            min={8}
            max={70}
            onChange={async (e) => {
              const value = parseInt(e.target.value);
              setUserStore((prev) => {
                return { ...prev, tvModeScale: value } as UserStore;
              });
              if (
                value >= parseInt(e.target.min) &&
                value <= parseInt(e.target.max)
              ) {
                await setSetting((u) => (u.tvModeScale = value));
              }
            }}
            onBlur={async (e) => {
              if (
                userStore?.tvModeScale &&
                userStore?.tvModeScale >= parseInt(e.target.min) &&
                userStore?.tvModeScale &&
                userStore?.tvModeScale <= parseInt(e.target.max)
              ) {
                setTvFontSize(userStore?.tvModeScale);
              } else {
                setTvFontSize(undefined);
                await setSetting((u) => (u.tvModeScale = undefined));
              }
            }}
          />
          <Button
            className="cursor-pointer"
            variant="outline"
            onClick={async () => {
              setTvFontSize(undefined);
              await setSetting((u) => (u.tvModeScale = undefined));
            }}
          >
            <RotateCcw />
          </Button>
        </div>
      </div>
    </div>
  );
};

export default SettingsPage;
