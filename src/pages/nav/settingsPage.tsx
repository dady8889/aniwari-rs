import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import { Switch } from "@/components/ui/switch";
import { DEFAULT_TV_MODE_FONT_SIZE, useTvMode } from "@/contexts/tvModeContext";
import {
  cancelDownload,
  getVideoFolder,
  initSession,
  removeTorrentData,
  setSessionPaused,
} from "@/lib/tauri";
import { DEFAULT_OFFLINE_EPISODE_COUNT } from "@/lib/offline";
import {
  DEFAULT_MAX_CONCURRENT_DOWNLOADS,
  UserStore,
} from "@/services/storeService";
import type { AnimeApiProvider } from "@/services/anime/types";
import { TOKENS } from "@/services/tokens";
import { useQueryClient } from "@tanstack/react-query";
import { useInjection } from "brandi-react";
import { USER_STORE_QUERY_KEY } from "@/hooks/useUserStore";
import { useToast } from "@/hooks/useToast";
import { LogIn, LogOut, RotateCcw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useDebouncedCallback } from "use-debounce";

const SettingsPage = () => {
  const storeService = useInjection(TOKENS.storeService);
  const cacheService = useInjection(TOKENS.cacheService);
  const malService = useInjection(TOKENS.malService);
  const queryClient = useQueryClient();
  const { setTvFontSize } = useTvMode();
  const { toast } = useToast();
  const [userStore, setUserStore] = useState<UserStore | undefined>();
  const [malBusy, setMalBusy] = useState(false);
  const [isCleaning, setIsCleaning] = useState(false);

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
      userStore.maxDownloadSpeed !== currentUserStore?.maxDownloadSpeed ||
      userStore.maxConcurrentDownloads !==
        currentUserStore?.maxConcurrentDownloads
    ) {
      await initSession(
        userStore.vaultPath,
        userStore.maxUploadSpeed ?? 0,
        userStore.maxDownloadSpeed ?? 0,
        userStore.maxConcurrentDownloads ?? DEFAULT_MAX_CONCURRENT_DOWNLOADS,
      );

      // a fresh session starts running, offline mode has to stop it again
      if (userStore.offlineMode) {
        await setSessionPaused(true);
      }
    }

    // leaving offline mode has to refetch everything that was served from
    // the cache, entering it has to drop half-loaded queries; torrenting is
    // pointless without internet, so the session follows the setting
    if (userStore.offlineMode !== currentUserStore?.offlineMode) {
      await setSessionPaused(userStore.offlineMode ?? false);
      await queryClient.invalidateQueries();
    }

    // drop cached metadata when the provider or its own URL changes
    const activeProvider = userStore.apiProvider ?? "jikan";
    if (
      userStore.apiProvider !== currentUserStore?.apiProvider ||
      userStore.apiCustomUrls?.[activeProvider] !==
        currentUserStore?.apiCustomUrls?.[activeProvider]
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

  const apiProvider = userStore?.apiProvider ?? "jikan";

  const setCustomApiUrl = useCallback(
    (url?: string) =>
      setSetting((u) => {
        const provider = u.apiProvider ?? "jikan";
        const urls: Partial<Record<AnimeApiProvider, string>> =
          Object.fromEntries(
            Object.entries(u.apiCustomUrls ?? {}).filter(
              ([key]) => key !== provider,
            ),
          );
        if (url) {
          urls[provider] = url;
        }
        u.apiCustomUrls = Object.keys(urls).length > 0 ? urls : undefined;
      }),
    [setSetting],
  );

  const handleCleanupWatched = useCallback(async () => {
    setIsCleaning(true);
    try {
      const vaultPath = (await storeService.getUserStore())?.vaultPath;
      if (!vaultPath) {
        return;
      }

      const episodes = await storeService.getEpisodeList();
      const watched = episodes.filter(
        (ep) => ep.state === "watched" && (ep.targetFile || ep.torrentInfo),
      );

      const removedTorrents = new Set<string>();
      let cleanedCount = 0;
      let skippedCount = 0;

      for (const episode of watched) {
        const anime = await storeService.getAnime(episode.malId);
        if (!anime) {
          continue;
        }

        const infoHash = episode.torrentInfo?.infoHash;

        if (infoHash && !removedTorrents.has(infoHash)) {
          // a batch torrent may only go away once every episode it contains is
          // watched, because the whole torrent is dropped from the session
          const sharedEpisodes = episodes.filter(
            (ep) => ep.torrentInfo?.infoHash === infoHash,
          );
          if (!sharedEpisodes.every((ep) => ep.state === "watched")) {
            skippedCount++;
            continue;
          }

          // every file of the torrent is deleted by its own path; the first
          // call also drops the torrent from the session so libtorrent stops
          // holding the files, the rest only delete
          let torrentRemoved = false;
          for (const shared of sharedEpisodes) {
            if (!shared.targetFile) {
              continue;
            }
            const sharedAnime =
              shared.malId === episode.malId
                ? anime
                : await storeService.getAnime(shared.malId);
            if (!sharedAnime) {
              continue;
            }
            await removeTorrentData(
              torrentRemoved ? "" : infoHash,
              vaultPath,
              shared.malId,
              sharedAnime.title,
              shared.targetFile,
            );
            torrentRemoved = true;
          }

          // nothing was mapped to a file, the torrent still has to stop
          if (!torrentRemoved) {
            await cancelDownload(infoHash, false);
          }

          removedTorrents.add(infoHash);
        } else if (!infoHash && episode.targetFile) {
          await removeTorrentData(
            "",
            vaultPath,
            episode.malId,
            anime.title,
            episode.targetFile,
          );
        }

        await storeService.setEpisode({
          ...episode,
          targetFile: undefined,
          torrentInfo: undefined,
        });
        cleanedCount++;
      }

      toast({
        title: `Removed the files of ${cleanedCount} watched episode(s).`,
        description:
          skippedCount > 0
            ? `${skippedCount} episode(s) were kept because their batch torrent still contains unwatched episodes.`
            : undefined,
      });
    } catch (e) {
      console.error(e);
      toast({
        title: "Could not clean up watched episodes.",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setIsCleaning(false);
    }
  }, [storeService, toast]);

  const handleMalLogin = useCallback(async () => {
    setMalBusy(true);
    try {
      const username = await malService.login();
      setUserStore(await storeService.getUserStore());
      void queryClient.invalidateQueries({ queryKey: USER_STORE_QUERY_KEY });
      toast({ title: `Connected to MyAnimeList as ${username}.` });
    } catch (e) {
      console.error(e);
      toast({
        title: "Could not connect to MyAnimeList.",
        variant: "destructive",
      });
    } finally {
      setMalBusy(false);
    }
  }, [malService, storeService, queryClient, toast]);

  const handleMalLogout = useCallback(async () => {
    setMalBusy(true);
    try {
      await malService.logout();
      setUserStore(await storeService.getUserStore());
      void queryClient.invalidateQueries({ queryKey: USER_STORE_QUERY_KEY });
      toast({ title: "You were logged out from MyAnimeList." });
    } catch (e) {
      console.error(e);
      toast({
        title: "Could not logout from MyAnimeList.",
        variant: "destructive",
      });
    } finally {
      setMalBusy(false);
    }
  }, [malService, storeService, queryClient, toast]);

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      <ScrollArea className="flex-1 [&>[data-radix-scroll-area-viewport]>div]:block!">
        <div className="grid grid-cols-2 justify-self-center items-center p-5 max-w-3xl gap-5 border-b">
          <div>
            <Label variant="settingHeader">Vault path</Label>
            <p className="text-sm">
              Path to the directory where torrents are downloaded and played
              from.
            </p>
          </div>
          <div className="flex gap-1">
            <Input
              type="text"
              value={userStore?.vaultPath ?? ""}
              onChange={(e) =>
                setSetting((u) => (u.vaultPath = e.target.value))
              }
            />
            <Button
              className="cursor-pointer"
              variant="outline"
              onClick={() =>
                setSetting(
                  async (u) =>
                    (u.vaultPath =
                      await getVideoFolder("Aniwari").getOrThrow()),
                )
              }
            >
              <RotateCcw />
            </Button>
          </div>
          <div>
            <Label variant="settingHeader">Seed auto-stop</Label>
            <p className="text-sm">
              Automatically pause torrents from seeding upon reaching at least
              the target ratio.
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
            <Label variant="settingHeader">Cleanup watched episodes</Label>
            <p className="text-sm">
              Deletes the downloaded files and stops seeding torrents of all
              episodes you have already watched. Batch torrents are kept until
              every episode they contain is watched.
            </p>
          </div>
          <div>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  className="cursor-pointer"
                  variant="destructive"
                  disabled={isCleaning}
                >
                  <Trash2 />
                  Cleanup
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete the downloaded files and
                    torrents of all watched episodes. This action cannot be
                    undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleCleanupWatched}>
                    Continue
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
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
              onClick={() =>
                setSetting((u) => (u.maxDownloadSpeed = undefined))
              }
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
                setSetting(
                  (u) => (u.maxUploadSpeed = parseFloat(e.target.value)),
                )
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
            <Label variant="settingHeader">Max. concurrent downloads</Label>
            <p className="text-sm">
              How many torrents may download at the same time. The rest wait in
              a queue until a slot frees up. Set to 0 to download everything at
              once.
            </p>
          </div>
          <div className="flex gap-1">
            <Input
              type="number"
              placeholder={`${DEFAULT_MAX_CONCURRENT_DOWNLOADS}`}
              value={userStore?.maxConcurrentDownloads ?? ""}
              step={1}
              min={0}
              onChange={(e) =>
                setSetting((u) => {
                  const value = parseInt(e.target.value, 10);
                  u.maxConcurrentDownloads = isNaN(value)
                    ? undefined
                    : Math.max(0, value);
                })
              }
            />
            <Button
              className="cursor-pointer"
              variant="outline"
              onClick={() =>
                setSetting((u) => (u.maxConcurrentDownloads = undefined))
              }
            >
              <RotateCcw />
            </Button>
          </div>
          <div>
            <Label variant="settingHeader">Offline mode</Label>
            <p className="text-sm">
              Stops all API requests to the metadata provider, Nyaa and
              MyAnimeList, and pauses torrent downloading and seeding. Only
              cached information and thumbnails are shown; anime without a
              known episode count fall back to the episode count override, or{" "}
              {DEFAULT_OFFLINE_EPISODE_COUNT} episodes.
            </p>
          </div>
          <Switch
            checked={userStore?.offlineMode ?? false}
            onCheckedChange={(checked) =>
              setSetting((u) => (u.offlineMode = checked))
            }
          />
          <div>
            <Label variant="settingHeader">Metadata provider</Label>
            <p className="text-sm">
              API used to fetch anime information. Jikan (MyAnimeList) offers
              the richest episode data; AniList uses Kitsu as a fallback for
              episode titles.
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
                apiProvider === "anilist"
                  ? "https://graphql.anilist.co"
                  : "https://api.jikan.moe/v4"
              }
              value={userStore?.apiCustomUrls?.[apiProvider] ?? ""}
              onChange={(e) => setCustomApiUrl(e.target.value.trim())}
            />
            <Button
              className="cursor-pointer"
              variant="outline"
              onClick={() => setCustomApiUrl(undefined)}
            >
              <RotateCcw />
            </Button>
          </div>
          <div>
            <Label variant="settingHeader">MyAnimeList integration</Label>
            <p className="text-sm">
              Connect your MyAnimeList account to automatically update your
              anime list as you watch episodes.
            </p>
          </div>
          <div className="flex gap-2 items-center">
            {userStore?.malUsername ? (
              <>
                <p className="text-sm grow">
                  Connected as{" "}
                  <span className="font-medium">{userStore.malUsername}</span>
                </p>
                <Button
                  className="cursor-pointer"
                  variant="outline"
                  disabled={malBusy}
                  onClick={handleMalLogout}
                >
                  <LogOut />
                  Logout
                </Button>
              </>
            ) : userStore?.offlineMode ? (
              <p className="text-sm text-muted-foreground">
                Unavailable in offline mode.
              </p>
            ) : (
              <Button
                className="cursor-pointer"
                disabled={malBusy}
                onClick={handleMalLogin}
              >
                <LogIn />
                Login
              </Button>
            )}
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
      </ScrollArea>
    </div>
  );
};

export default SettingsPage;
