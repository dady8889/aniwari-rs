import { AnimeCard } from "@/components/animeCard";
import { ErrorEmpty } from "@/components/errorEmpty";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import {
  DAYS_OF_WEEK,
  getCurrentSeason,
  useGetSchedule,
  useGetSeasonsList,
} from "@/hooks/useGetSchedule";
import { useDragScroll } from "@/hooks/useDragScroll";
import { getTitle } from "@/lib/utils";
import { useUserStore } from "@/hooks/useUserStore";
import { scheduleRoute } from "@/routes/nav";
import { Anime, AnimeSeason, SeasonsListData } from "@tutkli/jikan-ts";
import { useCallback, useMemo } from "react";

const SEASON_ORDER: AnimeSeason[] = ["winter", "spring", "summer", "fall"];

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function buildSeasonOptions(entries: SeasonsListData[]) {
  return [...entries]
    .sort((a, b) => b.year - a.year)
    .flatMap((entry) =>
      [...entry.seasons]
        .sort((a, b) => SEASON_ORDER.indexOf(b) - SEASON_ORDER.indexOf(a))
        .map((s) => ({
          label: `${capitalize(s)} ${entry.year}`,
          value: `${entry.year}-${s}`,
        })),
    );
}

function parseSeasonValue(value: string): {
  year: number;
  season: AnimeSeason;
} {
  const [yearStr, seasonStr] = value.split("-");
  return { year: parseInt(yearStr, 10), season: seasonStr as AnimeSeason };
}

const DayRow = ({
  day,
  animeList,
  isLoading,
  isFetchingMore,
  preferredTitleType,
}: {
  day: string;
  animeList: Anime[];
  isLoading: boolean;
  isFetchingMore: boolean;
  preferredTitleType?: string;
}) => {
  const dragRef = useDragScroll();

  return (
    <div>
      <h2 className="text-lg font-semibold mb-3">{day}</h2>
      <ScrollArea ref={dragRef}>
        <div className="flex gap-5 pb-3">
          {isLoading
            ? Array.from({ length: 6 }).map((_, i) => <AnimeCard key={i} />)
            : animeList.map((anime) => (
                <AnimeCard
                  key={anime.mal_id}
                  title={getTitle(anime, { type: preferredTitleType })}
                  imageUrl={anime.images.jpg.image_url}
                  malId={anime.mal_id}
                />
              ))}
          {isFetchingMore &&
            Array.from({ length: 3 }).map((_, i) => <AnimeCard key={i} />)}
        </div>
        <ScrollBar orientation="horizontal" className="hidden" />
      </ScrollArea>
    </div>
  );
};

const SchedulePage = () => {
  const navigate = scheduleRoute.useNavigate();
  const searchParams = scheduleRoute.useSearch();
  const { userStore } = useUserStore();
  const year = searchParams.year;
  const season = searchParams.season as AnimeSeason | undefined;

  const { schedule, isLoading, isFetchingMore, error } = useGetSchedule(
    year,
    season,
  );
  const { data: seasonsData } = useGetSeasonsList();

  const seasonOptions = useMemo(
    () => (seasonsData?.data ? buildSeasonOptions(seasonsData.data) : []),
    [seasonsData],
  );

  const currentSeasonValue = useMemo(() => {
    const { year: cy, season: cs } = getCurrentSeason();
    return `${cy}-${cs}`;
  }, []);

  const selectedValue =
    year && season ? `${year}-${season}` : currentSeasonValue;

  const handleSeasonChange = useCallback(
    (value: string) => {
      const selected = parseSeasonValue(value);
      const current = getCurrentSeason();
      const isCurrent =
        selected.year === current.year && selected.season === current.season;

      void navigate({
        search: () => (isCurrent ? {} : selected),
        replace: true,
      });
    },
    [navigate],
  );

  if (error) return <ErrorEmpty error={error} />;

  return (
    <div className="flex flex-col p-5 overflow-hidden">
      <div className="flex flex-row justify-end">
        <Select value={selectedValue} onValueChange={handleSeasonChange}>
          <SelectTrigger className="w-48 mb-5">
            <SelectValue placeholder="Select season" />
          </SelectTrigger>
          <SelectContent>
            {seasonOptions.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ScrollArea className="flex-1 [&>[data-radix-scroll-area-viewport]>div]:block!">
        <div className="space-y-6">
          {DAYS_OF_WEEK.map((day) => {
            const animeList =
              schedule
                .get(day)
                ?.filter(
                  (anime, index, self) =>
                    index === self.findIndex((a) => a.mal_id === anime.mal_id),
                ) ?? [];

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
