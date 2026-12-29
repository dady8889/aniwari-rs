import { DayHeading } from "@/components/dayHeading";
import { Skeleton } from "@/components/ui/skeleton";
import { useTvMode } from "@/contexts/tvModeContext";
import { useCachedImage } from "@/hooks/useCachedImage";
import { DAYS_OF_WEEK } from "@/hooks/useGetSchedule";
import { useGridSize } from "@/hooks/useGridSize";
import { getAnimeTags } from "@/lib/animeTags";
import { packIntoColumns } from "@/lib/masonry";
import { cn, getTitle } from "@/lib/utils";
import type { AnimeInfo } from "@/services/anime/types";
import { Link } from "@tanstack/react-router";
import { RefObject, useMemo } from "react";

export interface ScheduleDay {
  day: string;
  animeList: AnimeInfo[];
}

const LOADING_ROWS = 6;

/** Height of the name of a day and the gap between days, in rows. */
const DAY_HEADER_ROWS = 1.5;

/** A slice of the cover with the title over it, and the tags on hover. */
const AnimeRow = ({ anime, title }: { anime: AnimeInfo; title: string }) => {
  const { src } = useCachedImage(anime.imageUrl);
  const tags = getAnimeTags(anime).join(" · ");

  return (
    <Link
      to="/anime/$animeId"
      params={{ animeId: anime.malId }}
      // both may be cut off
      title={tags ? `${title}\n${tags}` : title}
      className="group relative flex h-9 items-center overflow-hidden rounded-md bg-primary text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
    >
      <img
        alt=""
        src={src}
        // faces tend to be in the upper part of a cover
        className="absolute inset-0 h-full w-full object-cover object-[50%_25%] transition-transform duration-300 ease-out motion-safe:group-hover:scale-105 motion-safe:group-focus-visible:scale-105"
      />
      <div className="absolute inset-0 bg-linear-to-r from-primary/90 via-primary/65 to-primary/15" />
      <div className="absolute inset-0 bg-primary/50 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100" />
      <div className="relative min-w-0 px-3 font-medium text-shadow-sm shadow-primary">
        <p
          className={cn(
            "truncate text-sm/5",
            tags && "group-hover:text-xs/4 group-focus-visible:text-xs/4",
          )}
        >
          {title}
        </p>
        {tags && (
          <p className="hidden truncate text-[0.6875rem]/3.5 text-primary-foreground/80 group-hover:block group-focus-visible:block">
            {tags}
          </p>
        )}
      </div>
    </Link>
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
  scrollRef,
}: {
  days: ScheduleDay[];
  /** The day to highlight, if any. */
  today?: string;
  isLoading: boolean;
  preferredTitleType?: string;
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
