import { Anime } from "@dady8889/jikan-ts";
import { Skeleton } from "./ui/skeleton";

const getTitle = (anime: Anime) => {
  return anime.titles.length > 0
    ? anime.titles[0].title
    : (anime.title_english ?? anime.title_japanese);
};

const cardSize = "min-h-[335px] min-w-[225px] max-h-[335px] max-w-[225px]";

export const AnimeCard = ({
  className,
  anime,
}: {
  className?: string;
  anime?: Anime;
}) => {
  if (!anime) {
    return <Skeleton className={`${className} ${cardSize}`} />;
  }
  return (
    <div
      id={`${anime.mal_id}`}
      className={`${className} text-primary-foreground relative ${cardSize} overflow-hidden`}
    >
      <div
        className={`absolute rounded-xl top-0 left-0 ${cardSize} bg-gradient-to-t from-black via-transparent`}
      ></div>
      <img
        className="z-0 rounded-xl w-auto h-full"
        src={anime.images.jpg.image_url}
      />
      <p className="absolute text-shadow-sm shadow-black text-xl text-center z-1 bottom-0 left-0 right-0 p-5">
        {getTitle(anime)}
      </p>
    </div>
  );
};
