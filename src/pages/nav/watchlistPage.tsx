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
import { TOKENS } from "@/services/tokens";
import { AnimeListStore, AnimeSettingStore } from "@/services/storeService";
import { useUserStore } from "@/hooks/useUserStore";
import { useInjection } from "brandi-react";
import { useQueries } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Coffee } from "lucide-react";

const WatchlistPage = () => {
  const { cardHeight, cardWidth } = useTvMode();
  const storeService = useInjection(TOKENS.storeService);
  const jikanService = useInjection(TOKENS.jikanService);
  const { userStore } = useUserStore();
  const [animeList, setAnimeList] = useState<AnimeListStore[]>([]);
  const [settingsList, setSettingsList] = useState<AnimeSettingStore[]>([]);

  useEffect(() => {
    void Promise.all([
      storeService.getAnimeList(),
      storeService.getAnimeSettingsList(),
    ]).then(([list, settings]) => {
      setAnimeList(list);
      setSettingsList(settings);
    });
  }, [storeService]);

  const variantQueries = useQueries({
    queries: animeList
      .filter((a) => !a.titleVariants)
      .map((a) => ({
        queryKey: ["anime", a.malId],
        queryFn: () => jikanService.getAnimeById(a.malId),
        staleTime: 5 * 60 * 1000,
      })),
  });

  const fetchedVariants = useMemo(() => {
    const map = new Map<number, Record<string, string>>();
    for (const q of variantQueries) {
      if (q.data?.data) {
        const { mal_id, titles } = q.data.data;
        map.set(
          mal_id,
          Object.fromEntries(titles.map((t) => [t.type, t.title])),
        );
      }
    }
    return map;
  }, [variantQueries]);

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
        <div className="flex flex-col p-5 overflow-hidden">
          <VirtualizedGrid
            itemCount={animeList.length}
            itemHeight={cardHeight}
            itemWidth={cardWidth}
            overscan={2}
            component={(isLoaderRow, itemIndex) => {
              if (isLoaderRow) {
                return <AnimeCard />;
              }
              const anime = animeList.at(itemIndex);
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
