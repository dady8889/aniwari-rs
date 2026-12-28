import { AnimeCard } from "@/components/animeCard";
import { ErrorEmpty } from "@/components/errorEmpty";
import { ScrollChevrons } from "@/components/scrollChevrons";
import { TagFilter } from "@/components/tagFilter";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { SearchX, WifiOff } from "lucide-react";
import {
  DAYS_OF_WEEK,
  getCurrentSeason,
  useGetSchedule,
  useGetSeasonsList,
  useGetTags,
} from "@/hooks/useGetSchedule";
import { useDragScroll } from "@/hooks/useDragScroll";
import { useScrollRestoration } from "@/hooks/useScrollRestoration";
import { getAnimeTags, hasAllTags } from "@/lib/animeTags";
import { getTitle } from "@/lib/utils";
import { useUserStore } from "@/hooks/useUserStore";
import { scheduleRoute } from "@/routes/nav";
import { AnimeInfo, Season } from "@/services/anime/types";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const SEASON_ORDER: Season[] = ["winter", "spring", "summer", "fall"];

const NO_TAGS: string[] = [];

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const DayRow = ({
  day,
  animeList,
  isLoading,
  isFetchingMore,
  preferredTitleType,
}: {
  day: string;
  animeList: AnimeInfo[];
  isLoading: boolean;
  isFetchingMore: boolean;
  preferredTitleType?: string;
}) => {
  const dragRef = useDragScroll();
  useScrollRestoration(dragRef, day, !isLoading);

  return (
    <div>
      <h2 className="text-lg font-semibold mb-3">{day}</h2>
      <div className="relative isolate">
        <ScrollArea ref={dragRef}>
          <div className="flex gap-5 pb-3">
            {isLoading
              ? Array.from({ length: 6 }).map((_, i) => <AnimeCard key={i} />)
              : animeList.map((anime) => (
                  <AnimeCard
                    key={anime.malId}
                    title={getTitle(anime, { type: preferredTitleType })}
                    imageUrl={anime.imageUrl}
                    malId={anime.malId}
                    info={anime}
                    hideDay
                  />
                ))}
            {isFetchingMore &&
              Array.from({ length: 3 }).map((_, i) => <AnimeCard key={i} />)}
          </div>
          <ScrollBar orientation="horizontal" className="hidden" />
        </ScrollArea>
        {/* Leaves out the bottom padding of the list */}
        <ScrollChevrons scrollRef={dragRef} className="bottom-3" />
      </div>
    </div>
  );
};

