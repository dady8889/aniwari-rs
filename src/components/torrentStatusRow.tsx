import { useOverflow } from "@/hooks/useOverflow";
import { TorrentState } from "@/lib/tauri";
import { useRef } from "react";

export const TorrentStatusRow = ({
  title,
  progress,
  state,
}: {
  title: string;
  progress: number;
  state: TorrentState;
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { isOverflowing } = useOverflow(containerRef);

  const progressText = `${parseFloat((progress * 100.0).toFixed(1))} %`;

  return (
    <div className="flex w-full items-center">
      <div
        ref={containerRef}
        className="flex-1 overflow-hidden whitespace-nowrap me-1"
      >
        <span className={isOverflowing ? "hover:marquee" : ""}>{title}</span>
      </div>
      <div className="flex items-center text-center">
        <p className="min-w-15">{progressText}</p>
      </div>
      <div className="flex items-center text-center">
        <p className="min-w-20">{state}</p>
      </div>
    </div>
  );
};
