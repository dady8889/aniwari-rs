import { Input } from "@/components/ui/input";
import { TOKENS } from "@/services/ioc";
import { Anime, JikanResponse } from "@dady8889/jikan-ts";
import { useInjection } from "brandi-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimeCard } from "@/components/animeCard";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { useDebouncedCallback } from "use-debounce";
import InfiniteScroll from "react-infinite-scroll-component";
import { useVirtualizer } from "@tanstack/react-virtual";

const loader = Array.from({ length: 8 }).map((_, index) => (
  <AnimeCard key={index} />
));

const BrowsePage = () => {
  const [foundAnime, setFoundAnime] = useState<JikanResponse<Anime[]> | null>({
    data: [],
  });

  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [page, setPage] = useState(1);

  const scrollViewPortRef = useRef<HTMLDivElement>(null);
  const rowVirtualizer = useVirtualizer({
    count: foundAnime?.pagination?.has_next_page
      ? foundAnime.data.length + 1
      : (foundAnime?.data?.length ?? 0),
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
      lastItem.index >= foundAnime.data.length - 1 &&
      foundAnime.pagination?.has_next_page &&
      !loading
    ) {
      console.log("Loading next page...");
      const nextPage = page + 1;
      loadAnimeData(searchText, nextPage)
        ?.then(() => {
          setPage(nextPage);
        })
        .catch((reason) => {
          console.error(reason);
        });
    }
  }, [loading, page, foundAnime, searchText, rowVirtualizer.getVirtualItems()]);

  const jikanService = useInjection(TOKENS.jikanService);
  const loadAnimeData = useCallback(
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
  const loadAnimeDataDebounced = useDebouncedCallback(loadAnimeData, 500);

  return (
    <>
      <Input
        className="mb-5"
        placeholder="Search MyAnimeList..."
        onChange={async (e) => {
          const animeName = e.currentTarget.value.trim();

          // If the input is empty, skip loading
          if (animeName) {
            setSearchText(animeName);
            setLoading(true);
            await loadAnimeDataDebounced(animeName);
          } else {
            setPage(1);
            setLoading(false);
            setFoundAnime({ data: [] });
          }
        }}
      />

      <ScrollArea
        ref={scrollViewPortRef}
      >
        <div
          style={{
            height: `${rowVirtualizer.getTotalSize()}px`,
            width: "100%",
            position: "relative",
          }}
        >
          {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const isLoaderRow =
              virtualRow.index > (foundAnime?.data?.length ?? 0) - 1;

            return (
              <div
                key={virtualRow.index}
                className="bg-black"
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  height: `${virtualRow.size}px`,
                  transform: `translateY(${virtualRow.start}px)`,
                }}
              >
                {isLoaderRow ? (
                  <div className="bg-red-600"></div>
                ) : (
                  <AnimeCard
                    anime={foundAnime?.data[virtualRow.index]}
                    key={virtualRow.index}
                  />
                )}
              </div>
            );
          })}
        </div>
        <ScrollBar orientation="vertical" />
      </ScrollArea>

      {/* <ScrollArea ref={scrollViewPortRef}>
        <InfiniteScroll
          className="flex flex-wrap gap-3 justify-center"
          scrollableTarget={scrollViewPortRef}
          next={async () => {
            if (foundAnime?.pagination?.has_next_page) {
              const nextPage = page + 1;
              await loadAnimeData(searchText, nextPage);
              setPage(nextPage);
            }
          }}
          loader={loader}
          hasMore={foundAnime?.pagination?.has_next_page ?? false}
          dataLength={foundAnime?.data.length ?? 0}
        >
          {loading ? (
            loader
          ) : foundAnime ? (
            foundAnime.data.map((anime) => (
              <AnimeCard anime={anime} key={anime.mal_id} />
            ))
          ) : (
            <></>
          )}
        </InfiniteScroll>
        <ScrollBar orientation="vertical" id="scroll-area" />
      </ScrollArea> */}
    </>
  );
};

export default BrowsePage;
