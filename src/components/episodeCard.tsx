import { cn } from "@/lib/utils";
import { cardSize } from "./animeCard";
import { Skeleton } from "./ui/skeleton";
import { Link } from "@tanstack/react-router";
import { Download, Settings } from "lucide-react";
import { useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";

export const EpisodeCard = ({
  malId,
  episode,
  className,
  title,
  searchText,
  imageUrl,
  magnetUri,
}: {
  malId: number;
  episode?: number;
  className?: string;
  title?: string;
  searchText?: string;
  imageUrl?: string;
  magnetUri?: string;
}) => {
  const downloadCallback = useCallback(async () => {
    if (!magnetUri) return;
    await invoke("get_torrent_info", { magnetUri });
  }, [magnetUri]);

  if (!episode) {
    return (
      <Skeleton className={cn(className, "rounded-xl")} style={cardSize} />
    );
  }
  return (
    <div
      className={cn(
        className,
        "text-primary-foreground relative overflow-hidden group",
      )}
      style={cardSize}
    >
      <div className="absolute rounded-xl top-0 left-0 h-full w-full bg-linear-to-t from-primary via-transparent to-primary"></div>
      <img
        className="z-0 rounded-xl h-full w-full object-cover bg-primary"
        src={imageUrl}
      />
      <div className="absolute z-1 rounded-xl top-0 left-0 h-full w-full bg-primary/60 group-hover:opacity-100 opacity-0">
        {magnetUri ? (
          <>
            <button
              onClick={downloadCallback}
              className="cursor-pointer absolute flex justify-center m-auto top-1/2 left-1/2 bg-secondary h-[64px] w-[64px] transform -translate-x-1/2 -translate-y-1/2 rounded-xl"
            >
              <Download className="text-secondary-foreground m-auto h-[32px] w-[32px]" />
            </button>
            <Link
              to="/anime/$id/search/$episode"
              params={{
                id: malId.toString(),
                episode: episode.toString(),
              }}
              search={{
                searchText,
              }}
              className="cursor-pointer absolute top-0 left-0 bg-secondary h-[75px] w-[75px] rounded-tl-xl -m-px"
              style={{
                clipPath: "polygon(0 100%, 100% 0, 0 0)",
              }}
            >
              <Settings className="absolute text-secondary-foreground top-0 left-0 m-[5px] h-[32px] w-[32px]" />
            </Link>
          </>
        ) : (
          <Link
            to="/anime/$id/search/$episode"
            params={{
              id: malId.toString(),
              episode: episode.toString(),
            }}
            search={{
              searchText,
            }}
            className="absolute flex justify-center m-auto top-1/2 left-1/2 bg-secondary h-[64px] w-[64px] transform -translate-x-1/2 -translate-y-1/2 rounded-xl"
          >
            <Settings className="text-secondary-foreground m-auto h-[32px] w-[32px]" />
          </Link>
        )}
      </div>
      <p className="absolute text-shadow-sm shadow-primary text-xl text-center z-0 top-0 left-0 right-0 p-5">
        EP {episode}
      </p>
      {title ? (
        <p className="absolute text-shadow-sm shadow-primary text-xl text-center z-0 bottom-0 left-0 right-0 p-5">
          {title}
        </p>
      ) : (
        <></>
      )}
    </div>
  );
};
