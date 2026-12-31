import { cn } from "@/lib/utils";
import {
  CardContent,
  cardEntryClassName,
  cardImageClassName,
  cardOverlayClassName,
  useCardSize,
} from "./animeCard";
import { CachedImage } from "./cachedImage";
import { LiquidProgress } from "./liquidProgress";
import { Skeleton } from "./ui/skeleton";
import { Link } from "@tanstack/react-router";
import { Check, Download, Play, Settings, Trash2, X } from "lucide-react";
import { EpisodeState } from "@/services/storeService";

export const EpisodeCard = ({
  malId,
  state,
  episode,
  className,
  title,
  isTitleLoading,
  searchText,
  imageUrl,
  magnetUri,
  progress,
  paused,
  onCancel,
  onDelete,
  onPlay,
  onMarkWatched,
  watched,
}: {
  malId: number;
  state: EpisodeState;
  watched?: boolean;
  episode?: number;
  className?: string;
  title?: string;
  isTitleLoading?: boolean;
  searchText?: string;
  imageUrl?: string;
  magnetUri?: string;
  progress?: number;
  /** Whether the download is paused. */
  paused?: boolean;
  onCancel?: () => void;
  onDelete?: () => void;
  /** Also given while downloading, if the episode can be streamed. */
  onPlay?: () => void;
  onMarkWatched?: () => void;
}) => {
  const cardSize = useCardSize();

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
        cardEntryClassName,
        "text-primary-foreground relative overflow-hidden rounded-xl group",
      )}
      style={cardSize}
    >
      <CardContent>
        <CachedImage className={cardImageClassName} url={imageUrl} />
        <div
          className={cn(
            tintClass,
            "absolute top-0 left-0 h-full w-full",
          )}
        ></div>
        <div tabIndex={-1} className={cn(cardOverlayClassName, "z-1 bg-primary/60")}>
          {state == "unset" && (
            <>
              <Link
                to="/anime/$animeId/search/{-$episodeId}"
                params={{
                  animeId: malId,
                  episodeId: episode,
                }}
                search={{
                  searchText,
                }}
                className="absolute flex justify-center m-auto top-1/2 left-1/2 bg-secondary h-16 w-16 transform -translate-x-1/2 -translate-y-1/2 rounded-xl"
              >
                <Settings className="text-secondary-foreground m-auto h-8 w-8" />
              </Link>
              {onMarkWatched && (
                <button
                  onClick={onMarkWatched}
                  className="cursor-pointer absolute top-0 left-0 bg-secondary h-20 w-20 -m-px"
                  style={{
                    clipPath: "polygon(0 100%, 100% 0, 0 0)",
                  }}
                >
                  <Check className="absolute text-secondary-foreground top-1 left-1 m-1 h-8 w-8" />
                </button>
              )}
            </>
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
              className="cursor-pointer absolute flex justify-center m-auto top-1/2 left-1/2 bg-secondary h-16 w-16 transform -translate-x-1/2 -translate-y-1/2 rounded-xl"
            >
              <Download className="text-secondary-foreground m-auto h-8 w-8" />
            </Link>
          )}
          {state == "downloading" && (
            <button
              onClick={onCancel}
              className="cursor-pointer absolute top-0 right-0 bg-secondary h-20 w-20 -m-px"
              style={{
                clipPath: "polygon(100% 100%, 0 0, 100% 0)",
              }}
            >
              <X className="absolute text-secondary-foreground top-1 right-1 m-1 h-8 w-8" />
            </button>
          )}
          {(state == "pending" || state == "watched") && (
            <>
              {onPlay && (
                <button
                  onClick={onPlay}
                  className="cursor-pointer absolute flex justify-center m-auto top-1/2 left-1/2 bg-secondary h-16 w-16 transform -translate-x-1/2 -translate-y-1/2 rounded-xl"
                >
                  <Play className="text-secondary-foreground m-auto h-8 w-8" />
                </button>
              )}
              <button
                onClick={onDelete}
                className="cursor-pointer absolute top-0 right-0 bg-secondary h-20 w-20 -m-px"
                style={{
                  clipPath: "polygon(100% 100%, 0 0, 100% 0)",
                }}
              >
                <Trash2 className="absolute text-secondary-foreground top-1 right-1 m-1 h-8 w-8" />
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
              className="cursor-pointer absolute top-0 left-0 bg-secondary h-20 w-20 -m-px"
              style={{
                clipPath: "polygon(0 100%, 100% 0, 0 0)",
              }}
            >
              <Settings className="absolute text-secondary-foreground top-1 left-1 m-1 h-8 w-8" />
            </Link>
          )}
        </div>
        {/* always visible, as nothing else tells that it can be watched */}
        {state == "downloading" && onPlay && (
          <button
            aria-label={`Play episode ${episode} while it is downloading`}
            onClick={onPlay}
            className="cursor-pointer absolute z-2 flex justify-center m-auto top-1/2 left-1/2 bg-secondary h-16 w-16 transform -translate-x-1/2 -translate-y-1/2 rounded-xl"
          >
            <Play className="text-secondary-foreground m-auto h-8 w-8" />
          </button>
        )}
        {progress !== undefined && (
          <LiquidProgress progress={progress} paused={paused} />
        )}
        <p className="absolute text-shadow-sm shadow-primary text-xl text-center z-0 top-0 left-0 right-0 p-5">
          EP {episode}
        </p>
        {title ? (
          <p className="animate-appear absolute text-shadow-sm shadow-primary text-xl text-center z-0 bottom-0 left-0 right-0 p-5">
            {title}
          </p>
        ) : (
          isTitleLoading && (
            <div className="absolute z-0 bottom-0 left-0 right-0 p-5">
              <Skeleton className="mx-auto my-1 h-5 w-3/4 bg-primary-foreground/30" />
            </div>
          )
        )}
      </CardContent>
    </div>
  );
};
