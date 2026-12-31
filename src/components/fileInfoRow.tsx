import type { JSX } from "react";
import { useOverflow } from "@/hooks/useOverflow";
import { memo, useMemo, useRef } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { FileMappingStore } from "@/services/storeService";

const FileInfoRowInner = ({
  file,
  episodes,
  onEpisodeSelected,
  data,
}: {
  file: string;
  episodes: number[];
  onEpisodeSelected?: (file: string, episode: number) => void;
  data: FileMappingStore[];
}): JSX.Element => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { isOverflowing } = useOverflow(containerRef);

  const value = data.find((x) => x.file === file)?.episode ?? -1;

  const episodeItems = useMemo(
    () =>
      episodes.map((episode) => (
        <SelectItem key={episode} value={episode.toString()}>
          Episode {episode}
        </SelectItem>
      )),
    [episodes],
  );

  return (
    <div className="animate-appear flex w-full pe-2 items-center">
      <div
        ref={containerRef}
        className="flex-1 overflow-hidden whitespace-nowrap me-5"
      >
        <span
          // readable even when the marquee is turned off
          title={isOverflowing ? file : undefined}
          className={isOverflowing ? "hover:marquee" : ""}
        >
          {file}
        </span>
      </div>
      <div className="flex items-center">
        <Select
          value={value.toString()}
          onValueChange={(newValue) => {
            const parsed = parseInt(newValue);
            if (parsed !== value) {
              onEpisodeSelected?.(file, parsed);
            }
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Select episode" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="-1">Ignore</SelectItem>
            {episodeItems}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
};

export const FileInfoRow = memo(FileInfoRowInner);
