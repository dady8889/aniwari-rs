import { Skeleton } from "./ui/skeleton";
import { cn } from "@/lib/utils";
import { TOKENS } from "@/services/tokens";
import { Link } from "@tanstack/react-router";
import { useInjection } from "brandi-react";
import { Play, Settings, Trash2 } from "lucide-react";
import { useCallback } from "react";

export const ANIME_CARD_HEIGHT = 335;
export const ANIME_CARD_WIDTH = 225;

export const cardSize: React.CSSProperties = {
  minHeight: `${ANIME_CARD_HEIGHT}px`,
  minWidth: `${ANIME_CARD_WIDTH}px`,
  maxHeight: `${ANIME_CARD_HEIGHT}px`,
  maxWidth: `${ANIME_CARD_WIDTH}px`,
};

export const AnimeCard = ({
  title,
  malId,
  imageUrl,
  className,
  watchable,
}: {
  title?: string;
  malId?: number;
  imageUrl?: string;
  className?: string;
  watchable?: boolean;
}) => {
  const storeService = useInjection(TOKENS.storeService);
  const handleDelete = useCallback(async () => {
    if (!malId) {
      return;
    }
    await storeService.removeAnimeFromList(malId);
  }, [malId]);

  if (!malId) {
    return (
      <Skeleton className={cn(className, "rounded-xl")} style={cardSize} />
    );
  }
  const wrapper = (body: JSX.Element) =>
    watchable ? (
      <div
        className={cn(
          className,
          "text-primary-foreground relative overflow-hidden group",
        )}
        style={cardSize}
      >
        {body}
      </div>
    ) : (
      <Link
        to="/anime/$animeId"
        params={{ animeId: malId }}
        className={cn(
          className,
          "text-primary-foreground relative overflow-hidden group",
        )}
        style={cardSize}
      >
        {body}
      </Link>
    );

  return wrapper(
    <>
      <div className="absolute rounded-xl top-0 left-0 h-full w-full bg-linear-to-t from-primary via-transparent"></div>
      <img
        className="z-0 rounded-xl h-full w-full object-cover bg-primary"
        src={imageUrl}
      />
      <Link to="/anime/$animeId" params={{ animeId: malId }}>
        <p className="absolute items-center justify-center text-shadow-sm shadow-primary text-xl text-center z-1 top-0 left-0 right-0 px-5 mt-[100%] min-h-[80px] max-h-[80px] overflow-hidden line-clamp-3">
          {title}
        </p>
      </Link>

      {watchable && (
        <div tabIndex={-1} className="absolute rounded-xl top-0 left-0 h-full w-full bg-primary/60 group-focus-within:opacity-100 group-hover:opacity-100 opacity-0">
          <Link
            to="/anime/$animeId/settings"
            params={{ animeId: malId }}
            className="cursor-pointer absolute top-0 left-0 bg-secondary h-[75px] w-[75px] rounded-tl-xl -m-px"
            style={{
              clipPath: "polygon(0 100%, 100% 0, 0 0)",
            }}
          >
            <Settings className="absolute text-secondary-foreground top-0 left-0 m-[5px] h-[32px] w-[32px]" />
          </Link>
          <button
            onClick={handleDelete}
            className="cursor-pointer absolute top-0 right-0 bg-secondary h-[75px] w-[75px] rounded-tr-xl -m-px"
            style={{
              clipPath: "polygon(100% 100%, 0 0, 100% 0)",
            }}
          >
            <Trash2 className="absolute text-secondary-foreground top-0 right-0 m-[5px] h-[32px] w-[32px]" />
          </button>
          <Link
            to="/anime/$animeId/watch"
            params={{ animeId: malId }}
            className="absolute flex justify-center m-auto top-1/2 left-1/2 bg-secondary h-[64px] w-[64px] transform -translate-x-1/2 -translate-y-1/2 rounded-xl"
          >
            <Play className="text-secondary-foreground m-auto h-[32px] w-[32px]" />
          </Link>
        </div>
      )}
    </>,
  );
};
