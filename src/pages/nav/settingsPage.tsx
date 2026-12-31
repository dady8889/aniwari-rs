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
import { AppUpdateRow } from "@/components/appUpdateRow";
import {
  ResetSettingButton,
  SettingsRow,
  SettingsSection,
} from "@/components/settingsLayout";
import {
  ExportWatchlistButton,
  ImportWatchlistButton,
} from "@/components/watchlistTransfer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  openLogFolder,
  removeTorrentData,
  setSessionPaused,
} from "@/lib/tauri";
import { DEFAULT_SCHEDULE_TIME_ZONE } from "@/lib/broadcast";
import { DEFAULT_OFFLINE_EPISODE_COUNT } from "@/lib/offline";
import {
  DEFAULT_MAX_CONCURRENT_DOWNLOADS,
  isWatchedEpisode,
  UserStore,
} from "@/services/storeService";
import { DEFAULT_JIKAN_URL } from "@/services/anime/jikanProvider";
import type { AnimeApiProvider } from "@/services/anime/types";
import { TOKENS } from "@/services/tokens";
import { getVersion } from "@tauri-apps/api/app";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useInjection } from "brandi-react";
import { USER_STORE_QUERY_KEY } from "@/hooks/useUserStore";
import { useToast } from "@/hooks/useToast";
import { Download, ExternalLink, FolderOpen, LogIn, LogOut, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useDebouncedCallback } from "use-debounce";

