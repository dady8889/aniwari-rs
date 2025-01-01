import { ANIME_CARD_HEIGHT, ANIME_CARD_WIDTH } from "@/components/animeCard";
import { EpisodeCard } from "@/components/episodeCard";
import { VirtualizedGrid } from "@/components/virtualizedGrid";
import { useGetAnime } from "@/hooks/useGetAnime";
import { useGetEpisodes } from "@/hooks/useGetEpisodes";
import { watchDetailRoute } from "@/routes";
import { useEffect } from "react";

const WatchDetailPage = () => {
  const { id } = watchDetailRoute.useParams();
  const animeId = parseInt(id);
  const {
    anime,
    error: animeError,
    fetch: fetchAnime,
    isFetching: isFetchingAnime,
  } = useGetAnime(animeId);
  const {
    itemList: episodesList,
    error: episodesError,
    fetchNextPage: fetchEpisodes,
    hasNextPage: hasMoreEpisodes,
    isFetching: isFetchingEpisodes,
    reset: resetEpisodes,
  } = useGetEpisodes();

  useEffect(() => {
    void fetchAnime();
    void fetchEpisodes(animeId);
  }, [id]);

  // todo: we have to do something with One Piece here, 
  // it is impractical to load 1000 episodes from Jikan just to get the list
  //   const episodesCount = anime?.episodes || 0;

  return (
    <div className="flex flex-col p-5 overflow-hidden">
      {animeError && (
        <div className="bg-destructive text-destructive-foreground text-center mb-5">
          {animeError.message}
        </div>
      )}
      {episodesError && (
        <div className="bg-destructive text-destructive-foreground text-center mb-5">
          {episodesError.message}
        </div>
      )}
      <VirtualizedGrid
        itemCount={episodesList.length}
        itemHeight={ANIME_CARD_HEIGHT}
        itemWidth={ANIME_CARD_WIDTH}
        overscan={2}
        forceRows={(rows) =>
          isFetchingEpisodes ? rows + 3 : hasMoreEpisodes ? rows + 1 : rows
        }
        loader={() => {
          if (hasMoreEpisodes && !isFetchingEpisodes) {
            void fetchEpisodes(animeId);
          }
        }}
        component={(isLoaderRow, itemIndex) => {
          if (isLoaderRow) {
            return <EpisodeCard />;
          } else {
            const episode = episodesList.at(itemIndex);
            return episode ? (
              <EpisodeCard episode={itemIndex + 1} />
            ) : (
              <EpisodeCard className="invisible" />
            );
          }
        }}
      />
    </div>
  );
};

export default WatchDetailPage;
