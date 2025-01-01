import { Skeleton } from "./ui/skeleton";
import { cn } from "@/lib/utils";
import { Link } from "@tanstack/react-router";

export const ANIME_CARD_HEIGHT = 335;
export const ANIME_CARD_WIDTH = 225;

const cardSize: React.CSSProperties = {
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
}: {
  title?: string;
  malId?: number;
  imageUrl?: string;
  className?: string;
  returnUrl?: string;
}) => {
  if (!malId) {
    return (
      <Skeleton className={cn(className, "rounded-xl")} style={cardSize} />
    );
  }
  return (
    <Link
      to="/anime/$id"
      params={{ id: malId.toString() }}
      search={{ returnUrl }}
      className={cn(
        className,
        "text-primary-foreground relative overflow-hidden"
      )}
      style={cardSize}
    >
      <div className="absolute rounded-xl top-0 left-0 h-full w-full bg-gradient-to-t from-primary via-transparent"></div>
      <img
        className="z-0 rounded-xl h-full w-full object-cover"
        src={imageUrl}
      />
      <p className="absolute text-shadow-sm shadow-primary text-xl text-center z-1 bottom-0 left-0 right-0 p-5">
        {title}
      </p>
    </Link>
  );
};
