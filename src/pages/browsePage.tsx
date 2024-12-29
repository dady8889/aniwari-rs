import { Input } from "@/components/ui/input";
import { TOKENS } from "@/services/ioc";
import { Anime, JikanResponse } from "@dady8889/jikan-ts";
import { useInjection } from "brandi-react";
import { useState, useCallback } from "react";
import { AnimeCard } from "@/components/animeCard";

const BrowsePage = () => {
  const [foundAnime, setFoundAnime] = useState<JikanResponse<Anime[]> | null>({
    data: [],
  });

  const jikanService = useInjection(TOKENS.jikanService);
  const handleChange = useCallback(
    async (animeName: string) => {
      if (!animeName) {
        setFoundAnime({ data: [] });
        return;
      }

      const response = await jikanService
        .client()
        .anime.getAnimeSearch({
          q: animeName,
          sort: "desc",
          order_by: "mal_id",
        })
        .catch((reason) => {
          console.error(reason);
          return null;
        });

      if (!response) {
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

      setFoundAnime(response);
    },
    [jikanService]
  );

  return (
    <>
      <Input
        className="mb-5"
        placeholder="Search MyAnimeList..."
        onChange={(e) => handleChange(e.currentTarget.value)}
      />

      <div className="flex flex-wrap gap-3 justify-center">
        {foundAnime &&
          foundAnime.data.map((anime) => (
            <AnimeCard className="flex-1" anime={anime} key={anime.mal_id} />
          ))}
      </div>
    </>
  );
};

export default BrowsePage;
