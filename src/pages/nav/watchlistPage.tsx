import { AnimeCard } from "@/components/animeCard";
import { useTvMode } from "@/contexts/tvModeContext";
import { Page } from "@/components/page";
import { VirtualizedGrid } from "@/components/virtualizedGrid";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { getStoredTitle } from "@/lib/utils";
import {
  getCompletedIds,
  getVisibility,
  isHidden,
  matchesFilter,
  type WatchlistFilter,
} from "@/lib/watchlistFilter";
import { TOKENS } from "@/services/tokens";
import { AnimeListStore, AnimeSettingStore, EpisodeStore } from "@/services/storeService";
import { useUserStore } from "@/hooks/useUserStore";
import { useTorrentStatus } from "@/hooks/useTorrentStatus";
import { useInjection } from "brandi-react";
import { useQueries } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Coffee, EyeOff } from "lucide-react";
import type { AnimeInfo } from "@/services/anime/types";
import { watchlistRoute } from "@/routes/nav";
import type { WatchlistSearch } from "@/routes/schema";

type SortBy = NonNullable<WatchlistSearch["sortBy"]>;

const SORT_OPTIONS: { value: SortBy; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "watched", label: "Episodes Watched" },
  { value: "missing", label: "Episodes Missing" },
  { value: "released", label: "Time Released" },
];

const FILTER_OPTIONS: { value: WatchlistFilter; label: string }[] = [
  { value: "visible", label: "No filter" },
  { value: "completed", label: "Completed" },
  { value: "hidden", label: "Hidden" },
];

const EMPTY_FILTER: Record<
  WatchlistFilter,
  { title: string; description: string }
> = {
  visible: {
    title: "All your anime are hidden",
    description:
      "Completed anime are hidden automatically. Switch to Hidden to find them.",
  },
  completed: {
    title: "No completed anime",
    description: "Anime show up here once you have watched every episode.",
  },
  hidden: {
    title: "No hidden anime",
    description:
      "Anime are hidden once you complete them, or when you hide them yourself.",
  },
};

