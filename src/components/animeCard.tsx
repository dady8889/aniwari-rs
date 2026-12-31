import type { JSX, ReactNode } from "react";
import { useTvMode } from "@/contexts/tvModeContext";
import { cn } from "@/lib/utils";
import { TOKENS } from "@/services/tokens";
import { Link } from "@tanstack/react-router";
import { useInjection } from "brandi-react";
import { Eye, EyeOff, Play, Plus, Settings, Trash2 } from "lucide-react";
import { memo, useCallback } from "react";
import {
  AnimeCardDetails,
  AnimeCardMeta,
  AnimeCardProgress,
  type WatchProgress,
} from "./animeCardInfo";
import { CachedImage } from "./cachedImage";
import { LiquidProgress } from "./liquidProgress";
import { Skeleton } from "./ui/skeleton";
import type { AnimeInfo } from "@/services/anime/types";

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

/**
 * Holds everything inside of a card, whose rounded corners clip it. The opacity
 * makes the browser draw the content as a whole before it is clipped. Otherwise
 * every layer gets its own smoothed edge, and the dark cover shows as a thin
 * line around the light buttons in the corners. It is dark until the cover loads.
 */
export const CardContent = ({ children }: { children: ReactNode }) => (
  <div className="absolute inset-0 bg-primary opacity-[0.999]">{children}</div>
);

/** Lets a card pop in when it is first shown. */
export const cardEntryClassName =
  "animate-pop-in motion-reduce:animate-appear";

/** The cover, which comes a bit closer while the card is hovered or focused. */
export const cardImageClassName =
  "z-0 h-full w-full object-cover motion-safe:group-hover:scale-105 motion-safe:group-focus-visible:scale-105 motion-safe:group-focus-within:scale-105";

/** Darkens the cover of a hovered or focused card to show more on top of it. */
export const cardOverlayClassName =
  "absolute top-0 left-0 h-full w-full bg-primary/75 transition-opacity duration-200 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-focus-within:opacity-100";

/** Makes room for the action in the bottom corner. */
const yieldToActions =
  "transition-opacity duration-200 group-hover:opacity-0 group-focus-within:opacity-0";

/**
 * Memoized, as grids render again for every row that is scrolled in or out.
 * Keep the props stable there, so only the cards of a new row are rendered.
 */
export const AnimeCard = memo(function AnimeCard({
  title,
  malId,
  imageUrl,
  className,
  watchable,
  progress,
  paused,
  onDelete,
  hidden,
  onToggleHidden,
  info,
  watchProgress,
  hideDay,
  inWatchlist,
  onAdd,
}: {
  title?: string;
  malId?: number;
  imageUrl?: string;
  className?: string;
  watchable?: boolean;
  progress?: number;
  /** Whether the download is paused. */
  paused?: boolean;
  onDelete?: (malId: number) => Promise<void>;
  /** Whether the anime is hidden from the watchlist. */
  hidden?: boolean;
  onToggleHidden?: (malId: number) => void;
  /** Metadata to show on the card, besides the title. */
  info?: AnimeInfo;
  /** Watched episodes, for anime in the watchlist. */
  watchProgress?: WatchProgress;
  /** Leaves out the airing day, where it is obvious. */
  hideDay?: boolean;
  /** Tints the cover green, where not every anime is in the watchlist. */
  inWatchlist?: boolean;
  /** Offers to add an anime that is not in the watchlist. Needs the `info`. */
  onAdd?: (anime: AnimeInfo) => void;
}) {
  const cardSize = useCardSize();
  const storeService = useInjection(TOKENS.storeService);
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

  const cardClassName = cn(
    className,
    cardEntryClassName,
    "text-primary-foreground relative overflow-hidden rounded-xl group",
  );
  const wrapper = (body: JSX.Element) => (
    <div className={cardClassName} style={cardSize}>
      <CardContent>
        {watchable ? (
          body
        ) : (
          <Link
            to="/anime/$animeId"
            params={{ animeId: malId }}
            className="absolute inset-0 rounded-xl -outline-offset-2"
          >
            {body}
          </Link>
        )}
        {onAdd && info && !inWatchlist && (
          <button
            onClick={() => onAdd(info)}
            title="Add to watchlist"
            aria-label="Add to watchlist"
            className="cursor-pointer absolute z-2 top-0 left-0 bg-secondary h-20 w-20 -m-px transition-opacity duration-200 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto"
            style={{
              clipPath: "polygon(0 100%, 100% 0, 0 0)",
            }}
          >
            <Plus className="absolute text-secondary-foreground top-1 left-1 m-1 h-8 w-8" />
          </button>
        )}
      </CardContent>
    </div>
  );
  // As high as three lines, or a part of the fourth one would show
  const titleText = (
    <p className="absolute items-center justify-center text-shadow-sm shadow-primary text-lg/6 text-center z-1 top-0 left-0 right-0 px-5 mt-[100%] h-18 overflow-hidden line-clamp-3">
      {title}
    </p>
  );

  return wrapper(
    <>
      <CachedImage className={cardImageClassName} url={imageUrl} />
      {inWatchlist && (
        <div className="absolute inset-0 bg-green-700/50">
          <span className="sr-only">In your watchlist</span>
        </div>
      )}
      <div className="absolute top-0 left-0 h-full w-full bg-linear-to-t from-primary via-primary/50 via-40% to-transparent to-75%"></div>
      {progress !== undefined && (
        <LiquidProgress progress={progress} paused={paused} />
      )}
      {watchable ? (
        <Link to="/anime/$animeId" params={{ animeId: malId }}>
          {titleText}
        </Link>
      ) : (
        titleText
      )}
      <AnimeCardMeta
        info={info}
        progress={watchProgress}
        hideDay={hideDay}
        className={onToggleHidden && yieldToActions}
      />
      {watchProgress && (
        <AnimeCardProgress
          info={info}
          progress={watchProgress}
          className={onToggleHidden && yieldToActions}
        />
      )}

      {!watchable && info && (
        <div className={cardOverlayClassName}>
          <AnimeCardDetails
            info={info}
            className="top-0 h-full max-h-[67%] justify-center"
            tagsClassName="max-h-23"
          />
        </div>
      )}
      {watchable && (
        <div tabIndex={-1} className={cardOverlayClassName}>
          {info && (
            <AnimeCardDetails
              info={info}
              progress={watchProgress}
              className="top-[23%]"
              tagsClassName="max-h-5"
            />
          )}
          <Link
            to="/anime/$animeId/settings"
            params={{ animeId: malId }}
            className="cursor-pointer absolute top-0 left-0 bg-secondary h-20 w-20 -m-px"
            style={{
              clipPath: "polygon(0 100%, 100% 0, 0 0)",
            }}
          >
            <Settings className="absolute text-secondary-foreground top-1 left-1 m-1 h-8 w-8" />
          </Link>
          <button
            onClick={handleDelete}
            className="cursor-pointer absolute top-0 right-0 bg-secondary h-20 w-20 -m-px"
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
              className="cursor-pointer absolute z-2 bottom-0 right-0 bg-secondary h-20 w-20 -m-px"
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
});
