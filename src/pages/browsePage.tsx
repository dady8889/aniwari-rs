import { Input } from "@/components/ui/input";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ANIME_CARD_HEIGHT,
  ANIME_CARD_WIDTH,
  AnimeCard,
} from "@/components/animeCard";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { useDebouncedCallback } from "use-debounce";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useSearchAnime } from "@/hooks/useSearchAnime";
import { useLocation, useNavigate, useSearch } from "@tanstack/react-router";
import { browseRoute } from "@/routes";

// Hook to dynamically calculate the number of columns based on the width of the container
const useColumns = (
  columnWidth: number,
  sizeReference: React.RefObject<HTMLDivElement>
) => {
  const [columns, setColumns] = useState(3);

  useEffect(() => {
    const refNode = sizeReference.current;
    const updateColumns = () => {
      const width = refNode?.clientWidth || window.innerWidth;
      const newColumns = Math.max(1, Math.floor(width / columnWidth));
      setColumns(newColumns);
    };

    const resizeObserver = new ResizeObserver(updateColumns);
    if (refNode) {
      resizeObserver.observe(refNode);
    }

    updateColumns();

    return () => {
      if (refNode) {
        resizeObserver.unobserve(refNode);
      }
    };
  }, [columnWidth, sizeReference]);

  return columns;
};

const BrowsePage = () => {
  const debounceDelayMs = 500;
  const gridPadding = 20;
  const animeItemHeight = ANIME_CARD_HEIGHT + gridPadding;
  const animeItemWidth = ANIME_CARD_WIDTH + gridPadding;
  const defaultLoadingRows = 3;

  const searchInputFieldRef = useRef<HTMLInputElement>(null);
  const scrollViewPortRef = useRef<HTMLDivElement>(null);
  const columns = useColumns(animeItemWidth, scrollViewPortRef);

  const location = useLocation();
  const navigate = useNavigate({ from: browseRoute.fullPath });
  const searchParams: { searchText?: string } = useSearch({ strict: false });
  const [searchText, setSearchText] = useState("");

  const {
    animeList,
    currentPage,
    error,
    fetchNextPage,
    hasNextPage,
    isFetching,
    reset,
  } = useSearchAnime();

  const calculateRows = (itemLength: number) => Math.ceil(itemLength / columns);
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

  const rowVirtualizer = useVirtualizer({
    count:
      isFetching || fetchDebounced.isPending()
        ? calculateRows(animeList.length) + defaultLoadingRows
        : hasNextPage
          ? calculateRows(animeList.length + 1)
          : calculateRows(animeList.length),
    getScrollElement: () => scrollViewPortRef.current,
    estimateSize: () => animeItemHeight,
    overscan: 5,
  });

  // UseEffect to fetch next page when user scrolls to the bottom
  useEffect(() => {
    const [lastItem] = [...rowVirtualizer.getVirtualItems()].reverse();

    if (!lastItem) {
      return;
    }

    if (
      lastItem.index >= calculateRows(animeList.length) - 1 &&
      hasNextPage &&
      !isFetching
    ) {
      void fetchNextPage(searchText);
    }
  }, [
    isFetching,
    currentPage,
    animeList,
    searchText,
    rowVirtualizer.getVirtualItems(),
    columns,
  ]);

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

      <ScrollArea ref={scrollViewPortRef}>
        <div
          style={{
            height: `${rowVirtualizer.getTotalSize()}px`,
            width: "100%",
            position: "relative",
          }}
        >
          {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const isLoaderRow =
              virtualRow.index > calculateRows(animeList.length) - 1;

            return (
              <div
                key={virtualRow.index}
                className="flex gap-5 justify-center"
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  height: `${virtualRow.size}px`,
                  transform: `translateY(${virtualRow.start}px)`,
                }}
              >
                {Array.from({ length: columns }).map((_, colIndex) => {
                  const animeIndex = virtualRow.index * columns + colIndex;
                  if (isLoaderRow) {
                    return <AnimeCard key={animeIndex} />;
                  } else {
                    const anime = animeList[animeIndex];
                    return anime ? (
                      <AnimeCard
                        anime={anime}
                        returnUrl={location.href}
                        key={anime.mal_id}
                      />
                    ) : (
                      <AnimeCard className="invisible" key={animeIndex} />
                    );
                  }
                })}
              </div>
            );
          })}
        </div>
        <ScrollBar orientation="vertical" />
      </ScrollArea>
    </div>
  );
};

export default BrowsePage;
