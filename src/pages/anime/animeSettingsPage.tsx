import { FloatingNav } from "@/components/nav/floatingNav";
import { ReturnNavButton } from "@/components/nav/returnNavButton";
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
import { animeSettingsRoute } from "@/routes/anime";
import { TOKENS } from "@/services/tokens";
import { AnimeSettingStore } from "@/services/storeService";
import { removeTorrentData } from "@/lib/tauri";
import { Link } from "@tanstack/react-router";
import { useInjection } from "brandi-react";
import { Download, FolderSearch, RotateCcw, Trash2 } from "lucide-react";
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
    <div className="animate-appear">
      <FloatingNav>
        <ReturnNavButton />
      </FloatingNav>
      <div className="grid grid-cols-2 justify-self-center items-center p-5 max-w-3xl gap-5 border-b">
        <div>
          <Label variant="settingHeader">Mapping type</Label>
          <p className="text-sm">
            Specify whether to search torrent per episode {"("}single mode{")"}.
            In case of batch mode, a mapping of files and episodes must be setup
            by the user.
          </p>
        </div>
        <Select
          value={animeSetting?.mappingType ?? "single"}
          onValueChange={async (x) => {
            setAnimeSetting({
              ...animeSetting,
              mappingType:
                x === "single" ? "single" : x === "batch" ? "batch" : "single",
            });
            await saveSettingsDebounced();
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Choose mapping" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="single">Single</SelectItem>
            <SelectItem value="batch">Batch</SelectItem>
          </SelectContent>
        </Select>

        {animeSetting?.mappingType === "batch" && (
          <>
            <div>
              <Label variant="settingHeader">Batch magnet URI</Label>
              <p className="text-sm">
                Select a torrent containing all episodes to download at once,
                setup episode mapping afterwards.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="text"
                value={
                  animeSetting.batchTorrentInfo?.title ?? "Choose torrent..."
                }
                readOnly
              />
              <Link
                to="/anime/$animeId/search/{-$episodeId}"
                params={{ animeId }}
                search={{
                  searchText: animeSetting.searchString
                    ? parseBatchSearchString(
                        animeSetting.searchString,
                      )
                    : `${animeStore?.title}`,
                  isBatch: true,
                }}
              >
                <Button className="cursor-pointer" variant="outline">
                  <FolderSearch />
                </Button>
              </Link>
              {animeSetting.batchTorrentInfo && (
                <Link
                  to="/anime/$animeId/download/{-$episodeId}"
                  params={{ animeId }}
                  search={{
                    isBatch: true,
                  }}
                >
                  <Button className="cursor-pointer" variant="outline">
                    <Download />
                  </Button>
                </Link>
              )}
            </div>
          </>
        )}

        <div>
          <Label variant="settingHeader">Search title template</Label>
          <p className="text-sm">
            Default anime title used for searching episodes on Nyaa. Use
            specific syntax to alter episode count formatting.
          </p>
        </div>
        <div className="flex gap-1">
          <Input
            type="text"
            value={animeSetting?.searchString ?? ""}
            onChange={async (x) => {
              setAnimeSetting({
                ...animeSetting,
                searchString: x.target?.value,
              });
              await saveSettingsDebounced();
            }}
          />
          <Button
            className="cursor-pointer"
            variant="outline"
            onClick={resetSearchString}
          >
            <RotateCcw />
          </Button>
        </div>
        <div>
          <Label variant="settingHeader">Episode count override</Label>
          <p className="text-sm">
            Override the episode count fetched from the API. Leave empty to use
            the fetched count.
          </p>
        </div>
        <Input
          type="number"
          min={1}
          placeholder={anime?.episodes?.toString() ?? "Unknown"}
          value={animeSetting?.episodeCountOverride?.toString() ?? ""}
          onChange={async (x) => {
            const val = x.target.value;
            setAnimeSetting({
              ...animeSetting,
              episodeCountOverride: val === "" ? undefined : parseInt(val, 10),
            });
            await saveSettingsDebounced();
          }}
        />

        <div>
          <Label variant="settingHeader">Preferred title</Label>
          <p className="text-sm">
            Set preferred title for this anime. Pick from MAL titles or use
            Custom to write your own.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Select
            value={animeSetting?.preferredTitleType ?? "inherit"}
            onValueChange={async (x) => {
              setAnimeSetting({
                ...animeSetting,
                preferredTitleType: x === "inherit" ? undefined : x,
                customTitle:
                  x !== "Custom" ? undefined : animeSetting?.customTitle,
              });
              await saveSettingsDebounced();
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Use global default" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="inherit">Use global default</SelectItem>
              {[...new Map(anime?.titles.map((t) => [t.type, t])).values()].map(
                (t) => (
                  <SelectItem key={t.type} value={t.type}>
                    {t.title}
                  </SelectItem>
                ),
              )}
              <SelectItem value="Custom">Custom</SelectItem>
            </SelectContent>
          </Select>
          {animeSetting?.preferredTitleType === "Custom" && (
            <Input
              type="text"
              placeholder="Enter custom title..."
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

        <div>
          <Label variant="settingHeader">Clean up files</Label>
          <p className="text-sm">
            Delete all related torrents and downloaded files for this anime.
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
        </div>
      </div>
    </div>
  );
};

export default AnimeSettingsPage;
