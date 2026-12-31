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
import { toWatchlistEntry } from "@/lib/utils";
import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { AnimeInfo, EpisodeInfo } from "@/services/anime/types";
import { OpenFolderNavButton } from "@/components/nav/openFolderNavButton";
import { ReturnNavButton } from "@/components/nav/returnNavButton";
import { FloatingNav } from "@/components/nav/floatingNav";
import { useCardSize } from "@/components/animeCard";
import { CachedImage } from "@/components/cachedImage";
import { RemoveNavButton } from "@/components/nav/removeNavButton";
import { AddNavButton } from "@/components/nav/addNavButton";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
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
    ? { number: known[known.length - 1].number, date: known[known.length - 1].date }
    : anime?.airedFrom
      ? (() => {
          const from = parseDate(anime.airedFrom);
          return from ? { number: 1, date: from } : null;
        })()
      : null;

  const predict = (n: number): Date | null =>
    anchor ? new Date(anchor.date.getTime() + interval * (n - anchor.number)) : null;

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
    <ScrollArea className="pl-26 overflow-hidden">
      {/* The buttons depend on whether the anime is in the watchlist */}
      {isStoreLoaded && (
        <FloatingNav>
          <ReturnNavButton />
          {alreadyAdded ? (
            <RemoveNavButton onClick={handleRemoveFromList} />
          ) : (
            <AddNavButton onClick={handleAddToList} />
          )}
          {alreadyAdded && <OpenFolderNavButton animeId={animeId} />}
          <LinkNavButton link={anime?.url ?? ""} />
        </FloatingNav>
      )}

      {/* Spacer */}
      <div className="h-[20vh]" />

      <div className="grid grid-flow-row grid-cols-[minmax(auto,600px)_auto] gap-5 mr-5 self-center justify-self-center">
        <div className="col-span-2">
          {isLoading ? (
            <Skeleton className="w-3/4 h-10 m-5" />
          ) : preferredTitle === undefined ? (
            // keeps the place of the title until the preference is read
            <p className="text-3xl align-baseline m-5">&nbsp;</p>
          ) : (
            <p className="animate-appear text-shadow-sm shadow-secondary text-3xl align-baseline m-5">
              {preferredTitle}
            </p>
          )}
          <Separator orientation="horizontal" />
        </div>

        <div className="flex flex-col gap-5 ms-5">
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
            <>
              <Skeleton className="h-75 w-full" />
              <Skeleton className="h-32 w-1/2" />
            </>
          ) : (
            <div className="animate-appear flex flex-col gap-5">
              <p className="text-ellipsis text-balance">
                {anime && anime.synopsis}
              </p>
              <h2 className="text-xl text-left">Alternative names</h2>
              <div className="grid grid-flow-row grid-cols-[auto_1fr] gap-x-5">
                {anime &&
                  anime.titles.map((title) => (
                    <React.Fragment key={title.type + title.title}>
                      <p>{title.type}</p>
                      <p>{title.title}</p>
                    </React.Fragment>
                  ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex">
          {isLoading ? (
            <Skeleton style={cardSize} />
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

        <div className="col-span-2 flex flex-col gap-3 mt-8 ms-5 me-5">
          <h2 className="text-xl text-left">Episodes</h2>
          <Separator orientation="horizontal" />

          {episodesError ? (
            <div className="flex items-center gap-3 text-sm text-muted-foreground">
              Episode list is unavailable.
              <Button
                className="cursor-pointer"
                variant="outline"
                size="sm"
                onClick={retryEpisodes}
                disabled={isFetchingEpisodes}
              >
                {isFetchingEpisodes ? "Retrying..." : "Retry"}
              </Button>
            </div>
          ) : episodeRows.length === 0 && isFetchingEpisodes ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : episodeRows.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No episodes listed yet.
            </p>
          ) : (
            <>
              <div className="animate-appear grid grid-cols-[auto_1fr_auto] gap-x-5 gap-y-1 text-sm mb-10">
                <p className="text-muted-foreground font-medium">#</p>
                <p className="text-muted-foreground font-medium">Title</p>
                <p className="text-muted-foreground font-medium text-right">
                  Air date
                </p>
                {episodeRows.map((row) => (
                  <React.Fragment key={row.number}>
                    <p className="text-muted-foreground tabular-nums">
                      {row.number}
                    </p>
                    <p className="flex items-center gap-2">
                      <span className={row.title ? "" : "text-muted-foreground"}>
                        {row.title ||
                          (row.predicted ? "Not disclosed" : "—")}
                      </span>
                      {row.filler && <Badge variant="secondary">Filler</Badge>}
                      {row.recap && <Badge variant="secondary">Recap</Badge>}
                    </p>
                    <p
                      className={`tabular-nums whitespace-nowrap text-right ${
                        row.predicted ? "italic text-muted-foreground" : ""
                      }`}
                    >
                      {row.predicted && row.date ? "~ " : ""}
                      {formatDate(row.date)}
                    </p>
                  </React.Fragment>
                ))}
              </div>

              {isFetchingEpisodes && hasMoreEpisodes && (
                <div className="flex flex-col gap-2">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <ScrollBar orientation="vertical" />
    </ScrollArea>
  );
};

export default AnimeDetailPage;
