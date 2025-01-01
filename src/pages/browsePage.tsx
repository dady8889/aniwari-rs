import { Input } from "@/components/ui/input";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ANIME_CARD_HEIGHT,
  ANIME_CARD_WIDTH,
  AnimeCard,
} from "@/components/animeCard";
import { useDebouncedCallback } from "use-debounce";
import { useSearchAnime } from "@/hooks/useSearchAnime";
import { useLocation, useNavigate, useSearch } from "@tanstack/react-router";
import { browseRoute } from "@/routes";
import { VirtualizedGrid } from "@/components/virtualizedGrid";
import { getTitle } from "@/lib/utils";

const BrowsePage = () => {
  const debounceDelayMs = 500;

  const searchInputFieldRef = useRef<HTMLInputElement>(null);
  const location = useLocation();
  const navigate = useNavigate({ from: browseRoute.fullPath });
  const searchParams: { searchText?: string } = useSearch({ strict: false });
  const [searchText, setSearchText] = useState("");
  const {
    itemList: animeList,
    error,
    fetchNextPage,
    hasNextPage,
    isFetching,
    reset,
  } = useSearchAnime();
  const fetchDebounced = useDebouncedCallback(fetchNextPage, debounceDelayMs);

  const handleSearchTextChange = useCallback(async (text: string) => {
    const animeName = text.trim();
    setSearchText(animeName);
    await navigate({
      search: () => ({
        searchText: animeName,
      }),
      replace: true,
    });
    reset();
    if (animeName) {
      await fetchDebounced(animeName);
    }
  }, []);

  const handleInit = useCallback(async () => {
    if (searchParams.searchText) {
      if (searchInputFieldRef.current) {
        searchInputFieldRef.current.value = searchParams.searchText;
      }
      setSearchText(searchParams.searchText);
      await fetchNextPage(searchParams.searchText);
    }
  }, [searchParams]);

  // UseEffect to update search text when user navigates back
  useEffect(() => {
    void handleInit();
  }, []);

  return (
    <div className="flex flex-col p-5 overflow-hidden">
      <Input
        ref={searchInputFieldRef}
        className="mb-5"
        placeholder="Search MyAnimeList..."
        onChange={async (e) => handleSearchTextChange(e.target.value)}
      />

      {error && (
        <div className="bg-destructive text-destructive-foreground text-center mb-5">
          {error.message}
        </div>
      )}

      <VirtualizedGrid
        itemHeight={ANIME_CARD_HEIGHT}
        itemWidth={ANIME_CARD_WIDTH}
        itemCount={animeList.length}
        overscan={2}
        forceRows={(rows) =>
          isFetching || fetchDebounced.isPending()
            ? rows + 3
            : hasNextPage
              ? rows + 1
              : rows
        }
        loader={() => {
          if (hasNextPage && !isFetching) {
            void fetchNextPage(searchText);
          }
        }}
        component={(isLoaderRow, animeIndex) => {
          if (isLoaderRow) {
            return <AnimeCard />;
          } else {
            const anime = animeList.at(animeIndex);
            return anime ? (
              <AnimeCard
                title={getTitle(anime)}
                imageUrl={anime.images.jpg.image_url}
                malId={anime.mal_id}
                returnUrl={location.href}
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
