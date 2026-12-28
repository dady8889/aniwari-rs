import { useToast } from "@/hooks/useToast";
import {
  decodeWatchlist,
  encodeWatchlist,
  type WatchlistEntry,
} from "@/lib/watchlistCode";
import { TOKENS } from "@/services/tokens";
import { useQueryClient } from "@tanstack/react-query";
import { useInjection } from "brandi-react";
import { ClipboardPaste, Copy } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { Textarea } from "./ui/textarea";

/** Copies the watchlist to the clipboard as a code. */
export const ExportWatchlistButton = () => {
  const storeService = useInjection(TOKENS.storeService);
  const { toast } = useToast();

  const handleExport = useCallback(async () => {
    try {
      const entries = await storeService.exportWatchlist();
      if (entries.length === 0) {
        toast({ title: "Your watchlist is empty." });
        return;
      }
      await navigator.clipboard.writeText(await encodeWatchlist(entries));
      toast({
        title: `Copied a code with ${entries.length} anime.`,
        description: "Paste it anywhere to keep it or to share it.",
      });
    } catch (e) {
      console.error(e);
      toast({
        title: "Could not copy the watchlist.",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    }
  }, [storeService, toast]);

  return (
    <Button
      className="cursor-pointer"
      variant="outline"
      onClick={handleExport}
    >
      <Copy />
      Copy code
    </Button>
  );
};

/** Asks for a watchlist code and shows what is in it before importing it. */
export const ImportWatchlistButton = () => {
  const storeService = useInjection(TOKENS.storeService);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [code, setCode] = useState("");
  const [entries, setEntries] = useState<WatchlistEntry[] | undefined>();
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    let isStale = false;
    setEntries(undefined);
    setError(undefined);
    if (!code.trim()) return;

    void decodeWatchlist(code).then(
      (result) => {
        if (!isStale) setEntries(result);
      },
      (e: unknown) => {
        if (!isStale) setError(e instanceof Error ? e.message : String(e));
      },
    );
    return () => {
      isStale = true;
    };
  }, [code]);

  const handleOpenChange = useCallback((open: boolean) => {
    setIsOpen(open);
    setCode("");
  }, []);

  const handleImport = useCallback(async () => {
    if (!entries) return;

    setIsImporting(true);
    try {
      const { added, watched } = await storeService.importWatchlist(entries);
      void queryClient.invalidateQueries({ queryKey: ["watchedCount"] });
      toast({
        title: `Added ${added} anime to your watchlist.`,
        description: `Already there: ${entries.length - added}. Episodes marked as watched: ${watched}.`,
      });
      handleOpenChange(false);
    } catch (e) {
      console.error(e);
      toast({
        title: "Could not import the watchlist.",
        description: e instanceof Error ? e.message : undefined,
        variant: "destructive",
      });
    } finally {
      setIsImporting(false);
    }
  }, [entries, storeService, queryClient, toast, handleOpenChange]);

  const watchedCount =
    entries?.reduce((sum, entry) => sum + entry.watched.length, 0) ?? 0;

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button className="cursor-pointer" variant="outline">
          <ClipboardPaste />
          Paste code
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Import a watchlist</DialogTitle>
          <DialogDescription>
            Missing anime are added and episodes are marked as watched. Nothing
            is removed, and anime you already have keep their settings.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          className="h-32 resize-none break-all font-mono"
          aria-label="Watchlist code"
          placeholder="aniwari1..."
          spellCheck={false}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <p
          role="status"
          className={`min-h-5 text-sm ${error ? "text-destructive" : "text-muted-foreground"}`}
        >
          {error ??
            (entries &&
              `Contains ${entries.length} anime and ${watchedCount} watched episode(s).`)}
        </p>
        <DialogFooter>
          <Button
            className="cursor-pointer"
            onClick={handleImport}
            disabled={!entries || entries.length === 0 || isImporting}
          >
            Import
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
