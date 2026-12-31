import { Input } from "@/components/ui/input";
import { useCallback } from "react";
import { AnimeCard } from "@/components/animeCard";
import { useTvMode } from "@/contexts/tvModeContext";
import { useDebouncedCallback } from "use-debounce";
import { useSearchAnime } from "@/hooks/useSearchAnime";
import { VirtualizedGrid } from "@/components/virtualizedGrid";
import { getTitle } from "@/lib/utils";
import { useUserStore } from "@/hooks/useUserStore";
import { useWatchlist } from "@/hooks/useWatchlist";
import { ErrorEmpty } from "@/components/errorEmpty";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { WifiOff } from "lucide-react";
import { browseRoute } from "@/routes/nav";

const BrowsePage = () => {
  const { cardHeight, cardWidth } = useTvMode();
  const navigate = browseRoute.useNavigate();
  const searchParams = browseRoute.useSearch();
  const {
    itemList: animeList,
    error,
    fetchNextPage,
    hasNextPage,
    isFetching,
    search,
    retry,
    reset,
    offlineMode,
    // the search is still in the URL when the user navigates back
  } = useSearchAnime(searchParams.searchText);
  const searchDebounced = useDebouncedCallback(search, 500);
  const { userStore } = useUserStore();
  const { watchlistIds, addToWatchlist } = useWatchlist();

  const handleSearchTextChange = useCallback(async (text: string) => {
    const animeName = text.trim();
    await navigate({
      search: () => ({
        searchText: animeName,
      }),
      replace: true,
    });
    if (animeName) {
      searchDebounced(animeName);
    } else {
      reset();
    }
  }, []);

  return offlineMode ? (
    <Empty className="flex-1">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <WifiOff className="size-8" />
        </EmptyMedia>
        <EmptyTitle>Offline mode is enabled</EmptyTitle>
        <EmptyDescription>
          Searching for anime needs the metadata API. Turn offline mode off in
          the settings to browse again.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  ) : error ? (
    <ErrorEmpty error={error} onRetry={retry} isRetrying={isFetching} />
  ) : (
    <div className="flex flex-col grow p-5 overflow-hidden">
      <Input
        defaultValue={searchParams.searchText}
        className="mb-5"
        placeholder="Search anime..."
        onChange={async (e) => handleSearchTextChange(e.target.value)}
      />

      <VirtualizedGrid
        itemHeight={cardHeight}
        itemWidth={cardWidth}
        itemCount={animeList.length}
        overscan={2}
        restoreScroll
        getItemKey={(itemIndex) => animeList.at(itemIndex)?.malId}
        showLoaders={isFetching || searchDebounced.isPending() || hasNextPage}
        loader={() => {
          if (hasNextPage && !isFetching) {
            void fetchNextPage();
          }
        }}
        component={(isLoader, animeIndex) => {
          if (isLoader) {
            return <AnimeCard />;
          } else {
            const anime = animeList.at(animeIndex);
            return anime ? (
              <AnimeCard
                key={anime.malId}
                title={getTitle(anime, { type: userStore?.preferredTitleType })}
                imageUrl={anime.imageUrl}
                malId={anime.malId}
                info={anime}
                inWatchlist={watchlistIds.has(anime.malId)}
                onAdd={addToWatchlist}
              />
            ) : (
              <AnimeCard className="invisible" />
            );
          }
        }}
      />
    </div>
  );
};

export default BrowsePage;
