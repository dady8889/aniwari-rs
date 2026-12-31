import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetAnime } from "@/hooks/useGetAnime";
import { useGetEpisodes } from "@/hooks/useGetEpisodes";
import { usePreferredTitle } from "@/hooks/usePreferredTitle";
import { useScheduleTimeZone } from "@/hooks/useScheduleTimeZone";
import { getAnimeTags, MAX_DETAIL_TAGS } from "@/lib/animeTags";
import { getBroadcastDay } from "@/lib/broadcast";
import { cn, toWatchlistEntry } from "@/lib/utils";
import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { AnimeInfo, EpisodeInfo } from "@/services/anime/types";
import { OpenFolderNavButton } from "@/components/nav/openFolderNavButton";
import { ReturnNavButton } from "@/components/nav/returnNavButton";
import { ScrollPage } from "@/components/page";
import { infoRowClassName, Section } from "@/components/section";
import { useCardSize } from "@/components/animeCard";
import { CachedImage } from "@/components/cachedImage";
import { RemoveNavButton } from "@/components/nav/removeNavButton";
import { AddNavButton } from "@/components/nav/addNavButton";
import { LinkNavButton } from "@/components/nav/linkNavButton";
import { ErrorEmpty } from "@/components/errorEmpty";
import { animeDetailRoute } from "@/routes/anime";
import { useAnimeStore } from "@/hooks/useAnimeStore";
import { useWatchedCount } from "@/hooks/useWatchedCount";
import { OfflineError } from "@/lib/offline";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

interface EpisodeRow {
  number: number;
  title: string;
  date: Date | null;
  /** True when `date` is an extrapolated airing prediction, not a real date. */
  predicted: boolean;
  filler: boolean;
  recap: boolean;
}

