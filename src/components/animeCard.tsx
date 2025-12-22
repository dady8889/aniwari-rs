import { Skeleton } from "./ui/skeleton";
import { cn } from "@/lib/utils";
import { TOKENS } from "@/services/ioc";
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
  returnUrl,
  watchable,
}: {
  title?: string;
  malId?: number;
  imageUrl?: string;
  className?: string;
  returnUrl?: string;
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
          "text-primary-foreground relative overflow-hidden",
        )}
        style={cardSize}
      >
        {body}
      </div>
    ) : (
      <Link
        to="/anime/$id"
        params={{ id: malId.toString() }}
        search={{ returnUrl }}
        className={cn(
          className,
          "text-primary-foreground relative overflow-hidden",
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
      <Link
        to="/anime/$id"
        params={{ id: malId.toString() }}
        search={{ returnUrl }}
      >
        <p className="absolute text-shadow-sm shadow-primary text-xl text-center z-1 bottom-0 left-0 right-0 p-5">
          {title}
        </p>
      </Link>

      {watchable && (
        <div className="absolute rounded-xl top-0 left-0 h-full w-full bg-primary/60 hover:opacity-100 opacity-0">
          <button
            className="absolute top-0 left-0 bg-secondary h-[75px] w-[75px] rounded-tl-xl -m-px"
            style={{
              clipPath: "polygon(0 100%, 100% 0, 0 0)",
            }}
          >
            <Settings className="absolute text-secondary-foreground top-0 left-0 m-[5px] h-[32px] w-[32px]" />
          </button>
          <button
            onClick={async (e) => {
              e.preventDefault();
              await handleDelete();
            }}
            className="cursor-pointer absolute top-0 right-0 bg-secondary h-[75px] w-[75px] rounded-tr-xl -m-px"
            style={{
              clipPath: "polygon(100% 100%, 0 0, 100% 0)",
            }}
          >
            <Trash2 className="absolute text-secondary-foreground top-0 right-0 m-[5px] h-[32px] w-[32px]" />
          </button>
          <Link
            to="/watch/$id"
            params={{ id: malId.toString() }}
            className="absolute flex justify-center m-auto top-1/2 left-1/2 bg-secondary h-[64px] w-[64px] transform -translate-x-1/2 -translate-y-1/2 rounded-xl"
          >
            <Play className="text-secondary-foreground m-auto h-[32px] w-[32px]" />
          </Link>
        </div>
      )}
    </>,
  );
};
