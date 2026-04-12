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
import { AnimeListStore } from "@/services/storeService";
import { useInjection } from "brandi-react";
import { useEffect, useState } from "react";
import { Coffee } from "lucide-react";

const WatchlistPage = () => {
  const { cardHeight, cardWidth } = useTvMode();
  const storeService = useInjection(TOKENS.storeService);
  const [animeList, setAnimeList] = useState<AnimeListStore[]>([]);

  useEffect(() => {
    storeService.getAnimeList().then(setAnimeList, console.error);
  }, [storeService]);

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
                  title={anime.title}
                  imageUrl={anime.imageUrl}
                  malId={anime.malId}
                  watchable={true}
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
