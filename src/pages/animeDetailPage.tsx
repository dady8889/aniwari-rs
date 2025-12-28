import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetAnime } from "@/hooks/useGetAnime";
import { getTitle } from "@/lib/utils";
import { animeDetailRoute } from "@/routes";
import { TOKENS } from "@/services/ioc";
import { useInjection } from "brandi-react";
import React, { useCallback, useEffect, useState } from "react";
import { ReturnNavButton } from "@/components/nav/returnNavButton";
import { FloatingNav } from "@/components/nav/floatingNav";
import { cardSize } from "@/components/animeCard";
import { RemoveNavButton } from "@/components/nav/removeNavButton";
import { AddNavButton } from "@/components/nav/addNavButton";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";

const AnimeDetailPage = () => {
  const storeService = useInjection(TOKENS.storeService);
  const { id } = animeDetailRoute.useParams();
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
    <ScrollArea className="pl-26 mt-auto mb-auto overflow-auto">
      {error && (
        <div className="bg-destructive text-destructive-foreground text-center mb-5">
          {error.message}
        </div>
      )}
      {
        <>
          <FloatingNav>
            <ReturnNavButton />
            {alreadyAdded ? (
              <RemoveNavButton onClick={handleRemoveFromList} />
            ) : (
              <AddNavButton onClick={handleAddToList} />
            )}
          </FloatingNav>

          {isFetching ? (
            <Skeleton className="w-3/4 h-10 m-5" />
          ) : (
            <p className="text-shadow-sm shadow-secondary text-3xl align-baseline m-5">
              {anime && getTitle(anime)}
            </p>
          )}

          <Separator orientation="horizontal" />

          <div className="flex gap-5 p-5 w-full">
            <div className="flex flex-col gap-5 w-3/4 2xl:max-w-11/12">
              <div className="flex gap-2">
                {isFetching ? (
                  <>
                    <Skeleton className="h-6 w-16" />
                    <Skeleton className="h-6 w-16" />
                    <Skeleton className="h-6 w-16" />
                  </>
                ) : (
                  anime &&
                  anime.genres.map((genre) => (
                    <Badge key={genre.mal_id}>{genre.name}</Badge>
                  ))
                )}
              </div>

              {isFetching ? (
                <>
                  <Skeleton className="h-75 w-full" />
                  <Skeleton className="h-32 w-87" />
                </>
              ) : (
                <>
                  <p className="text-ellipsis text-balance">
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
            </div>
            <div className="flex justify-center w-1/4">
              {isFetching ? (
                <Skeleton style={cardSize} />
              ) : (
                anime && (
                  <img
                    className="rounded-xl"
                    style={cardSize}
                    src={anime.images.jpg.image_url}
                  />
                )
              )}
            </div>
          </div>
        </>
      }
      <ScrollBar orientation="vertical" />
    </ScrollArea>
  );
};

export default AnimeDetailPage;