const WatchlistPage = () => {
  const { cardHeight, cardWidth } = useTvMode();
  const storeService = useInjection(TOKENS.storeService);
  const animeService = useInjection(TOKENS.animeService);
  const cacheService = useInjection(TOKENS.cacheService);
  const { userStore, isLoaded, offlineMode } = useUserStore();
  const { torrentStatus } = useTorrentStatus();
  const [animeList, setAnimeList] = useState<AnimeListStore[]>([]);
  const [isListLoaded, setIsListLoaded] = useState(false);
  const [allEpisodes, setAllEpisodes] = useState<EpisodeStore[]>([]);
  const [settingsList, setSettingsList] = useState<AnimeSettingStore[]>([]);
  // The sorting and the filter live in the URL, so they survive navigating back to
  // the page
  const navigate = watchlistRoute.useNavigate();
  const {
    sortBy = "name",
    sortOrder = "asc",
    filter = "visible",
  } = watchlistRoute.useSearch();

  useEffect(() => {
    void Promise.all([
      storeService.getAnimeList(),
      storeService.getAnimeSettingsList(),
      storeService.getEpisodeList(),
    ]).then(([list, settings, episodes]) => {
      setAnimeList(list);
      setSettingsList(settings);
      setAllEpisodes(episodes);
      setIsListLoaded(true);
    });
  }, [storeService]);

  const provider = userStore?.apiProvider ?? "jikan";

  const animeMetaQueries = useQueries({
    queries: animeList.map((a) => ({
      queryKey: ["anime", provider, a.malId],
      queryFn: () => {
        const key = ["anime", provider, a.malId];
        // offline mode only shows what was cached while online
        if (offlineMode) {
          return cacheService.get<AnimeInfo>(key) ?? null;
        }
        return cacheService.fetch(key, () =>
          animeService.getAnimeById(a.malId),
        );
      },
      // until fresh data arrives, so that completed anime do not show up first
      // and disappear again
      placeholderData: () =>
        cacheService.get<AnimeInfo>(["anime", provider, a.malId]),
      enabled: isLoaded,
      staleTime: 5 * 60 * 1000,
    })),
  });

  const fetchedVariants = useMemo(() => {
    const map = new Map<number, Record<string, string>>();
    for (const q of animeMetaQueries) {
      if (q.data) {
        const { malId, titles } = q.data;
        map.set(
          malId,
          Object.fromEntries(titles.map((t) => [t.type, t.title])),
        );
      }
    }
    return map;
  }, [animeMetaQueries]);

  const animeMetaMap = useMemo(() => {
    const map = new Map<number, AnimeInfo>();
    for (const q of animeMetaQueries) {
      if (q.data) {
        map.set(q.data.malId, q.data);
      }
    }
    return map;
  }, [animeMetaQueries]);

  const watchedCountMap = useMemo(() => {
    const map = new Map<number, number>();
    for (const episode of allEpisodes) {
      if (episode.whenFinished) {
        map.set(episode.malId, (map.get(episode.malId) ?? 0) + 1);
      }
    }
    return map;
  }, [allEpisodes]);

  const animeProgressMap = useMemo(() => {
    const map = new Map<number, { progress: number; paused: boolean }>();
    if (torrentStatus.length === 0) return map;

    const downloadingByAnime = new Map<number, { infoHash: string }[]>();
    for (const ep of allEpisodes) {
      if (ep.state === "downloading" && ep.torrentInfo?.infoHash) {
        const list = downloadingByAnime.get(ep.malId) ?? [];
        list.push({ infoHash: ep.torrentInfo.infoHash });
        downloadingByAnime.set(ep.malId, list);
      }
    }

    for (const [malId, eps] of downloadingByAnime) {
      const uniqueHashes = [...new Set(eps.map(e => e.infoHash))];
      // allEpisodes is a snapshot from mount time, so an episode may still be
      // marked "downloading" after its torrent completed; trust the live
      // torrent state to decide whether the download is still running
      const torrents = uniqueHashes.flatMap(hash => {
        const torrent = torrentStatus.find(t => t.info_hash === hash);
        return torrent &&
          torrent.state !== "finished" &&
          torrent.state !== "seeding"
          ? [torrent]
          : [];
      });
      if (torrents.length > 0) {
        map.set(malId, {
          progress:
            torrents.reduce((sum, t) => sum + t.progress, 0) / torrents.length,
          paused: torrents.every((t) => t.paused),
        });
      }
    }

    return map;
  }, [allEpisodes, torrentStatus]);

  const getDisplayTitle = useCallback(
    (anime: AnimeListStore): string => {
      const setting = settingsList.find((s) => s.malId === anime.malId);
      const titleVariants =
        anime.titleVariants ?? fetchedVariants.get(anime.malId);
      return getStoredTitle(
        { ...anime, titleVariants },
        setting,
        userStore?.preferredTitleType,
      );
    },
    [settingsList, userStore, fetchedVariants],
  );

  const handleDelete = useCallback(
    async (malId: number) => {
      await storeService.removeAnimeFromList(malId);
      setAnimeList((prev) => prev.filter((a) => a.malId !== malId));
    },
    [storeService],
  );

  const sortedAnimeList = useMemo(() => {
    const list = [...animeList];
    const dir = sortOrder === "asc" ? 1 : -1;

    switch (sortBy) {
      case "name":
        return list.sort(
          (a, b) => getDisplayTitle(a).localeCompare(getDisplayTitle(b)) * dir,
        );
      case "watched":
        return list.sort(
          (a, b) =>
            ((watchedCountMap.get(a.malId) ?? 0) -
              (watchedCountMap.get(b.malId) ?? 0)) *
            dir,
        );
      case "missing": {
        const getMissing = (anime: AnimeListStore) => {
          const total = animeMetaMap.get(anime.malId)?.episodes ?? 0;
          const watched = watchedCountMap.get(anime.malId) ?? 0;
          return Math.max(0, total - watched);
        };
        return list.sort((a, b) => (getMissing(a) - getMissing(b)) * dir);
      }
      case "released": {
        const getTime = (anime: AnimeListStore) => {
          const from = animeMetaMap.get(anime.malId)?.airedFrom;
          return from ? new Date(from).getTime() : 0;
        };
        return list.sort((a, b) => (getTime(a) - getTime(b)) * dir);
      }
      default:
        return list;
    }
  }, [animeList, sortBy, sortOrder, getDisplayTitle, watchedCountMap, animeMetaMap]);

  const episodeCountOverrides = useMemo(
    () => new Map(settingsList.map((s) => [s.malId, s.episodeCountOverride])),
    [settingsList],
  );

  const completedIds = useMemo(
    () =>
      getCompletedIds(
        animeList,
        settingsList,
        allEpisodes,
        (malId) => animeMetaMap.get(malId)?.episodes,
      ),
    [animeList, settingsList, allEpisodes, animeMetaMap],
  );

  const shownAnimeList = useMemo(
    () =>
      sortedAnimeList.filter((anime) =>
        matchesFilter(anime, completedIds.has(anime.malId), filter),
      ),
    [sortedAnimeList, completedIds, filter],
  );

  const handleToggleHidden = useCallback(
    async (malId: number) => {
      const anime = animeList.find((a) => a.malId === malId);
      if (!anime) return;

      const completed = completedIds.has(malId);
      const visibility = getVisibility(!isHidden(anime, completed), completed);
      await storeService.setAnimeVisibility(malId, visibility);
      setAnimeList((prev) =>
        prev.map((a) => (a.malId === malId ? { ...a, visibility } : a)),
      );
    },
    [animeList, completedIds, storeService],
  );

  const updateSearch = useCallback(
    (search: WatchlistSearch) => {
      void navigate({
        search: (prev) => ({ ...prev, ...search }),
        replace: true,
      });
    },
    [navigate],
  );

  // The list is read within a few frames, the page would only blink if it said
  // that the watchlist is empty in the meantime
  if (!isListLoaded) {
    return null;
  }

  return (
    <>
      {animeList.length === 0 ? (
        <Empty className="flex-1">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Coffee className="size-8" />
            </EmptyMedia>
            <EmptyTitle>Your watchlist is empty</EmptyTitle>
            <EmptyDescription>
              Head over to the Browse page to find and add anime to your
              watchlist.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <Page>
          <div className="flex justify-end items-center gap-2">
            <Select
              value={filter}
              onValueChange={(v) =>
                updateSearch({ filter: v as WatchlistFilter })
              }
            >
              <SelectTrigger className="w-36" aria-label="Filter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FILTER_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={sortBy}
              onValueChange={(v) => updateSearch({ sortBy: v as SortBy })}
            >
              <SelectTrigger className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SORT_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              onClick={() =>
                updateSearch({
                  sortOrder: sortOrder === "asc" ? "desc" : "asc",
                })
              }
            >
              {sortOrder === "asc" ? (
                <ArrowUp className="h-4 w-4" />
              ) : (
                <ArrowDown className="h-4 w-4" />
              )}
            </Button>
          </div>
          {shownAnimeList.length === 0 && (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <EyeOff className="size-8" />
                </EmptyMedia>
                <EmptyTitle>{EMPTY_FILTER[filter].title}</EmptyTitle>
                <EmptyDescription>
                  {EMPTY_FILTER[filter].description}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
          <VirtualizedGrid
            itemCount={shownAnimeList.length}
            itemHeight={cardHeight}
            itemWidth={cardWidth}
            overscan={2}
            restoreScroll
            getItemKey={(itemIndex) => shownAnimeList.at(itemIndex)?.malId}
            component={(_isLoader, itemIndex) => {
              const anime = shownAnimeList.at(itemIndex);
              if (!anime) {
                return <AnimeCard className="invisible" />;
              }
              return (
                <AnimeCard
                  key={anime.malId}
                  title={getDisplayTitle(anime)}
                  imageUrl={anime.imageUrl}
                  malId={anime.malId}
                  watchable={true}
                  progress={animeProgressMap.get(anime.malId)?.progress}
                  paused={animeProgressMap.get(anime.malId)?.paused}
                  info={animeMetaMap.get(anime.malId)}
                  watchProgress={{
                    watched: watchedCountMap.get(anime.malId) ?? 0,
                    total: episodeCountOverrides.get(anime.malId),
                  }}
                  onDelete={handleDelete}
                  hidden={isHidden(anime, completedIds.has(anime.malId))}
                  onToggleHidden={handleToggleHidden}
                />
              );
            }}
          />
        </Page>
      )}
    </>
  );
};

export default WatchlistPage;
