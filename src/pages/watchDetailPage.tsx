import { ANIME_CARD_HEIGHT, ANIME_CARD_WIDTH } from "@/components/animeCard";
import { EpisodeCard } from "@/components/episodeCard";
import { FloatingNav } from "@/components/nav/floatingNav";
import { ReturnNavButton } from "@/components/nav/returnNavButton";
import { VirtualizedGrid } from "@/components/virtualizedGrid";
import { useGetAnime } from "@/hooks/useGetAnime";
import { useGetEpisodes } from "@/hooks/useGetEpisodes";
import { watchDetailRoute } from "@/routes";
import { TOKENS } from "@/services/ioc";
import { AnimeSettingStore, EpisodeStore } from "@/services/storeService";
import { useInjection } from "brandi-react";
import { useEffect, useState } from "react";

interface Episode {
  id: number;
  mal_id?: number;
  url?: string;
  title_en?: string;
  title_jp?: string;
  episodeStore?: EpisodeStore;
}

const WatchDetailPage = () => {
  const storeService = useInjection(TOKENS.storeService);
  const nyaaService = useInjection(TOKENS.nyaaService);
  const { id } = watchDetailRoute.useParams();
  const animeId = parseInt(id);
  const [actualEpisodeList, setActualEpisodeList] = useState<Episode[]>([]);
  const [animeSetting, setAnimeSetting] = useState<AnimeSettingStore>({
    malId: animeId,
    mappingType: "single",
  });

  const { anime, error: animeError, fetch: fetchAnime } = useGetAnime(animeId);
  const {
    itemList: episodeList,
    error: episodeError,
    fetchNextPage: fetchEpisodes,
    hasNextPage: hasMoreEpisodes,
    isFetching: isFetchingEpisodes,
  } = useGetEpisodes();

  useEffect(() => {
    void fetchAnime();
    void fetchEpisodes(animeId);
    void storeService.getAnimeSetting(animeId).then((x) => {
      if (x) {
        setAnimeSetting(x);
      }
    });
  }, [id]);

  useEffect(() => {
    const animeEpisodeCount = anime?.episodes ?? 0;
    const animeEpisodeList = episodeList.map(
      (ep, idx): Episode => ({
        id: idx + 1,
        mal_id: ep.mal_id,
        title_en: ep.title,
        title_jp: ep.title_romanji,
      }),
    );
    const episodesFetchCount = animeEpisodeList.length;

    if (episodesFetchCount < animeEpisodeCount) {
      for (
        let i = episodesFetchCount + 1;
        i <= animeEpisodeCount - episodesFetchCount;
        i++
      ) {
        animeEpisodeList.push({
          id: i,
        });
      }
    }

    void storeService.getAnimeEpisodes(animeId).then((storedEpisodes) => {
      const allDataList = animeEpisodeList.map((ep) => {
        return {
          ...ep,
          episodeStore: storedEpisodes.find(
            (storedEp) => storedEp.episodeId === ep.id,
          ),
        };
      });

      setActualEpisodeList(allDataList);
    });
  }, [anime, episodeList]);

  return (
    <div className="flex flex-col p-5 overflow-hidden">
      <FloatingNav>
        <ReturnNavButton />
      </FloatingNav>
      {animeError && (
        <div className="bg-destructive text-destructive-foreground text-center mb-5">
          {animeError.message}
        </div>
      )}
      {episodeError && (
        <div className="bg-destructive text-destructive-foreground text-center mb-5">
          {episodeError.message}
        </div>
      )}
      <VirtualizedGrid
        itemCount={actualEpisodeList.length}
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
            return <EpisodeCard malId={animeId} />;
          } else {
            const episode = actualEpisodeList.at(itemIndex);
            return episode ? (
              <EpisodeCard
                malId={animeId}
                episode={episode.id}
                title={episode.title_en}
                searchText={
                  animeSetting.searchString &&
                  nyaaService.parseSearchString(
                    animeSetting.searchString,
                    episode.id,
                  )
                }
                imageUrl={anime?.images.jpg.image_url}
                magnetUri={episode.episodeStore?.magnetUri}
              />
            ) : (
              <EpisodeCard malId={animeId} className="invisible" />
            );
          }
        }}
      />
    </div>
  );
};

export default WatchDetailPage;
