import { Input } from "@/components/ui/input";
import { TOKENS } from "@/services/ioc";
import { Label } from "@radix-ui/react-label";
import { Anime, JikanResponse } from "@dady8889/jikan-ts";
import { useInjection } from "brandi-react";
import { useState, useCallback } from "react";

const BrowsePage = () => {
  const [foundAnime, setFoundAnime] = useState<JikanResponse<Anime[]>>({
    data: [],
  });

  const jikanService = useInjection(TOKENS.jikanService);
  const handleChange = useCallback(
    async (animeName: string) => {
      const response = await jikanService.client().anime.getAnimeSearch({
        q: animeName,
      });
      setFoundAnime(response);
    },
    [jikanService]
  );

  return (
    <>
      <Input
        placeholder="Search MyAnimeList..."
        onChange={(e) => handleChange(e.currentTarget.value)}
      />

      <div>
        {foundAnime.data &&
          foundAnime.data.map((anime) => (
            <Label key={anime.mal_id}>{anime.title}</Label>
          ))}
      </div>
    </>
  );
};

export default BrowsePage;
