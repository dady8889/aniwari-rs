import type { JSX } from "react";
import { useTvMode } from "@/contexts/tvModeContext";
import { cn } from "@/lib/utils";
import { TOKENS } from "@/services/tokens";
import { Link } from "@tanstack/react-router";
import { useInjection } from "brandi-react";
import { Eye, EyeOff, Play, Settings, Trash2 } from "lucide-react";
import { useCallback } from "react";
import { LiquidProgress } from "./liquidProgress";
import { Skeleton } from "./ui/skeleton";
import { useCachedImage } from "@/hooks/useCachedImage";

export const DEFAULT_ANIME_CARD_HEIGHT = 335;
export const DEFAULT_ANIME_CARD_WIDTH = 225;

export const useCardSize = (): React.CSSProperties => {
  const { cardHeight, cardWidth } = useTvMode();
  return {
    minHeight: `${cardHeight}px`,
    minWidth: `${cardWidth}px`,
    maxHeight: `${cardHeight}px`,
    maxWidth: `${cardWidth}px`,
  };
};

export const AnimeCard = ({
  title,
  malId,
  imageUrl,
  className,
  watchable,
  progress,
  onDelete,
  hidden,
  onToggleHidden,
}: {
  title?: string;
  malId?: number;
  imageUrl?: string;
  className?: string;
  watchable?: boolean;
  progress?: number;
  onDelete?: (malId: number) => Promise<void>;
  /** Whether the anime is hidden from the watchlist. */
  hidden?: boolean;
  onToggleHidden?: (malId: number) => void;
}) => {
  const cardSize = useCardSize();
  const storeService = useInjection(TOKENS.storeService);
  const { src: imageSrc } = useCachedImage(imageUrl);
  const handleDelete = useCallback(async () => {
    if (!malId) {
      return;
    }
    if (onDelete) {
      await onDelete(malId);
    } else {
      await storeService.removeAnimeFromList(malId);
    }
  }, [malId, onDelete, storeService]);

  if (!malId) {
    return (
      <Skeleton className={cn(className, "rounded-xl")} style={cardSize} />
    );
  }
  const wrapper = (body: JSX.Element) =>
    watchable ? (
      <div
        className={cn(
          className,
          "text-primary-foreground relative overflow-hidden rounded-xl group",
        )}
        style={cardSize}
      >
        {body}
      </div>
    ) : (
      <Link
        to="/anime/$animeId"
        params={{ animeId: malId }}
        className={cn(
          className,
          "text-primary-foreground relative overflow-hidden rounded-xl group",
        )}
        style={cardSize}
      >
        {body}
      </Link>
    );

  return wrapper(
    <>
      <div className="absolute rounded-xl top-0 left-0 h-full w-full bg-linear-to-t from-primary via-transparent"></div>
      <img
        className="z-0 rounded-xl h-full w-full object-cover bg-primary"
        src={imageSrc}
      />
      {progress !== undefined && <LiquidProgress progress={progress} />}
      <Link to="/anime/$animeId" params={{ animeId: malId }}>
        <p className="absolute items-center justify-center text-shadow-sm shadow-primary text-xl text-center z-1 top-0 left-0 right-0 px-5 mt-[100%] min-h-20 max-h-20 overflow-hidden line-clamp-3">
          {title}
        </p>
      </Link>

      {watchable && (
        <div tabIndex={-1} className="absolute rounded-xl top-0 left-0 h-full w-full bg-primary/60 group-focus-within:opacity-100 group-hover:opacity-100 opacity-0">
          <Link
            to="/anime/$animeId/settings"
            params={{ animeId: malId }}
            className="cursor-pointer absolute top-0 left-0 bg-secondary h-20 w-20 rounded-tl-xl -m-px"
            style={{
              clipPath: "polygon(0 100%, 100% 0, 0 0)",
            }}
          >
            <Settings className="absolute text-secondary-foreground top-1 left-1 m-1 h-8 w-8" />
          </Link>
          <button
            onClick={handleDelete}
            className="cursor-pointer absolute top-0 right-0 bg-secondary h-20 w-20 rounded-tr-xl -m-px"
            style={{
              clipPath: "polygon(100% 100%, 0 0, 100% 0)",
            }}
          >
            <Trash2 className="absolute text-secondary-foreground top-1 right-1 m-1 h-8 w-8" />
          </button>
          <Link
            to="/anime/$animeId/watch"
            params={{ animeId: malId }}
            className="absolute flex justify-center m-auto top-1/2 left-1/2 bg-secondary h-16 w-16 transform -translate-x-1/2 -translate-y-1/2 rounded-xl"
          >
            <Play className="text-secondary-foreground m-auto h-8 w-8" />
          </Link>
          {onToggleHidden && (
            <button
              onClick={() => onToggleHidden(malId)}
              aria-label={hidden ? "Show in watchlist" : "Hide from watchlist"}
              className="cursor-pointer absolute z-2 bottom-0 right-0 bg-secondary h-20 w-20 rounded-br-xl -m-px"
              style={{
                clipPath: "polygon(100% 0, 100% 100%, 0 100%)",
              }}
            >
              {hidden ? (
                <Eye className="absolute text-secondary-foreground bottom-1 right-1 m-1 h-8 w-8" />
              ) : (
                <EyeOff className="absolute text-secondary-foreground bottom-1 right-1 m-1 h-8 w-8" />
              )}
            </button>
          )}
        </div>
      )}
    </>,
  );
};
