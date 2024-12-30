import { Anime } from "@dady8889/jikan-ts";
import { Skeleton } from "./ui/skeleton";

const getTitle = (anime: Anime) => {
  return anime.titles.length > 0
    ? anime.titles[0].title
    : (anime.title_english ?? anime.title_japanese);
};

export const ANIME_CARD_HEIGHT = 335;
export const ANIME_CARD_WIDTH = 225;

const cardSize = `min-h-[${ANIME_CARD_HEIGHT}px] min-w-[${ANIME_CARD_WIDTH}px] max-h-[${ANIME_CARD_HEIGHT}px] max-w-[${ANIME_CARD_WIDTH}px]`;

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
        className="z-0 rounded-xl w-full h-full object-cover"
        src={anime.images.jpg.image_url}
      />
      <p className="absolute text-shadow-sm shadow-black text-xl text-center z-1 bottom-0 left-0 right-0 p-5">
        {getTitle(anime)}
      </p>
    </div>
  );
};