/** Has to be allowed in the capabilities of the app as well. */
const REPOSITORY_URL = "https://github.com/dady8889/aniwari-rs";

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
  const { data: version } = useQuery({
    queryKey: ["version"],
    queryFn: getVersion,
    staleTime: Infinity,
  });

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

  const handleResetVaultPath = useCallback(async () => {
    try {
      // setSetting applies its change synchronously, so the default path has to
      // be known beforehand
      const defaultPath = await getVideoFolder("Aniwari").getOrThrow();
      await setSetting((u) => (u.vaultPath = defaultPath));
    } catch (e) {
      console.error(e);
      toast({
        title: "Could not reset the vault path.",
        variant: "destructive",
      });
    }
  }, [setSetting, toast]);

  const handleCleanupWatched = useCallback(async () => {
    setIsCleaning(true);
    try {
      const vaultPath = (await storeService.getUserStore())?.vaultPath;
      if (!vaultPath) {
        return;
      }

      const episodes = await storeService.getEpisodeList();
      const watched = episodes.filter(
        (ep) => isWatchedEpisode(ep) && (ep.targetFile || ep.torrentInfo),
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
          if (!sharedEpisodes.every(isWatchedEpisode)) {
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
          state: "watched",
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

  const handleOpenLogs = useCallback(async () => {
    const result = await openLogFolder();
    if (!result.ok) {
      toast({
        title: "Could not open the log folder.",
        description: result.error.message,
        variant: "destructive",
      });
    }
  }, [toast]);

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

  const handleMalImport = useCallback(async () => {
    setMalBusy(true);
    try {
      const { matched, changed } = await malService.importWatchedCounts();
      void queryClient.invalidateQueries({ queryKey: ["watchedCount"] });
      toast({
        title: `Imported the progress of ${changed} anime from MyAnimeList.`,
        description: `${matched} anime in your watchlist were found on MyAnimeList, ${matched - changed} already matched.`,
      });
    } catch (e) {
      console.error(e);
      toast({
        title: "Could not import the progress from MyAnimeList.",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      // the import may have refreshed the stored session
      setUserStore(await storeService.getUserStore());
      setMalBusy(false);
    }
  }, [malService, storeService, queryClient, toast]);

  // Otherwise the controls would show the defaults first
  if (!userStore) {
    return null;
  }

  return (
    <div className="animate-appear flex flex-col flex-1 overflow-hidden">
      <ScrollArea className="flex-1 [&>[data-radix-scroll-area-viewport]>div]:block!">
        <div className="@container mx-auto flex max-w-3xl flex-col gap-8 p-5">
          <SettingsSection title="Storage">
            <SettingsRow
              title="Vault path"
              htmlFor="vault-path"
              description="Path to the directory where torrents are downloaded and played from."
            >
              <Input
                id="vault-path"
                type="text"
                value={userStore?.vaultPath ?? ""}
                onChange={(e) =>
                  setSetting((u) => (u.vaultPath = e.target.value))
                }
              />
              <ResetSettingButton
                setting="vault path"
                onClick={handleResetVaultPath}
              />
            </SettingsRow>
            <SettingsRow
              title="Cleanup watched episodes"
              description="Deletes the downloaded files and stops seeding torrents of all episodes you have already watched. Batch torrents are kept until every episode they contain is watched."
            >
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
            </SettingsRow>
          </SettingsSection>

          <SettingsSection title="Watchlist">
            <SettingsRow
              title="Export watchlist"
              description="Copies your anime, their settings and your watched episodes as one short code. Downloads and accounts are not included."
            >
              <ExportWatchlistButton />
            </SettingsRow>
            <SettingsRow
              title="Import watchlist"
              description="Adds the anime and watched episodes from a code to your watchlist."
            >
              <ImportWatchlistButton />
            </SettingsRow>
          </SettingsSection>

          <SettingsSection title="Downloads and seeding">
            <SettingsRow
              title="Max. download speed"
              htmlFor="max-download-speed"
              description="Sets the maximum download speed per whole session in kBps."
            >
              <Input
                id="max-download-speed"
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
              <ResetSettingButton
                setting="max. download speed"
                onClick={() =>
                  setSetting((u) => (u.maxDownloadSpeed = undefined))
                }
              />
            </SettingsRow>
            <SettingsRow
              title="Max. upload speed"
              htmlFor="max-upload-speed"
              description="Sets the maximum upload speed per whole session in kBps."
            >
              <Input
                id="max-upload-speed"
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
              <ResetSettingButton
                setting="max. upload speed"
                onClick={() =>
                  setSetting((u) => (u.maxUploadSpeed = undefined))
                }
              />
            </SettingsRow>
            <SettingsRow
              title="Max. concurrent downloads"
              htmlFor="max-concurrent-downloads"
              description="How many torrents may download at the same time. The rest wait in a queue until a slot frees up. Set to 0 to download everything at once."
            >
              <Input
                id="max-concurrent-downloads"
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
              <ResetSettingButton
                setting="max. concurrent downloads"
                onClick={() =>
                  setSetting((u) => (u.maxConcurrentDownloads = undefined))
                }
              />
            </SettingsRow>
            <SettingsRow
              title="Seed auto-stop"
              htmlFor="seed-auto-stop"
              description="Automatically pause torrents from seeding upon reaching at least the target ratio."
            >
              <Input
                id="seed-auto-stop"
                type="number"
                placeholder="Never"
                value={userStore?.maxSeedRatio ?? ""}
                step={0.1}
                min={0}
                onChange={(e) =>
                  setSetting(
                    (u) => (u.maxSeedRatio = parseFloat(e.target.value)),
                  )
                }
              />
              <ResetSettingButton
                setting="seed auto-stop"
                onClick={() => setSetting((u) => (u.maxSeedRatio = undefined))}
              />
            </SettingsRow>
          </SettingsSection>

          <SettingsSection title="Online services">
            <SettingsRow
              title="Offline mode"
              htmlFor="offline-mode"
              compact
              description={
                <>
                  Stops all API requests to the metadata provider, Nyaa and
                  MyAnimeList, and pauses torrent downloading and seeding. Only
                  cached information and thumbnails are shown; anime without a
                  known episode count fall back to the episode count override,
                  or {DEFAULT_OFFLINE_EPISODE_COUNT} episodes.
                </>
              }
            >
              <Switch
                id="offline-mode"
                checked={userStore?.offlineMode ?? false}
                onCheckedChange={(checked) =>
                  setSetting((u) => (u.offlineMode = checked))
                }
              />
            </SettingsRow>
            <SettingsRow
              title="Metadata provider"
              htmlFor="metadata-provider"
              description="API used to fetch anime information. Jikan (MyAnimeList) offers the richest episode data; AniList uses Kitsu as a fallback for episode titles."
            >
              <Select
                value={userStore?.apiProvider ?? "jikan"}
                onValueChange={(x) =>
                  setSetting(
                    (u) =>
                      (u.apiProvider = x === "anilist" ? "anilist" : undefined),
                  )
                }
              >
                <SelectTrigger id="metadata-provider">
                  <SelectValue placeholder="Jikan (MyAnimeList)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="jikan">Jikan (MyAnimeList)</SelectItem>
                  <SelectItem value="anilist">AniList (+ Kitsu)</SelectItem>
                </SelectContent>
              </Select>
            </SettingsRow>
            <SettingsRow
              title="Custom API URL"
              htmlFor="custom-api-url"
              description="Overrides the base URL of the selected metadata provider, e.g. a self-hosted Jikan instance. Leave empty to use the default API."
            >
              <Input
                id="custom-api-url"
                type="text"
                placeholder={
                  apiProvider === "anilist"
                    ? "https://graphql.anilist.co"
                    : DEFAULT_JIKAN_URL
                }
                value={userStore?.apiCustomUrls?.[apiProvider] ?? ""}
                onChange={(e) => setCustomApiUrl(e.target.value.trim())}
              />
              <ResetSettingButton
                setting="custom API URL"
                onClick={() => setCustomApiUrl(undefined)}
              />
            </SettingsRow>
            <SettingsRow
              title="MyAnimeList integration"
              description="Connect your MyAnimeList account to automatically update your anime list as you watch episodes."
            >
              {userStore?.malUsername ? (
                <>
                  <p className="min-w-0 grow text-sm wrap-break-word">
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
            </SettingsRow>
            {userStore?.malUsername && (
              <SettingsRow
                title="Import watched episodes"
                description="Loads the watched episode counts from MyAnimeList for the anime in your watchlist, replacing the progress stored in Aniwari."
              >
                {userStore.offlineMode ? (
                  <p className="text-sm text-muted-foreground">
                    Unavailable in offline mode.
                  </p>
                ) : (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        className="cursor-pointer"
                        variant="outline"
                        disabled={malBusy}
                      >
                        <Download />
                        Import
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>
                          Replace your local progress?
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                          The watched episodes of every anime that is also on
                          your MyAnimeList will be overwritten, even if you have
                          watched more episodes in Aniwari. Downloaded files are
                          kept. This action cannot be undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleMalImport}>
                          Import
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </SettingsRow>
            )}
          </SettingsSection>

          <SettingsSection title="Display">
            <SettingsRow
              title="Preferred title type"
              htmlFor="preferred-title-type"
              description="Default title language used when displaying anime titles."
            >
              <Select
                value={userStore?.preferredTitleType ?? "default"}
                onValueChange={(x) =>
                  setSetting(
                    (u) =>
                      (u.preferredTitleType = x === "default" ? undefined : x),
                  )
                }
              >
                <SelectTrigger id="preferred-title-type">
                  <SelectValue placeholder="Default" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">Default</SelectItem>
                  <SelectItem value="English">English</SelectItem>
                  <SelectItem value="Japanese">Japanese</SelectItem>
                  <SelectItem value="Synonym">Synonym</SelectItem>
                </SelectContent>
              </Select>
            </SettingsRow>
            <SettingsRow
              title="Schedule time zone"
              htmlFor="schedule-time-zone"
              description="Anime are listed under the day they air on in this time zone. A late night in Japan is often still the day before elsewhere."
            >
              <Select
                value={userStore?.scheduleTimeZone ?? DEFAULT_SCHEDULE_TIME_ZONE}
                onValueChange={(x) =>
                  setSetting(
                    (u) =>
                      (u.scheduleTimeZone = x === "jst" ? "jst" : undefined),
                  )
                }
              >
                <SelectTrigger id="schedule-time-zone">
                  <SelectValue placeholder="Local time" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="local">Local time</SelectItem>
                  <SelectItem value="jst">Japan (JST)</SelectItem>
                </SelectContent>
              </Select>
            </SettingsRow>
            <SettingsRow
              title="Reduce animations"
              htmlFor="reduce-animations"
              compact
              description="Turns off the animations in the app, so everything appears and changes instantly."
            >
              <Switch
                id="reduce-animations"
                checked={userStore?.reduceAnimations ?? false}
                onCheckedChange={(checked) =>
                  setSetting((u) => (u.reduceAnimations = checked))
                }
              />
            </SettingsRow>
            <SettingsRow
              title="TV Mode scale"
              htmlFor="tv-mode-scale"
              description="Layout will scale according to the value in this field. The number represents the default font size in pixels."
            >
              <Input
                id="tv-mode-scale"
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
              <ResetSettingButton
                setting="TV Mode scale"
                onClick={async () => {
                  setTvFontSize(undefined);
                  await setSetting((u) => (u.tvModeScale = undefined));
                }}
              />
            </SettingsRow>
            <SettingsRow
              title="Fullscreen on TV Mode"
              htmlFor="fullscreen-on-tv-mode"
              compact
              description="Automatically enter or exit fullscreen when toggling TV Mode. Use F11 to toggle fullscreen at any time."
            >
              <Switch
                id="fullscreen-on-tv-mode"
                checked={userStore?.fullscreenOnTvMode ?? false}
                onCheckedChange={(checked) =>
                  setSetting((u) => (u.fullscreenOnTvMode = checked))
                }
              />
            </SettingsRow>
          </SettingsSection>

          <SettingsSection title="Application">
            <AppUpdateRow />
            <SettingsRow
              title="Log files"
              description="Record what the app does, to help find the cause of a problem. They contain the names of torrents and folders, so look through them before sharing."
            >
              <Button
                className="cursor-pointer"
                variant="outline"
                onClick={handleOpenLogs}
              >
                <FolderOpen />
                Open folder
              </Button>
            </SettingsRow>
          </SettingsSection>

          <p className="flex justify-center gap-2 text-sm text-muted-foreground">
            {version && (
              <>
                <span>aniwari-rs v{version}</span>
                <span aria-hidden>·</span>
              </>
            )}
            <button
              className="flex cursor-pointer items-center gap-1 underline-offset-4 hover:text-foreground hover:underline"
              onClick={() => openUrl(REPOSITORY_URL)}
            >
              GitHub
              <ExternalLink className="size-3.5" />
            </button>
          </p>
        </div>
      </ScrollArea>
    </div>
  );
};

export default SettingsPage;