const SchedulePage = () => {
  const navigate = scheduleRoute.useNavigate();
  const searchParams = scheduleRoute.useSearch();
  const { userStore, offlineMode } = useUserStore();
  const year = searchParams.year;
  const season = searchParams.season as Season | undefined;
  const selectedTags = searchParams.tags ?? NO_TAGS;

  const { schedule, isLoading, isFetching, isFetchingMore, error, retry } =
    useGetSchedule(year, season);
  const { data: seasonsData } = useGetSeasonsList();
  const { data: tagsData } = useGetTags();

  const scrollRef = useRef<HTMLDivElement>(null);
  useScrollRestoration(scrollRef, "schedule", !isLoading);

  const seasonsByYear = useMemo(() => {
    const map = new Map<number, Season[]>();
    for (const entry of seasonsData ?? []) {
      map.set(
        entry.year,
        [...entry.seasons].sort(
          (a, b) => SEASON_ORDER.indexOf(a) - SEASON_ORDER.indexOf(b),
        ),
      );
    }
    return map;
  }, [seasonsData]);

  const { minYear, maxYear } = useMemo(() => {
    const years = (seasonsData ?? []).map((entry) => entry.year);
    return {
      minYear: years.length > 0 ? Math.min(...years) : undefined,
      maxYear: years.length > 0 ? Math.max(...years) : undefined,
    };
  }, [seasonsData]);

  const selected = useMemo(
    () => (year && season ? { year, season } : getCurrentSeason()),
    [year, season],
  );

  const availableSeasons = seasonsByYear.get(selected.year) ?? SEASON_ORDER;

  const [yearInput, setYearInput] = useState(String(selected.year));

  useEffect(() => {
    setYearInput(String(selected.year));
  }, [selected.year]);

  const applySelection = useCallback(
    (newYear: number, newSeason: Season) => {
      const seasons = seasonsByYear.get(newYear);
      const validSeason =
        seasons && !seasons.includes(newSeason)
          ? seasons[seasons.length - 1]
          : newSeason;

      const current = getCurrentSeason();
      const isCurrent =
        newYear === current.year && validSeason === current.season;

      void navigate({
        search: ({ tags }) =>
          isCurrent ? { tags } : { year: newYear, season: validSeason, tags },
        replace: true,
      });
    },
    [navigate, seasonsByYear],
  );

  const handleYearChange = useCallback(
    (value: string) => {
      setYearInput(value);
      const parsed = parseInt(value, 10);
      if (
        isNaN(parsed) ||
        (minYear !== undefined && parsed < minYear) ||
        (maxYear !== undefined && parsed > maxYear)
      ) {
        return;
      }
      applySelection(parsed, selected.season);
    },
    [applySelection, selected.season, minYear, maxYear],
  );

  const handleSeasonChange = useCallback(
    (value: string) => {
      applySelection(selected.year, value as Season);
    },
    [applySelection, selected.year],
  );

  const handleTagsChange = useCallback(
    (tags: string[]) => {
      void navigate({
        search: (prev) => ({
          ...prev,
          tags: tags.length > 0 ? tags : undefined,
        }),
        replace: true,
      });
    },
    [navigate],
  );

  // The tags of the shown anime are included, so there is something to pick
  // from even when the whole list could not be loaded
  const availableTags = useMemo(() => {
    const scheduleTags = [...schedule.values()].flat().flatMap(getAnimeTags);
    return [...new Set([...(tagsData ?? []), ...scheduleTags])].sort((a, b) =>
      a.localeCompare(b, "en"),
    );
  }, [tagsData, schedule]);

  const filteredSchedule = useMemo(
    () =>
      new Map(
        DAYS_OF_WEEK.map((day) => [
          day,
          (schedule.get(day) ?? []).filter(
            (anime, index, self) =>
              index === self.findIndex((a) => a.malId === anime.malId) &&
              hasAllTags(anime, selectedTags),
          ),
        ]),
      ),
    [schedule, selectedTags],
  );

  const hasSchedule = DAYS_OF_WEEK.some(
    (day) => (schedule.get(day)?.length ?? 0) > 0,
  );

  const hasMatches = DAYS_OF_WEEK.some(
    (day) => (filteredSchedule.get(day)?.length ?? 0) > 0,
  );

  if (error) {
    return <ErrorEmpty error={error} onRetry={retry} isRetrying={isFetching} />;
  }

  if (offlineMode && !isLoading && !hasSchedule) {
    return (
      <Empty className="flex-1">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <WifiOff className="size-8" />
          </EmptyMedia>
          <EmptyTitle>Nothing cached for this season</EmptyTitle>
          <EmptyDescription>
            Offline mode only shows seasons that were loaded while online. Turn
            offline mode off in the settings to fetch this one.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="flex flex-col p-5 overflow-hidden">
      <div className="flex flex-row justify-end gap-2 mb-5">
        <TagFilter
          tags={availableTags}
          selected={selectedTags}
          onChange={handleTagsChange}
        />
        <Input
          type="number"
          className="w-24"
          value={yearInput}
          min={minYear}
          max={maxYear}
          onChange={(e) => handleYearChange(e.target.value)}
          onBlur={() => setYearInput(String(selected.year))}
        />
        <Select value={selected.season} onValueChange={handleSeasonChange}>
          <SelectTrigger className="w-32">
            <SelectValue placeholder="Select season" />
          </SelectTrigger>
          <SelectContent>
            {availableSeasons.map((s) => (
              <SelectItem key={s} value={s}>
                {capitalize(s)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {!isLoading && hasSchedule && !hasMatches && (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchX className="size-8" />
            </EmptyMedia>
            <EmptyTitle>No anime with these tags</EmptyTitle>
            <EmptyDescription>
              Nothing in this season has all of the selected tags. Try removing
              some of them.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      <ScrollArea
        ref={scrollRef}
        className="flex-1 [&>[data-radix-scroll-area-viewport]>div]:block!"
      >
        <div className="space-y-6">
          {DAYS_OF_WEEK.map((day) => {
            const animeList = filteredSchedule.get(day) ?? [];

            if (!isLoading && !isFetchingMore && animeList.length === 0)
              return null;

            return (
              <DayRow
                key={day}
                day={day}
                animeList={animeList}
                isLoading={isLoading}
                isFetchingMore={isFetchingMore}
                preferredTitleType={userStore?.preferredTitleType}
              />
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
};

export default SchedulePage;
