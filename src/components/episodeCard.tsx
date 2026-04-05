import { cn } from "@/lib/utils";
import { cardSize } from "./animeCard";
import { Skeleton } from "./ui/skeleton";
import { Link } from "@tanstack/react-router";
import { Download, Play, Settings, Trash2, X } from "lucide-react";
import { EpisodeState } from "@/services/storeService";

export const EpisodeCard = ({
  malId,
  state,
  episode,
  className,
  title,
  searchText,
  imageUrl,
  magnetUri,
  onCancel,
  onDelete,
  onPlay,
  watched,
}: {
  malId: number;
  state: EpisodeState;
  watched?: boolean;
  episode?: number;
  className?: string;
  title?: string;
  searchText?: string;
  imageUrl?: string;
  magnetUri?: string;
  onCancel?: () => void;
  onDelete?: () => void;
  onPlay?: () => void;
}) => {
  if (!episode) {
    return (
      <Skeleton className={cn(className, "rounded-xl")} style={cardSize} />
    );
  }

  const tintClass =
    watched === undefined
      ? "bg-linear-to-t from-primary via-transparent to-primary"
      : watched
        ? "bg-linear-to-t from-primary via-transparent to-green-800/75"
        : "bg-linear-to-t from-primary via-transparent to-yellow-800/75";

  return (
    <div
      className={cn(
        className,
        "text-primary-foreground relative overflow-hidden group",
      )}
      style={cardSize}
    >
      <div
        className={cn(
          tintClass,
          "absolute rounded-xl top-0 left-0 h-full w-full",
        )}
      ></div>
      <img
        className="z-0 rounded-xl h-full w-full object-cover bg-primary"
        src={imageUrl}
      />
      <div tabIndex={-1} className="absolute z-1 rounded-xl top-0 left-0 h-full w-full bg-primary/60 group-focus-within:opacity-100 group-hover:opacity-100 opacity-0">
        {state == "unset" && (
          <Link
            to="/anime/$animeId/search/{-$episodeId}"
            params={{
              animeId: malId,
              episodeId: episode,
            }}
            search={{
              searchText,
            }}
            className="absolute flex justify-center m-auto top-1/2 left-1/2 bg-secondary h-[64px] w-[64px] transform -translate-x-1/2 -translate-y-1/2 rounded-xl"
          >
            <Settings className="text-secondary-foreground m-auto h-[32px] w-[32px]" />
          </Link>
        )}
        {state == "prepared" && magnetUri && (
          <Link
            to="/anime/$animeId/download/{-$episodeId}"
            params={{
              animeId: malId,
              episodeId: episode,
            }}
            search={{
              magnetUri,
            }}
            className="cursor-pointer absolute flex justify-center m-auto top-1/2 left-1/2 bg-secondary h-[64px] w-[64px] transform -translate-x-1/2 -translate-y-1/2 rounded-xl"
          >
            <Download className="text-secondary-foreground m-auto h-[32px] w-[32px]" />
          </Link>
        )}
        {state == "downloading" && (
          <button
            onClick={onCancel}
            className="cursor-pointer absolute flex justify-center m-auto top-1/2 left-1/2 bg-secondary h-[64px] w-[64px] transform -translate-x-1/2 -translate-y-1/2 rounded-xl"
          >
            <X className="text-secondary-foreground m-auto h-[32px] w-[32px]" />
          </button>
        )}
        {(state == "pending" || state == "watched") && (
          <>
            <button
              onClick={onPlay}
              className="cursor-pointer absolute flex justify-center m-auto top-1/2 left-1/2 bg-secondary h-[64px] w-[64px] transform -translate-x-1/2 -translate-y-1/2 rounded-xl"
            >
              <Play className="text-secondary-foreground m-auto h-[32px] w-[32px]" />
            </button>
            <button
              onClick={onDelete}
              className="cursor-pointer absolute top-0 right-0 bg-secondary h-[75px] w-[75px] rounded-tr-xl -m-px"
              style={{
                clipPath: "polygon(100% 100%, 0 0, 100% 0)",
              }}
            >
              <Trash2 className="absolute text-secondary-foreground top-0 right-0 m-[5px] h-[32px] w-[32px]" />
            </button>
          </>
        )}
        {(state == "pending" || state == "prepared") && (
          <Link
            to="/anime/$animeId/search/{-$episodeId}"
            params={{
              animeId: malId,
              episodeId: episode,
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
