import { ReturnArrow } from "@/components/returnArrow";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { VirtualizedTable } from "@/components/virtualizedTable";
import { useNyaaSearch } from "@/hooks/useNyaaSearch";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDebouncedCallback } from "use-debounce";

const MagnetSearchPage = () => {
  const debounceDelayMs = 500;

  const searchInputFieldRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate({ from: "/anime/$id/search/$episode" });
  const searchParams: { searchText?: string } = useSearch({ strict: false });
  const [searchText, setSearchText] = useState("");
  const { itemList, error, fetchNextPage, hasNextPage, isFetching, reset } =
    useNyaaSearch(searchText);

  const fetchDebounced = useDebouncedCallback(fetchNextPage, debounceDelayMs);

  const handleSearchTextChange = useCallback(async (text: string) => {
    const searchString = text.trim();
    setSearchText(searchString);
    await navigate({
      search: () => ({
        searchText: searchString,
      }),
      replace: true,
    });
    reset();
    if (searchString) {
      await fetchDebounced();
    }
  }, []);

  const handleInit = useCallback(async () => {
    if (searchParams.searchText) {
      if (searchInputFieldRef.current) {
        searchInputFieldRef.current.value = searchParams.searchText;
      }
      setSearchText(searchParams.searchText);
      await fetchDebounced();
    }
  }, [searchParams]);

  // UseEffect to update search text when user navigates back
  useEffect(() => {
    void handleInit();
  }, []);

  return (
    <div className="flex flex-col p-5 overflow-hidden">
      <ReturnArrow />

      <Input
        ref={searchInputFieldRef}
        className="mb-5"
        placeholder="Search Nyaa..."
        onChange={async (e) => handleSearchTextChange(e.target.value)}
      />

      {error && (
        <div className="bg-destructive text-destructive-foreground text-center mb-5">
          {error.message}
        </div>
      )}

      <VirtualizedTable
        itemHeight={32}
        itemCount={itemList.length}
        overscan={2}
        forceRows={(rows) =>
          isFetching || fetchDebounced.isPending()
            ? rows + 10
            : hasNextPage
              ? rows + 1
              : rows
        }
        loader={() => {
          if (hasNextPage && !isFetching) {
            void fetchNextPage();
          }
        }}
        component={(isLoaderRow, index) => {
          if (isLoaderRow) {
            return <Skeleton className="h-8 w-full" />;
          } else {
            const torrent = itemList.at(index);
            return torrent ? (
              <div className="flex flex-nowrap whitespace-nowrap text-clip overflow-hidden">
                <p className="max-w-3xl overflow-scroll no-scrollbar">
                  {torrent.title}
                </p>
              </div>
            ) : (
              <Skeleton className="h-8 w-full" />
            );
          }
        }}
      />
    </div>
  );
};

export default MagnetSearchPage;
