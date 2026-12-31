import type { JSX } from "react";
import { FolderOpen } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useInjection } from "brandi-react";
import { useToast } from "@/hooks/useToast";
import { hasAnimeFolder, openAnimeFolder } from "@/lib/tauri";
import { TOKENS } from "@/services/tokens";
import { FloatingNavButton } from "./floatingNavButton";

/**
 * Opens the vault folder of an anime from the watchlist. Not shown until the
 * folder exists, i.e. until something is downloaded.
 */
export const OpenFolderNavButton = ({
  animeId,
}: {
  animeId: number;
}): JSX.Element | null => {
  const storeService = useInjection(TOKENS.storeService);
  const { toast } = useToast();
  const [folder, setFolder] = useState<
    { vaultPath: string; title: string } | undefined
  >();

  useEffect(() => {
    let isStale = false;
    setFolder(undefined);

    void (async () => {
      const vaultPath = (await storeService.getUserStore())?.vaultPath;
      const title = (await storeService.getAnime(animeId))?.title;
      if (!vaultPath || title === undefined) return;
      if ((await hasAnimeFolder(vaultPath, animeId, title)) && !isStale) {
        setFolder({ vaultPath, title });
      }
    })();

    return () => {
      isStale = true;
    };
  }, [storeService, animeId]);

  const handleClick = useCallback(async () => {
    if (!folder) return;

    const result = await openAnimeFolder(
      folder.vaultPath,
      animeId,
      folder.title,
    );
    if (!result.ok) {
      toast({
        title: "Could not open the folder.",
        description: result.error.message,
        variant: "destructive",
      });
    } else if (!result.value) {
      // removed since the page was opened
      setFolder(undefined);
      toast({ title: "The folder does not exist any more." });
    }
  }, [folder, animeId, toast]);

  return folder ? (
    <FloatingNavButton onClick={handleClick} title="Open folder">
      <FolderOpen className="size-8" />
    </FloatingNavButton>
  ) : null;
};
