import { ReturnNavButton } from "@/components/nav/returnNavButton";
import { ScrollPage } from "@/components/page";
import { Section } from "@/components/section";
import { ResetSettingButton, SettingsRow } from "@/components/settingsLayout";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { animeSettingsRoute } from "@/routes/anime";
import { TOKENS } from "@/services/tokens";
import { AnimeSettingStore } from "@/services/storeService";
import { removeTorrentData } from "@/lib/tauri";
import { Link } from "@tanstack/react-router";
import { useInjection } from "brandi-react";
import { Download, FolderSearch, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useDebouncedCallback } from "use-debounce";
import { useAnimeStore } from "@/hooks/useAnimeStore";
import { useGetAnime } from "@/hooks/useGetAnime";
import { parseBatchSearchString } from "@/lib/searchString";

const AnimeSettingsPage = () => {
  const storeService = useInjection(TOKENS.storeService);
  const { animeId } = animeSettingsRoute.useParams();
  const { animeStore } = useAnimeStore(animeId);
  const { anime } = useGetAnime(animeId);
  const [animeSetting, setAnimeSetting] = useState<AnimeSettingStore>({
    malId: animeId,
    mappingType: "single",
  });
  const [isLoaded, setIsLoaded] = useState(false);
  const [isCleaning, setIsCleaning] = useState(false);

  const handleCleanupFiles = useCallback(async () => {
    setIsCleaning(true);
    try {
      const vaultPath = (await storeService.getUserStore())?.vaultPath;
      const anime = await storeService.getAnime(animeId);
      if (!vaultPath || !anime) return;

      const episodes = await storeService.getAnimeEpisodes(animeId);
      for (const episode of episodes) {
        if (episode.torrentInfo?.infoHash && episode.targetFile) {
          await removeTorrentData(
            episode.torrentInfo.infoHash,
            vaultPath,
            animeId,
            anime.title,
            episode.targetFile,
          );
        }

        await storeService.setEpisode({
          ...episode,
          state: "prepared",
        });
      }
    } finally {
      setIsCleaning(false);
    }
  }, [animeId, storeService]);

  const saveSettings = useCallback(async () => {
    await storeService.setAnimeSetting(animeSetting);
  }, [animeSetting, storeService]);

  // flushOnExit persists a pending save when the page unmounts or the app is
  // hidden; without it the trailing call is silently dropped
  const saveSettingsDebounced = useDebouncedCallback(saveSettings, 500, {
    flushOnExit: true,
  });

  const resetSearchString = useCallback(async () => {
    const animeListStore = await storeService.getAnime(animeId);
    if (!animeListStore) {
      return;
    }

    setAnimeSetting((current) => ({
      ...current,
      searchString: `${animeListStore.title} @ep`,
    }));

    await saveSettingsDebounced();
  }, [storeService, animeId, saveSettingsDebounced]);

  useEffect(() => {
    void storeService.getAnimeSetting(animeId).then((x) => {
      if (x) {
        setAnimeSetting(x);
      }
      setIsLoaded(true);
    });
  }, [storeService]);

  // Otherwise the controls would show the defaults first
  if (!isLoaded) {
    return null;
  }

  return (
    <ScrollPage className="animate-appear" nav={<ReturnNavButton />}>
      <Section title="Torrents">
        <SettingsRow
          title="Mapping type"
          htmlFor="mapping-type"
          description="Specify whether to search torrent per episode (single mode). In case of batch mode, a mapping of files and episodes must be setup by the user."
        >
          <Select
            value={animeSetting.mappingType}
            onValueChange={async (x) => {
              setAnimeSetting({
                ...animeSetting,
                mappingType: x === "batch" ? "batch" : "single",
              });
              await saveSettingsDebounced();
            }}
          >
            <SelectTrigger id="mapping-type">
              <SelectValue placeholder="Choose mapping" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="single">Single</SelectItem>
              <SelectItem value="batch">Batch</SelectItem>
            </SelectContent>
          </Select>
        </SettingsRow>
        {animeSetting.mappingType === "batch" && (
          <SettingsRow
            title="Batch magnet URI"
            htmlFor="batch-torrent"
            description="Select a torrent containing all episodes to download at once, setup episode mapping afterwards."
          >
            <Input
              id="batch-torrent"
              type="text"
              value={
                animeSetting.batchTorrentInfo?.title ?? "Choose torrent..."
              }
              readOnly
            />
            <Button
              className="shrink-0"
              variant="outline"
              size="icon"
              title="Choose torrent"
              aria-label="Choose torrent"
              asChild
            >
              <Link
                to="/anime/$animeId/search/{-$episodeId}"
                params={{ animeId }}
                search={{
                  searchText: animeSetting.searchString
                    ? parseBatchSearchString(animeSetting.searchString)
                    : `${animeStore?.title}`,
                  isBatch: true,
                }}
              >
                <FolderSearch />
              </Link>
            </Button>
            {animeSetting.batchTorrentInfo && (
              <Button
                className="shrink-0"
                variant="outline"
                size="icon"
                title="Map files to episodes"
                aria-label="Map files to episodes"
                asChild
              >
                <Link
                  to="/anime/$animeId/download/{-$episodeId}"
                  params={{ animeId }}
                  search={{ isBatch: true }}
                >
                  <Download />
                </Link>
              </Button>
            )}
          </SettingsRow>
        )}
        <SettingsRow
          title="Search title template"
          htmlFor="search-template"
          description="Default anime title used for searching episodes on Nyaa. Use specific syntax to alter episode count formatting."
        >
          <Input
            id="search-template"
            type="text"
            value={animeSetting.searchString ?? ""}
            onChange={async (x) => {
              setAnimeSetting({
                ...animeSetting,
                searchString: x.target.value,
              });
              await saveSettingsDebounced();
            }}
          />
          <ResetSettingButton
            setting="search title template"
            onClick={resetSearchString}
          />
        </SettingsRow>
      </Section>

      <Section title="Metadata">
        <SettingsRow
          title="Episode count override"
          htmlFor="episode-count"
          description="Override the episode count fetched from the API. Leave empty to use the fetched count."
        >
          <Input
            id="episode-count"
            type="number"
            min={1}
            placeholder={anime?.episodes?.toString() ?? "Unknown"}
            value={animeSetting.episodeCountOverride?.toString() ?? ""}
            onChange={async (x) => {
              const val = x.target.value;
              setAnimeSetting({
                ...animeSetting,
                episodeCountOverride:
                  val === "" ? undefined : parseInt(val, 10),
              });
              await saveSettingsDebounced();
            }}
          />
        </SettingsRow>
        <SettingsRow
          title="Preferred title"
          htmlFor="preferred-title"
          description="Set preferred title for this anime. Pick from MAL titles or use Custom to write your own."
        >
          <div className="flex w-full min-w-0 flex-col gap-2">
            <Select
              value={animeSetting.preferredTitleType ?? "inherit"}
              onValueChange={async (x) => {
                setAnimeSetting({
                  ...animeSetting,
                  preferredTitleType: x === "inherit" ? undefined : x,
                  customTitle:
                    x !== "Custom" ? undefined : animeSetting.customTitle,
                });
                await saveSettingsDebounced();
              }}
            >
              <SelectTrigger id="preferred-title">
                <SelectValue placeholder="Use global default" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="inherit">Use global default</SelectItem>
                {[
                  ...new Map(anime?.titles.map((t) => [t.type, t])).values(),
                ].map((t) => (
                  <SelectItem key={t.type} value={t.type}>
                    {t.title}
                  </SelectItem>
                ))}
                <SelectItem value="Custom">Custom</SelectItem>
              </SelectContent>
            </Select>
            {animeSetting.preferredTitleType === "Custom" && (
              <Input
                type="text"
                placeholder="Enter custom title..."
                aria-label="Custom title"
                value={animeSetting.customTitle ?? ""}
                onChange={async (x) => {
                  setAnimeSetting({
                    ...animeSetting,
                    customTitle: x.target.value,
                  });
                  await saveSettingsDebounced();
                }}
              />
            )}
          </div>
        </SettingsRow>
      </Section>

      <Section title="Storage">
        <SettingsRow
          title="Clean up files"
          description="Delete all related torrents and downloaded files for this anime."
        >
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" disabled={isCleaning}>
                <Trash2 />
                Cleanup
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will permanently delete all downloaded files and torrents
                  for this anime. This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleCleanupFiles}>
                  Continue
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </SettingsRow>
      </Section>
    </ScrollPage>
  );
};

export default AnimeSettingsPage;
