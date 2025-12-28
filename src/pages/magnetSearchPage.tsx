import { FloatingNav } from "@/components/nav/floatingNav";
import { ReturnNavButton } from "@/components/nav/returnNavButton";
import { TorrentBar } from "@/components/torrentBar";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { VirtualizedTable } from "@/components/virtualizedTable";
import { useNyaaSearch } from "@/hooks/useNyaaSearch";
import { animeMagnetSearchRoute } from "@/routes";
import { TOKENS } from "@/services/ioc";
import { Torrent } from "@/services/nyaaService";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useInjection } from "brandi-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDebouncedCallback } from "use-debounce";

const MagnetSearchPage = () => {
  const debounceDelayMs = 500;
  const storeService = useInjection(TOKENS.storeService);

  const searchInputFieldRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate({ from: "/anime/$id/search/$episode" });
  const { id: animeIdParam, episode: episodeIdParam } =
    animeMagnetSearchRoute.useParams();
  const animeId = parseInt(animeIdParam);
  const episodeId = parseInt(episodeIdParam);
  const searchParams: { searchText?: string } = useSearch({ strict: false });
  const [searchText, setSearchText] = useState("");
  const { itemList, error, fetchNextPage, hasNextPage, isFetching, reset } =
    useNyaaSearch(searchText);
  const [chosenTorrent, setChosenTorrent] = useState<string | undefined>();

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

    await storeService.getEpisode(animeId, episodeId).then((episode) => {
      if (episode?.magnetUri) {
        setChosenTorrent(episode.magnetUri);
      }
    });
  }, [searchParams]);

  // UseEffect to update search text when user navigates back
  useEffect(() => {
    void handleInit();
  }, []);

  const onChosenCallback = useCallback(
    async (torrent: Torrent) => {
      let episode = await storeService.getEpisode(animeId, episodeId);
      if (!episode) {
        episode = {
          malId: animeId,
          episodeId: episodeId,
          watched: false,
          searchString: searchText,
        };
      }

      episode.magnetUri = torrent.magnetLink;
      await storeService.setEpisode(episode);
      setChosenTorrent(torrent.magnetLink);
    },
    [storeService, animeId, episodeId, searchText],
  );

  return (
    <div className="flex flex-col p-5 overflow-hidden">
      <FloatingNav>
        <ReturnNavButton />
      </FloatingNav>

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
              <TorrentBar
                chosen={chosenTorrent === torrent.magnetLink}
                torrent={torrent}
                onChosen={onChosenCallback}
              />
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