const parseDate = (value: string | null | undefined): Date | null => {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const formatDate = (date: Date | null) =>
  date
    ? date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "—";

/**
 * Combines the episodes returned by the metadata provider with predicted air
 * dates for episodes that have not aired yet. Predictions extrapolate from the
 * most recent known air date (or the series start date) using the typical
 * interval between known episodes, falling back to a weekly cadence.
 */
const buildEpisodeRows = (
  anime: AnimeInfo | undefined,
  episodes: EpisodeInfo[],
): EpisodeRow[] => {
  const listed = episodes.map((episode) => ({
    number: episode.number,
    title: episode.title,
    date: parseDate(episode.aired),
    filler: episode.filler,
    recap: episode.recap,
  }));

  const known = listed
    .filter((episode) => episode.date)
    .sort((a, b) => a.number - b.number) as {
    number: number;
    title: string;
    date: Date;
  }[];

  // Estimate the per-episode interval from the gaps between known air dates.
  let interval = WEEK_MS;
  if (known.length >= 2) {
    const diffs: number[] = [];
    for (let i = 1; i < known.length; i++) {
      const span = known[i].number - known[i - 1].number;
      const gap = known[i].date.getTime() - known[i - 1].date.getTime();
      if (span > 0 && gap > 0) {
        diffs.push(gap / span);
      }
    }
    if (diffs.length) {
      diffs.sort((a, b) => a - b);
      interval = diffs[Math.floor(diffs.length / 2)];
    }
  }

  // Anchor predictions on the last known episode, else the series start date.
  const anchor = known.length
    ? {
        number: known[known.length - 1].number,
        date: known[known.length - 1].date,
      }
    : anime?.airedFrom
      ? (() => {
          const from = parseDate(anime.airedFrom);
          return from ? { number: 1, date: from } : null;
        })()
      : null;

  const predict = (n: number): Date | null =>
    anchor
      ? new Date(anchor.date.getTime() + interval * (n - anchor.number))
      : null;

  const totalEpisodes =
    anime?.episodes && anime.episodes > listed.length
      ? anime.episodes
      : listed.length;

  const byNumber = new Map(listed.map((episode) => [episode.number, episode]));
  const rows: EpisodeRow[] = [];
  for (let n = 1; n <= totalEpisodes; n++) {
    const existing = byNumber.get(n);
    if (existing?.date) {
      rows.push({
        number: n,
        title: existing.title,
        date: existing.date,
        predicted: false,
        filler: existing.filler,
        recap: existing.recap,
      });
    } else {
      rows.push({
        number: n,
        title: existing?.title ?? "",
        date: predict(n),
        predicted: true,
        filler: existing?.filler ?? false,
        recap: existing?.recap ?? false,
      });
    }
  }
  return rows;
};

const AnimeDetailPage = () => {
  const cardSize = useCardSize();
  const storeService = useInjection(TOKENS.storeService);
  const { animeId } = animeDetailRoute.useParams();
  const { anime, error, isFetching, offlineCacheMiss, retry } =
    useGetAnime(animeId);
  // cached data is shown while it is being refreshed
  const isLoading = isFetching && !anime;
  const { animeStore, isLoaded: isStoreLoaded } = useAnimeStore(animeId);
  const { watchedCount } = useWatchedCount(animeId);
  const { preferredTitle } = usePreferredTitle(anime);
  const timeZone = useScheduleTimeZone();
  const {
    itemList: episodes,
    isFetching: isFetchingEpisodes,
    hasNextPage: hasMoreEpisodes,
    fetchNextPage: fetchMoreEpisodes,
    error: episodesError,
    retry: retryEpisodes,
  } = useGetEpisodes(animeId);
  const episodeRows = useMemo(
    () => buildEpisodeRows(anime, episodes),
    [anime, episodes],
  );
  // set once the user adds or removes the anime here
  const [addedByUser, setAddedByUser] = useState<boolean>();
  const alreadyAdded = addedByUser ?? !!animeStore;

  const handleAddToList = useCallback(async () => {
    if (!anime) {
      return;
    }
    await storeService.addAnimeToList(toWatchlistEntry(anime));
    setAddedByUser(true);
  }, [anime]);

  const handleRemoveFromList = useCallback(async () => {
    if (!anime) {
      return;
    }
    await storeService.removeAnimeFromList(anime.malId);
    setAddedByUser(false);
  }, [anime]);

  useEffect(() => {
    // a failed page is only requested again by the user, otherwise it would be
    // requested over and over
    if (hasMoreEpisodes && !isFetchingEpisodes && !episodesError) {
      void fetchMoreEpisodes();
    }
  }, [hasMoreEpisodes, isFetchingEpisodes, episodesError, fetchMoreEpisodes]);

  // offline mode has no way to fetch an anime that was never cached
  const offlineError = offlineCacheMiss
    ? new OfflineError("This anime")
    : undefined;

  return error || offlineError ? (
    <ErrorEmpty
      error={error ?? offlineError}
      onRetry={error ? retry : undefined}
      isRetrying={isFetching}
    />
  ) : (
    <ScrollPage
      className="max-w-4xl"
      nav={
        // The buttons depend on whether the anime is in the watchlist
        isStoreLoaded && (
          <>
            <ReturnNavButton />
            {alreadyAdded ? (
              <RemoveNavButton onClick={handleRemoveFromList} />
            ) : (
              <AddNavButton onClick={handleAddToList} />
            )}
            {alreadyAdded && <OpenFolderNavButton animeId={animeId} />}
            <LinkNavButton link={anime?.url ?? ""} />
          </>
        )
      }
    >
      <div className="flex flex-col gap-5">
        {isLoading ? (
          <Skeleton className="w-3/4 h-9" />
        ) : preferredTitle === undefined ? (
          // keeps the place of the title until the preference is read
          <p className="text-3xl font-bold">&nbsp;</p>
        ) : (
          <h1 className="animate-appear text-3xl font-bold">
            {preferredTitle}
          </h1>
        )}
        <Separator orientation="horizontal" />

        <div className="flex gap-8">
          <div className="flex min-w-0 flex-1 flex-col gap-5">
            <div className="flex flex-wrap gap-2">
              {isLoading ? (
                <>
                  <Skeleton className="h-6 w-16" />
                  <Skeleton className="h-6 w-16" />
                  <Skeleton className="h-6 w-16" />
                </>
              ) : (
                anime &&
                getAnimeTags(anime)
                  .slice(0, MAX_DETAIL_TAGS)
                  .map((tag) => (
                    <Badge key={tag} className="animate-appear">
                      {tag}
                    </Badge>
                  ))
              )}
            </div>

            {isLoading ? (
              <div className="grid grid-flow-row grid-cols-[auto_1fr] gap-x-5 gap-y-1">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-5 w-16" />
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-5 w-20" />
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-5 w-28" />
              </div>
            ) : (
              anime && (
                <div className="animate-appear grid grid-flow-row grid-cols-[auto_1fr] gap-x-5 gap-y-1 text-sm">
                  <p className="text-muted-foreground">Episodes</p>
                  <p>
                    {watchedCount} watched /{" "}
                    {anime.episodes != null ? anime.episodes : "?"} total
                  </p>
                  <p className="text-muted-foreground">Season</p>
                  <p>
                    {anime.season
                      ? `${anime.season.charAt(0).toUpperCase()}${anime.season.slice(1)} ${anime.year}`
                      : anime.year
                        ? String(anime.year)
                        : "—"}
                  </p>
                  <p className="text-muted-foreground">Broadcast</p>
                  <p>{getBroadcastDay(anime, timeZone) ?? "—"}</p>
                </div>
              )
            )}

            {isLoading ? (
              <Skeleton className="h-75 w-full" />
            ) : (
              <p className="animate-appear">{anime?.synopsis}</p>
            )}
          </div>

          {isLoading ? (
            <Skeleton className="rounded-xl" style={cardSize} />
          ) : (
            anime && (
              <CachedImage
                className="rounded-xl"
                style={cardSize}
                url={anime.imageUrl}
              />
            )
          )}
        </div>
      </div>

      {anime && anime.titles.length > 0 && (
        <Section title="Alternative names">
          {anime.titles.map((title) => (
            <div
              key={title.type + title.title}
              className={cn(infoRowClassName, "animate-appear flex gap-5")}
            >
              <p className="w-20 shrink-0 text-muted-foreground">
                {title.type}
              </p>
              <p>{title.title}</p>
            </div>
          ))}
        </Section>
      )}

      <Section title="Episodes">
        {episodesError ? (
          <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-muted-foreground">
            Episode list is unavailable.
            <Button
              variant="outline"
              size="sm"
              onClick={retryEpisodes}
              disabled={isFetchingEpisodes}
            >
              {isFetchingEpisodes ? "Retrying..." : "Retry"}
            </Button>
          </div>
        ) : episodeRows.length === 0 && !isFetchingEpisodes ? (
          <p className={cn(infoRowClassName, "text-muted-foreground")}>
            No episodes listed yet.
          </p>
        ) : (
          <>
            {episodeRows.length > 0 && (
              <div
                className={cn(
                  infoRowClassName,
                  "flex gap-5 font-medium text-muted-foreground",
                )}
              >
                <p className="w-8 shrink-0">#</p>
                <p className="flex-1">Title</p>
                <p>Air date</p>
              </div>
            )}
            {episodeRows.map((row) => (
              <div
                key={row.number}
                className={cn(infoRowClassName, "animate-appear flex gap-5")}
              >
                <p className="w-8 shrink-0 text-muted-foreground tabular-nums">
                  {row.number}
                </p>
                <p className="flex min-w-0 flex-1 items-center gap-2">
                  <span className={row.title ? "" : "text-muted-foreground"}>
                    {row.title || (row.predicted ? "Not disclosed" : "—")}
                  </span>
                  {row.filler && <Badge variant="secondary">Filler</Badge>}
                  {row.recap && <Badge variant="secondary">Recap</Badge>}
                </p>
                <p
                  className={cn(
                    "tabular-nums whitespace-nowrap text-right",
                    row.predicted && "italic text-muted-foreground",
                  )}
                >
                  {row.predicted && row.date ? "~ " : ""}
                  {formatDate(row.date)}
                </p>
              </div>
            ))}
            {isFetchingEpisodes &&
              (episodeRows.length === 0 || hasMoreEpisodes) &&
              Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className={infoRowClassName}>
                  <Skeleton className="h-5 w-full" />
                </div>
              ))}
          </>
        )}
      </Section>
    </ScrollPage>
  );
};

export default AnimeDetailPage;
