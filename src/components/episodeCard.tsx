import { cn } from "@/lib/utils";
import { cardSize } from "./animeCard";
import { Skeleton } from "./ui/skeleton";
import { Link } from "@tanstack/react-router";

export const EpisodeCard = ({
  episode,
  className,
  title,
}: {
  episode?: number;
  className?: string;
  title?: string;
}) => {
  if (!episode) {
    return (
      <Skeleton className={cn(className, "rounded-xl")} style={cardSize} />
    );
  }
  return (
    <Link
      to="."
      className={cn(
        className,
        "flex flex-col justify-center bg-primary text-primary-foreground rounded-xl",
      )}
      style={cardSize}
    >
      <p className="flex-1 text-shadow-sm shadow-primary text-xl text-center z-1 bottom-0 left-0 right-0 p-5">
        EP {episode}
      </p>
      {title ? (
        <p className="text-shadow-sm shadow-primary text-xl text-center z-1 bottom-0 left-0 right-0 p-5">
          {title}
        </p>
      ) : (
        <></>
      )}
    </Link>
  );
};
