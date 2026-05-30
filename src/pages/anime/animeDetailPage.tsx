import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { useGetAnime } from "@/hooks/useGetAnime";
import { usePreferredTitle } from "@/hooks/usePreferredTitle";
import { getTitle } from "@/lib/utils";
import { TOKENS } from "@/services/tokens";
import { useInjection } from "brandi-react";
import React, { useCallback, useEffect, useState } from "react";
import { ReturnNavButton } from "@/components/nav/returnNavButton";
import { FloatingNav } from "@/components/nav/floatingNav";
import { useCardSize } from "@/components/animeCard";
import { RemoveNavButton } from "@/components/nav/removeNavButton";
import { AddNavButton } from "@/components/nav/addNavButton";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { LinkNavButton } from "@/components/nav/linkNavButton";
import { ErrorEmpty } from "@/components/errorEmpty";
import { animeDetailRoute } from "@/routes/anime";
import { useAnimeStore } from "@/hooks/useAnimeStore";
import { useWatchedCount } from "@/hooks/useWatchedCount";

const AnimeDetailPage = () => {
  const cardSize = useCardSize();
  const storeService = useInjection(TOKENS.storeService);
  const { animeId } = animeDetailRoute.useParams();
  const { anime, error, isFetching } = useGetAnime(animeId);
  const { animeStore } = useAnimeStore(animeId);
  const { watchedCount } = useWatchedCount(animeId);
  const { preferredTitle } = usePreferredTitle(anime);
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
      titleVariants: Object.fromEntries(
        anime.titles.map((t) => [t.type, t.title]),
      ),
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
    setAlreadyAdded(!!animeStore);
  }, [animeStore]);

  return error ? (
    <ErrorEmpty error={error} />
  ) : (
    <ScrollArea className="pl-26 mt-auto mb-auto overflow-hidden">
      <FloatingNav>
        <ReturnNavButton />
        {alreadyAdded ? (
          <RemoveNavButton onClick={handleRemoveFromList} />
        ) : (
          <AddNavButton onClick={handleAddToList} />
        )}
        <LinkNavButton link={anime?.url ?? ""} />
      </FloatingNav>

      <div className="grid grid-flow-row grid-cols-[minmax(auto,600px)_auto] gap-5 self-center justify-self-center">
        <div className="col-span-2">
          {isFetching || preferredTitle === undefined ? (
            <Skeleton className="w-3/4 h-10 m-5" />
          ) : (
            <p className="text-shadow-sm shadow-secondary text-3xl align-baseline m-5">
              {preferredTitle}
            </p>
          )}
          <Separator orientation="horizontal" />
        </div>

        <div className="flex flex-col gap-5 ms-5">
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
            <div className="grid grid-flow-row grid-cols-[auto_1fr] gap-x-5 gap-y-1">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-5 w-16" />
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-5 w-20" />
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-5 w-28" />
            </div>
          ) : (
            anime && (
              <div className="grid grid-flow-row grid-cols-[auto_1fr] gap-x-5 gap-y-1 text-sm">
                <p className="text-muted-foreground">Episodes</p>
                <p>
                  {watchedCount} watched /{" "}
                  {anime.episodes != null ? anime.episodes : "?"} total
                </p>
                <p className="text-muted-foreground">Season</p>
                <p>
                  {anime.season
                    ? `${anime.season.charAt(0).toUpperCase()}${anime.season.slice(1)} ${anime.year}`
                    : anime.year
                      ? String(anime.year)
                      : "—"}
                </p>
                <p className="text-muted-foreground">Broadcast</p>
                <p>{anime.broadcast?.day ?? "—"}</p>
              </div>
            )
          )}

          {isFetching ? (
            <>
              <Skeleton className="h-75 w-full" />
              <Skeleton className="h-32 w-1/2" />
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

        <div className="flex">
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

      <ScrollBar orientation="vertical" />
    </ScrollArea>
  );
};

export default AnimeDetailPage;
