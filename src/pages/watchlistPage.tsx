import { AnimeCard } from "@/components/animeCard";
import { TOKENS } from "@/services/ioc";
import { AnimeListStore } from "@/services/storeService";
import { useInjection } from "brandi-react";
import { useEffect, useState } from "react";

const WatchlistPage = () => {
  const storeService = useInjection(TOKENS.storeService);
  const [animeList, setAnimeList] = useState<AnimeListStore[]>([]);

  useEffect(() => {
    storeService.getAnimeList().then(setAnimeList, console.error);
  });

  return (
    <>
      {animeList.map((anime) => (
        <AnimeCard
          key={anime.malId}
          anime={{
            mal_id: anime.malId,
            titles: [{ title: anime.title, type: "Default" }],
            images: { jpg: { image_url: anime.imageUrl } },
          }}
        />
      ))}
    </>
  );
};

export default WatchlistPage;
