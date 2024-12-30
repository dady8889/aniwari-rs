import { Input } from "@/components/ui/input";
import { TOKENS } from "@/services/ioc";
import { Anime, JikanResponse } from "@dady8889/jikan-ts";
import { useInjection } from "brandi-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimeCard } from "@/components/animeCard";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { useDebouncedCallback } from "use-debounce";
import { useVirtualizer } from "@tanstack/react-virtual";
import JikanService from "@/services/jikanService";

const useColumns = (scrollViewPortRef: React.RefObject<HTMLDivElement>) => {
  const [columns, setColumns] = useState(3);

  useEffect(() => {
    const updateColumns = () => {
      const width = scrollViewPortRef.current?.clientWidth || window.innerWidth;
      const newColumns = Math.max(1, Math.floor(width / 225));
      setColumns(newColumns);
    };

    const resizeObserver = new ResizeObserver(updateColumns);
    if (scrollViewPortRef.current) {
      resizeObserver.observe(scrollViewPortRef.current);
    }

    updateColumns();

    return () => {
      if (scrollViewPortRef.current) {
        resizeObserver.unobserve(scrollViewPortRef.current);
      }
    };
  }, [scrollViewPortRef]);

  return columns;
};

const useLoadAnimeData = (
  jikanService: JikanService,
  setFoundAnime: React.Dispatch<
    React.SetStateAction<JikanResponse<Anime[]> | null>
  >,
  setLoading: React.Dispatch<React.SetStateAction<boolean>>,
  foundAnime: JikanResponse<Anime[]> | null,
  setPage: React.Dispatch<React.SetStateAction<number>>
) => {
  return useCallback(
    async (animeName: string, page?: number) => {
      if (!animeName) {
        setPage(1);
        setLoading(false);
        setFoundAnime({ data: [] });
        return;
      }

      setLoading(true);
      const response = await jikanService
        .client()
        .anime.getAnimeSearch({
          q: animeName,
          sort: "desc",
          order_by: "mal_id",
          page,
        })
        .catch((reason) => {
          console.error(reason);
          return null;
        });

      if (!response) {
        setPage(1);
        setLoading(false);
        setFoundAnime(response);
        return;
      }

      // Sort from Jikan doesn't work correctly, need to do it manually
      response?.data.sort((a, b) => a.mal_id - b.mal_id);

      // Duplicities, for some reason
      response.data = response.data.filter(
        (anime, index, self) =>
          index === self.findIndex((a) => a.mal_id === anime.mal_id)
      );

      // Append the data to the last loaded page
      if (page && page > 1 && foundAnime?.data) {
        response.data = [...foundAnime.data, ...response.data];
      }

      setFoundAnime(response);
      setLoading(false);
    },
    [jikanService, foundAnime]
  );
};

const BrowsePage = () => {
  const [foundAnime, setFoundAnime] = useState<JikanResponse<Anime[]> | null>({
    data: [],
  });

  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [page, setPage] = useState(1);

  const scrollViewPortRef = useRef<HTMLDivElement>(null);
  const columns = useColumns(scrollViewPortRef);

  const jikanService = useInjection(TOKENS.jikanService);
  const loadAnimeData = useLoadAnimeData(
    jikanService,
    setFoundAnime,
    setLoading,
    foundAnime,
    setPage
  );
  const loadAnimeDataDebounced = useDebouncedCallback(loadAnimeData, 500);

  const rowVirtualizer = useVirtualizer({
    count: loading
      ? 3
      : foundAnime?.pagination?.has_next_page
        ? Math.ceil((foundAnime.data.length + 1) / columns)
        : Math.ceil((foundAnime?.data?.length ?? 0) / columns),
    getScrollElement: () => scrollViewPortRef.current,
    estimateSize: () => 335,
    overscan: 5,
  });

  useEffect(() => {
    const [lastItem] = [...rowVirtualizer.getVirtualItems()].reverse();

    if (!lastItem) {
      return;
    }

    if (
      foundAnime?.data &&
      lastItem.index >= Math.ceil(foundAnime.data.length / columns) - 1 &&
      foundAnime.pagination?.has_next_page &&
      !loading
    ) {
      const nextPage = page + 1;
      loadAnimeData(searchText, nextPage)
        ?.then(() => {
          setPage(nextPage);
        })
        .catch((reason) => {
          console.error(reason);
        });
    }
  }, [
    loading,
    page,
    foundAnime,
    searchText,
    rowVirtualizer.getVirtualItems(),
    columns,
  ]);

  return (
    <>
      <Input
        className="mb-5"
        placeholder="Search MyAnimeList..."
        onChange={async (e) => {
          const animeName = e.currentTarget.value.trim();
          setFoundAnime({ data: [] });

          // If the input is empty, skip loading
          if (animeName) {
            setSearchText(animeName);
            setLoading(true);
            await loadAnimeDataDebounced(animeName);
          } else {
            setPage(1);
            setLoading(false);
          }
        }}
      />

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
              virtualRow.index >
              Math.ceil((foundAnime?.data?.length ?? 0) / columns) - 1;

            return (
              <div
                key={virtualRow.index}
                className="flex gap-5 justify-center"
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  height: `${virtualRow.size + 20}px`,
                  transform: `translateY(${virtualRow.start + virtualRow.index * 20}px)`,
                }}
              >
                {Array.from({ length: columns }).map((_, colIndex) => {
                  if (isLoaderRow) {
                    return <AnimeCard />;
                  } else {
                    const animeIndex = virtualRow.index * columns + colIndex;
                    const anime = foundAnime?.data[animeIndex];
                    return anime ? (
                      <AnimeCard anime={anime} key={anime.mal_id} />
                    ) : (
                      <AnimeCard className="invisible" />
                    );
                  }
                })}
              </div>
            );
          })}
        </div>
        <ScrollBar orientation="vertical" />
      </ScrollArea>
    </>
  );
};

export default BrowsePage;
