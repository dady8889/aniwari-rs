import { ErrorEmpty } from "@/components/errorEmpty";
import { FloatingNav } from "@/components/nav/floatingNav";
import { ReturnNavButton } from "@/components/nav/returnNavButton";
import { TorrentBar } from "@/components/torrentBar";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { VirtualizedTable } from "@/components/virtualizedTable";
import { useNyaaSearch } from "@/hooks/useNyaaSearch";
import { useUserStore } from "@/hooks/useUserStore";
import { OfflineError } from "@/lib/offline";
import { animeMagnetSearchRoute } from "@/routes/anime";
import { TOKENS } from "@/services/tokens";
import { Torrent } from "@/services/nyaaService";
import { useInjection } from "brandi-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDebouncedCallback } from "use-debounce";

const AnimeMagnetSearchPage = () => {
  const storeService = useInjection(TOKENS.storeService);

  const searchInputFieldRef = useRef<HTMLInputElement>(null);
  const navigate = animeMagnetSearchRoute.useNavigate();
  const { animeId, episodeId } = animeMagnetSearchRoute.useParams();
  const searchParams = animeMagnetSearchRoute.useSearch();
  const [searchText, setSearchText] = useState("");
  const {
    itemList,
    error,
    fetchNextPage,
    hasNextPage,
    isFetching,
    retry,
    reset,
  } = useNyaaSearch(searchText);
  const [chosenInfoHash, setChosenInfoHash] = useState<string | undefined>();
  const { offlineMode } = useUserStore();

  const fetchDebounced = useDebouncedCallback(fetchNextPage, 500);

  const handleSearchTextChange = useCallback(async (text: string) => {
    const searchString = text.trim();
    setSearchText(searchString);
    await navigate({
      search: (prev) => ({
        ...prev,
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

    if (searchParams.isBatch) {
      const animeSetting = await storeService.getAnimeSetting(animeId);
      if (animeSetting?.batchTorrentInfo?.infoHash) {
        setChosenInfoHash(animeSetting.batchTorrentInfo.infoHash);
      }
    } else if (episodeId) {
      await storeService.getEpisode(animeId, episodeId).then((episode) => {
        if (episode) {
          setChosenInfoHash(episode.torrentInfo?.infoHash);
        }
      });
    }
  }, [searchParams]);

  // UseEffect to update search text when user navigates back
  useEffect(() => {
    void handleInit();
  }, []);

  const onChosenCallback = useCallback(
    async (torrent: Torrent) => {
      if (searchParams.isBatch) {
        const animeSetting = (await storeService.getAnimeSetting(animeId)) ?? {
          malId: animeId,
          mappingType: "batch",
        };
        animeSetting.batchTorrentInfo = { title: torrent.title, magnetUri: torrent.magnetLink, infoHash: torrent.infoHash };
        setChosenInfoHash(torrent.infoHash);
        await storeService.setAnimeSetting(animeSetting);
        await navigate({
          to: "/anime/$animeId/download/{-$episodeId}",
          params: { animeId },
          search: { isBatch: true },
        });
      } else if (episodeId) {
        let episode = await storeService.getEpisode(animeId, episodeId);
        if (!episode) {
          episode = {
            state: "unset",
            malId: animeId,
            episodeId: episodeId,
            searchString: searchText,
          };
        }

        episode.torrentInfo = { title: torrent.title, magnetUri: torrent.magnetLink, infoHash: torrent.infoHash };
        episode.state = "prepared";
        // the missing file belongs to the torrent that was used before
        episode.missingState = undefined;
        setChosenInfoHash(torrent.infoHash);

        await storeService.setEpisode(episode);
        await navigate({
          to: "/anime/$animeId/download/{-$episodeId}",
          params: { animeId, episodeId },
          search: { magnetUri: torrent.magnetLink },
        });
      }
    },
    [storeService, animeId, episodeId, searchText, searchParams],
  );

  return offlineMode ? (
    <ErrorEmpty error={new OfflineError("Torrent search")} />
  ) : error ? (
    <ErrorEmpty error={error} onRetry={retry} />
  ) : (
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

      <VirtualizedTable
        className="flex-1"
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
                key={torrent.infoHash}
                chosen={chosenInfoHash === torrent.infoHash}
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

export default AnimeMagnetSearchPage;
