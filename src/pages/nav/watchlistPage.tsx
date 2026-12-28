import { AnimeCard } from "@/components/animeCard";
import { useTvMode } from "@/contexts/tvModeContext";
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
import { TOKENS } from "@/services/tokens";
import { AnimeListStore, AnimeSettingStore, EpisodeStore } from "@/services/storeService";
import { useUserStore } from "@/hooks/useUserStore";
import { useTorrentStatus } from "@/hooks/useTorrentStatus";
import { useInjection } from "brandi-react";
import { useQueries } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Coffee } from "lucide-react";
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

const WatchlistPage = () => {
  const { cardHeight, cardWidth } = useTvMode();
  const storeService = useInjection(TOKENS.storeService);
  const animeService = useInjection(TOKENS.animeService);
  const cacheService = useInjection(TOKENS.cacheService);
  const { userStore, isLoaded, offlineMode } = useUserStore();
  const { torrentStatus } = useTorrentStatus();
  const [animeList, setAnimeList] = useState<AnimeListStore[]>([]);
  const [allEpisodes, setAllEpisodes] = useState<EpisodeStore[]>([]);
  const [settingsList, setSettingsList] = useState<AnimeSettingStore[]>([]);
  // The sorting lives in the URL, so it survives navigating back to the page
  const navigate = watchlistRoute.useNavigate();
  const { sortBy = "name", sortOrder = "asc" } = watchlistRoute.useSearch();

  useEffect(() => {
    void Promise.all([
      storeService.getAnimeList(),
      storeService.getAnimeSettingsList(),
      storeService.getEpisodeList(),
    ]).then(([list, settings, episodes]) => {
      setAnimeList(list);
      setSettingsList(settings);
      setAllEpisodes(episodes);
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
      enabled: isLoaded,
      staleTime: 5 * 60 * 1000,
    })),
  });

  const watchedCountQueries = useQueries({
    queries: animeList.map((a) => ({
      queryKey: ["watchedCount", a.malId],
      queryFn: async () => {
        const episodes = await storeService.getAnimeEpisodes(a.malId);
        return episodes.filter((ep) => !!ep.whenFinished).length;
      },
      enabled: a.malId > 0,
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
    animeList.forEach((anime, index) => {
      map.set(anime.malId, watchedCountQueries[index]?.data ?? 0);
    });
    return map;
  }, [watchedCountQueries, animeList]);

  const animeProgressMap = useMemo(() => {
    const map = new Map<number, number>();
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
      const progresses = uniqueHashes.flatMap(hash => {
        const torrent = torrentStatus.find(t => t.info_hash === hash);
        return torrent &&
          torrent.state !== "finished" &&
          torrent.state !== "seeding"
          ? [torrent.progress]
          : [];
      });
      if (progresses.length > 0) {
        map.set(malId, progresses.reduce((a, b) => a + b, 0) / progresses.length);
      }
    }

    return map;
  }, [allEpisodes, torrentStatus]);

  const getDisplayTitle = useCallback(
    (anime: AnimeListStore): string => {
      const setting = settingsList.find((s) => s.malId === anime.malId);
      const type = setting?.preferredTitleType ?? userStore?.preferredTitleType;
      if (type === "Custom" && setting?.customTitle) return setting.customTitle;
      const variants = anime.titleVariants ?? fetchedVariants.get(anime.malId);
      if (type && variants?.[type]) return variants[type];
      return anime.title;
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

  const updateSorting = useCallback(
    (sorting: WatchlistSearch) => {
      void navigate({
        search: (prev) => ({ ...prev, ...sorting }),
        replace: true,
      });
    },
    [navigate],
  );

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
        <div className="flex flex-col p-5 gap-4 overflow-hidden">
          <div className="flex justify-end items-center gap-2">
            <Select
              value={sortBy}
              onValueChange={(v) => updateSorting({ sortBy: v as SortBy })}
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
                updateSorting({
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
          <VirtualizedGrid
            itemCount={sortedAnimeList.length}
            itemHeight={cardHeight}
            itemWidth={cardWidth}
            overscan={2}
            restoreScroll
            component={(_isLoader, itemIndex) => {
              const anime = sortedAnimeList.at(itemIndex);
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
                  progress={animeProgressMap.get(anime.malId)}
                  onDelete={handleDelete}
                />
              );
            }}
          />
        </div>
      )}
    </>
  );
};

export default WatchlistPage;
