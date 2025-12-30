import { useOverflow } from "@/hooks/useOverflow";
import { useEffect, useRef, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";

export interface FileInfoRowData {
  file: string;
  episode?: number;
}

export const FileInfoRow = ({
  file,
  episodes,
  onEpisodeSelected,
  data,
}: {
  file: string;
  episodes: number[];
  onEpisodeSelected?: (file: string, episode: number) => void;
  data: FileInfoRowData[];
}): JSX.Element => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { isOverflowing } = useOverflow(containerRef);
  const [value, setValue] = useState<number | undefined>(-1);

  const episodeItems = episodes.map((episode) => (
    <SelectItem key={episode} value={episode.toString()}>
      Episode {episode}
    </SelectItem>
  ));

  useEffect(() => {
    setValue(data.find((x) => x.file === file)?.episode);
  }, [data]);

  return (
    <div className="flex w-full pe-2 items-center">
      <div
        ref={containerRef}
        className="flex-1 overflow-hidden whitespace-nowrap me-5"
      >
        <span className={isOverflowing ? "hover:marquee" : ""}>{file}</span>
      </div>
      <div className="flex items-center">
        <Select
          value={value?.toString() ?? ""}
          onValueChange={(newValue) => {
            if (parseInt(newValue) !== value) {
              onEpisodeSelected?.(file, parseInt(newValue));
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
