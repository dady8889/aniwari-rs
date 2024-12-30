import { Separator } from "@/components/ui/separator";
import { useGetAnime } from "@/hooks/useGetAnime";
import { getTitle } from "@/lib/utils";
import { animeDetailRoute } from "@/routes";
import { useEffect } from "react";

const AnimeDetailPage = () => {
  const { id } = animeDetailRoute.useParams();
  const animeId = parseInt(id);
  const { anime, error, isFetching, fetch } = useGetAnime(animeId);

  useEffect(() => {
    void fetch();
  }, [id]);

  return (
    <>
      {error && (
        <div className="bg-destructive text-destructive-foreground text-center mb-5">
          {error.message}
        </div>
      )}
      {isFetching && <div className="text-center">Loading...</div>}

      {anime && (
        <>
          <div className="text-primary-foreground relative overflow-hidden w-full max-h-[25%]">
            <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-t from-primary via-transparent"></div>
            <img
              className="z-0 w-full h-full object-cover"
              src={anime.images.jpg.image_url}
            />
            <p className="absolute text-shadow-sm shadow-primary text-xl text-left z-1 bottom-0 left-0 right-0 p-5">
              {getTitle(anime)}
            </p>
          </div>
          <Separator orientation="horizontal" />
          <div className="bg-primary text-primary-foreground p-5 h-full">
            <p className="overflow-ellipsis text-balance">{anime.synopsis}</p>
          </div>
          
        </>
      )}
    </>
  );
};

export default AnimeDetailPage;
