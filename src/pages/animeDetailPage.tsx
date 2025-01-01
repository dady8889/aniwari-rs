import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetAnime } from "@/hooks/useGetAnime";
import { getTitle } from "@/lib/utils";
import { animeDetailRoute } from "@/routes";
import { TOKENS } from "@/services/ioc";
import { Link, useSearch } from "@tanstack/react-router";
import { useInjection } from "brandi-react";
import React, { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

const AnimeDetailPage = () => {
  const storeService = useInjection(TOKENS.storeService);
  const { id } = animeDetailRoute.useParams();
  const searchParams: { returnUrl?: string } = useSearch({ strict: false });
  const animeId = parseInt(id);
  const { anime, error, isFetching, fetch } = useGetAnime(animeId);
  const [alreadyAdded, setAlreadyAdded] = useState(false);

  const handleAddToList = useCallback(async () => {
    if (!anime) {
      return;
    }
    await storeService.addAnimeToList({
      malId: anime.mal_id,
      title: getTitle(anime),
      imageUrl: anime.images.jpg.image_url,
      hidden: false,
    });
    setAlreadyAdded(true);
  }, [anime]);

  const handleRemoveFromList = useCallback(async () => {
    if (!anime) {
      return;
    }
    await storeService.removeAnimeFromList(anime.mal_id);
    setAlreadyAdded(false);
  }, [anime]);

  useEffect(() => {
    void fetch();
  }, [id]);

  useEffect(() => {
    storeService.getAnimeList().then((animeList) => {
      setAlreadyAdded(animeList.some((a) => a.malId === animeId));
    }, console.error);
  }, []);

  return (
    <>
      {error && (
        <div className="bg-destructive text-destructive-foreground text-center mb-5">
          {error.message}
        </div>
      )}
      {
        <>
          {isFetching ? (
            <div className="flex flex-col bg-primary w-full h-[25%] p-5 justify-end">
              <Skeleton className="z-0 bg-secondary rounded-xl w-3/4 h-10" />
            </div>
          ) : (
            <div className="bg-primary text-primary-foreground relative overflow-hidden w-full h-[25%]">
              <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-t from-primary via-transparent"></div>
              {anime && (
                <img
                  className="z-0 w-full h-full object-cover"
                  src={anime.images.jpg.image_url}
                />
              )}
              <p className="absolute text-shadow-sm shadow-primary text-3xl text-left z-1 bottom-0 left-0 right-0 p-5">
                {anime && getTitle(anime)}
              </p>
            </div>
          )}

          <Separator orientation="horizontal" />
          <div className="relative flex flex-col flex-grow gap-5 bg-primary text-primary-foreground p-5">
            <div className="flex gap-2">
              {isFetching ? (
                <Skeleton className="bg-secondary h-6 w-1/3" />
              ) : (
                anime &&
                anime.genres.map((genre) => (
                  <Badge key={genre.mal_id} variant={"secondary"}>
                    {genre.name}
                  </Badge>
                ))
              )}
            </div>

            {isFetching ? (
              <Skeleton className="bg-secondary h-1/3 w-3/4" />
            ) : (
              <>
                <p className="overflow-ellipsis text-balance">
                  {anime && anime.synopsis}
                </p>
                <h2 className="text-xl text-left">Alternative names</h2>
                <div className="grid grid-flow-row grid-cols-[auto_1fr] gap-x-5">
                  {anime &&
                    anime.titles.map((title) => (
                      <React.Fragment key={title.type + title.title}>
                        <p>{title.type}</p>
                        <p>{title.title}</p>
                      </React.Fragment>
                    ))}
                </div>
              </>
            )}
            <div className="flex absolute bottom-0 right-0 bg-secondary m-5 rounded-md">
              {searchParams.returnUrl && (
                <Button variant="secondary" asChild>
                  <Link to={searchParams.returnUrl}>Go back</Link>
                </Button>
              )}
              <Separator orientation="vertical" />
              {alreadyAdded ? (
                <Button variant="secondary" onClick={handleRemoveFromList}>
                  <Trash2 />
                  Remove
                </Button>
              ) : (
                <Button variant="secondary" onClick={handleAddToList}>
                  <Plus />
                  Add
                </Button>
              )}
            </div>
          </div>
        </>
      }
    </>
  );
};

export default AnimeDetailPage;
