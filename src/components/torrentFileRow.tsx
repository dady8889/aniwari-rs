import { useToast } from "@/hooks/useToast";
import { FileProgressEvent, setFilePriority } from "@/lib/tauri";
import { cn } from "@/lib/utils";
import {
  changeFilePriority,
  FILE_PRIORITY,
  FilePriority,
  toFilePriority,
} from "@/services/filePriority";
import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { useCallback, useEffect, useState } from "react";
import { Progress } from "./ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";

const PRIORITY_OPTIONS: { value: FilePriority; label: string }[] = [
  { value: FILE_PRIORITY.High, label: "High" },
  { value: FILE_PRIORITY.Normal, label: "Normal" },
  { value: FILE_PRIORITY.Low, label: "Low" },
  { value: FILE_PRIORITY.Skip, label: "Skip" },
];

export const TorrentFileRow = ({
  infoHash,
  fileIndex,
  file,
  hasPriority,
  disabled,
}: {
  infoHash: string;
  fileIndex: number;
  file: FileProgressEvent;
  /** Whether to offer the priority; it is pointless for a single file. */
  hasPriority: boolean;
  disabled?: boolean;
}) => {
  const storeService = useInjection(TOKENS.storeService);
  const { toast } = useToast();
  const reported = toFilePriority(file.priority);
  // the session takes a moment to report the new priority
  const [requested, setRequested] = useState<FilePriority | undefined>();
  const priority = requested ?? reported;
  const isComplete = file.progress >= 1;
  const isSkipped = !isComplete && priority === FILE_PRIORITY.Skip;

  useEffect(() => {
    if (requested === reported) setRequested(undefined);
  }, [requested, reported]);

  const handleChange = useCallback(
    async (value: string) => {
      const next = toFilePriority(parseInt(value));
      setRequested(next);
      const result = await changeFilePriority({
        infoHash,
        fileIndex,
        path: file.path,
        priority: next,
        storeService,
        setFilePriority,
      });
      if (!result.ok) {
        setRequested(undefined);
        toast({
          title: "Could not change the file priority.",
          description: result.error.message,
          variant: "destructive",
        });
      }
    },
    [infoHash, fileIndex, file.path, storeService, toast],
  );

  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <span className={cn("flex-1 truncate", isSkipped && "line-through")}>
        {file.path}
      </span>
      <Progress className="w-24 h-1.5 shrink-0" value={file.progress * 100} />
      <span className="w-15 shrink-0 text-right tabular-nums">
        {parseFloat((file.progress * 100).toFixed(1))} %
      </span>
      {/* The state of the torrent is here in its own row */}
      <span className="hidden w-26 shrink-0 @2xl:block" />
      <div className="w-21 shrink-0">
        {hasPriority && (
          <Select
            value={priority.toString()}
            onValueChange={handleChange}
            disabled={disabled || isComplete}
          >
            <SelectTrigger
              className="h-7 px-2 py-1 text-xs"
              aria-label={`Priority of ${file.path}`}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRIORITY_OPTIONS.map(({ value, label }) => (
                <SelectItem key={value} value={value.toString()}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
    </div>
  );
};
