import { Input } from "@/components/ui/input";
import { TOKENS } from "@/services/ioc";
import { Anime, JikanResponse } from "@dady8889/jikan-ts";
import { useInjection } from "brandi-react";
import { useCallback, useState } from "react";
import { AnimeCard } from "@/components/animeCard";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { useDebouncedCallback } from "use-debounce";

const BrowsePage = () => {
  const [foundAnime, setFoundAnime] = useState<JikanResponse<Anime[]> | null>({
    data: [],
  });

  const [loading, setLoading] = useState(false);

  const jikanService = useInjection(TOKENS.jikanService);
  const handleChange = useDebouncedCallback(
    useCallback(
      async (animeName: string) => {
        if (!animeName) {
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
          })
          .catch((reason) => {
            console.error(reason);
            return null;
          });

        if (!response) {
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

        setLoading(false);
        setFoundAnime(response);
      },
      [jikanService]
    ),
    500
  );

  return (
    <>
      <Input
        className="mb-5"
        placeholder="Search MyAnimeList..."
        onChange={async (e) => {
          // If the input is empty, skip loading
          if (e.currentTarget.value.trim()) {
            setLoading(true);
            await handleChange(e.currentTarget.value);
          } else {
            setLoading(false);
            setFoundAnime({ data: [] });
          }
        }}
      />

      <ScrollArea>
        <div className="flex flex-wrap gap-3 justify-center">
          {loading ? (
            Array.from({ length: 8 }).map((_, index) => (
              <AnimeCard key={index} />
            ))
          ) : foundAnime ? (
            foundAnime.data.map((anime) => (
              <AnimeCard anime={anime} key={anime.mal_id} />
            ))
          ) : (
            <></>
          )}
        </div>
        <ScrollBar orientation="vertical" />
      </ScrollArea>
    </>
  );
};

export default BrowsePage;
