import { CardContent } from "@/components/animeCard";
import { DayHeading } from "@/components/dayHeading";
import { Skeleton } from "@/components/ui/skeleton";
import { useTvMode } from "@/contexts/tvModeContext";
import { useCachedImage } from "@/hooks/useCachedImage";
import { DAYS_OF_WEEK } from "@/hooks/useGetSchedule";
import { useGridSize } from "@/hooks/useGridSize";
import { getAnimeTags, MAX_CARD_TAGS } from "@/lib/animeTags";
import { packIntoColumns } from "@/lib/masonry";
import { cn, getTitle } from "@/lib/utils";
import type { AnimeInfo } from "@/services/anime/types";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { RefObject, useMemo } from "react";

export interface ScheduleDay {
  day: string;
  animeList: AnimeInfo[];
}

const LOADING_ROWS = 6;

/** Height of the name of a day and the gap between days, in rows. */
const DAY_HEADER_ROWS = 1.5;

/**
 * A slice of the cover with the title over it, and the tags on hover. It is
 * green for an anime in the watchlist, others can be added on hover.
 */
const AnimeRow = ({
  anime,
  title,
  inWatchlist,
  onAdd,
}: {
  anime: AnimeInfo;
  title: string;
  inWatchlist: boolean;
  onAdd: (anime: AnimeInfo) => void;
}) => {
  const { src } = useCachedImage(anime.imageUrl);
  const tags = getAnimeTags(anime).slice(0, MAX_CARD_TAGS).join(" · ");

  return (
    <div className="group relative h-9 overflow-hidden rounded-md text-primary-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-1">
      <CardContent>
        <Link
          to="/anime/$animeId"
          params={{ animeId: anime.malId }}
          // the title and the tags may be cut off
          title={[title, tags, inWatchlist && "In your watchlist"]
            .filter(Boolean)
            .join("\n")}
          className="absolute inset-0 flex items-center bg-primary focus-visible:outline-none"
        >
          <img
            alt=""
            src={src}
            // faces tend to be in the upper part of a cover
            className="absolute inset-0 h-full w-full object-cover object-[50%_25%] transition-transform duration-300 ease-out motion-safe:group-hover:scale-105 motion-safe:group-has-focus-visible:scale-105"
          />
          <div
            className={cn(
              "absolute inset-0 bg-linear-to-r",
              inWatchlist
                ? "from-green-950/90 via-green-800/75 to-green-600/50"
                : "from-primary/90 via-primary/65 to-primary/15",
            )}
          />
          <div className="absolute inset-0 bg-primary/50 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-has-focus-visible:opacity-100" />
          <div
            className={cn(
              "relative min-w-0 px-3 font-medium text-shadow-sm shadow-primary",
              // makes room for the button
              !inWatchlist && "group-hover:pr-12 group-has-focus-visible:pr-12",
            )}
          >
            <p
              className={cn(
                "truncate text-sm/5",
                tags &&
                  "group-hover:text-xs/4 group-has-focus-visible:text-xs/4",
              )}
            >
              {title}
            </p>
            {tags && (
              <p className="hidden truncate text-[0.6875rem]/3.5 text-primary-foreground/80 group-hover:block group-has-focus-visible:block">
                {tags}
              </p>
            )}
          </div>
        </Link>
        {!inWatchlist && (
          <button
            // reaches over the edges of the row, which would show as a thin line
            onClick={() => onAdd(anime)}
            title="Add to watchlist"
            aria-label={`Add ${title} to watchlist`}
            className="pointer-events-none absolute -inset-y-px -right-px flex w-9.25 cursor-pointer items-center justify-center bg-secondary text-secondary-foreground opacity-0 transition-opacity duration-200 group-hover:pointer-events-auto group-hover:opacity-100 group-has-focus-visible:pointer-events-auto group-has-focus-visible:opacity-100 focus-visible:outline-2 focus-visible:-outline-offset-4"
          >
            <Plus className="size-5" />
          </button>
        )}
      </CardContent>
    </div>
  );
};

/**
 * The whole week at a glance: a compact list for each day, arranged as masonry
 * to fill the width of the page.
 */
export const ScheduleList = ({
  days,
  today,
  isLoading,
  preferredTitleType,
  watchlistIds,
  onAdd,
  scrollRef,
}: {
  days: ScheduleDay[];
  /** The day to highlight, if any. */
  today?: string;
  isLoading: boolean;
  preferredTitleType?: string;
  /** The anime to mark as being in the watchlist. */
  watchlistIds: ReadonlySet<number>;
  /** Adds an anime to the watchlist. */
  onAdd: (anime: AnimeInfo) => void;
  /** The scroll area that the list is in, which gives it its width. */
  scrollRef: RefObject<HTMLDivElement | null>;
}) => {
  // The columns are as wide as the cards, so they scale in TV mode as well
  const { cardWidth, cardHeight } = useTvMode();
  const { columns: columnCount } = useGridSize(
    cardWidth + 20,
    cardHeight,
    scrollRef,
  );

  const columns = useMemo(
    () =>
      packIntoColumns(
        days,
        // more would only leave a gap on the right
        Math.min(columnCount, DAYS_OF_WEEK.length),
        ({ animeList }) =>
          DAY_HEADER_ROWS + (isLoading ? LOADING_ROWS : animeList.length),
      ),
    [days, columnCount, isLoading],
  );

  return (
    <div className="flex gap-5">
      {columns.map((column, index) => (
        <div key={index} className="flex min-w-0 flex-1 flex-col gap-5">
          {column.map(({ day, animeList }) => (
            <section key={day}>
              <DayHeading day={day} isToday={day === today} />
              <div className="flex flex-col gap-1">
                {isLoading
                  ? Array.from({ length: LOADING_ROWS }).map((_, i) => (
                      <Skeleton key={i} className="h-9" />
                    ))
                  : animeList.map((anime) => (
                      <AnimeRow
                        key={anime.malId}
                        anime={anime}
                        title={getTitle(anime, { type: preferredTitleType })}
                        inWatchlist={watchlistIds.has(anime.malId)}
                        onAdd={onAdd}
                      />
                    ))}
              </div>
            </section>
          ))}
        </div>
      ))}
    </div>
  );
};
