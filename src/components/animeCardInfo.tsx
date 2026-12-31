import { useScheduleTimeZone } from "@/hooks/useScheduleTimeZone";
import {
  formatAiringDay,
  formatEpisodes,
  formatSeason,
  getAiredEpisodes,
} from "@/lib/animeInfo";
import { getAnimeTags, MAX_CARD_TAGS } from "@/lib/animeTags";
import { cn } from "@/lib/utils";
import type { AnimeInfo } from "@/services/anime/types";

/** Progress of an anime in the watchlist. */
export interface WatchProgress {
  watched: number;
  /** Number of episodes set by the user, instead of the one in the metadata. */
  total?: number;
}

/** The quiet line under the title, e.g. "3 / 12 · Mon · Fall 2026". */
export const AnimeCardMeta = ({
  info,
  progress,
  hideDay,
  className,
}: {
  info?: AnimeInfo;
  progress?: WatchProgress;
  hideDay?: boolean;
  className?: string;
}) => {
  const timeZone = useScheduleTimeZone();
  const total = progress?.total ?? info?.episodes;
  const parts = [
    progress &&
      (total ? `${progress.watched} / ${total}` : `${progress.watched} watched`),
    info && !hideDay && formatAiringDay(info, timeZone),
    info && formatSeason(info),
  ].filter(Boolean);

  return (
    <p
      className={cn(
        "absolute z-1 bottom-2.5 inset-x-0 px-3 truncate text-center text-xs font-medium tabular-nums text-primary-foreground/70 pointer-events-none",
        className,
      )}
    >
      {parts.join(" · ")}
    </p>
  );
};

/** Episodes and tags, shown on top of the darkened cover. */
export const AnimeCardDetails = ({
  info,
  progress,
  className,
  tagsClassName,
}: {
  info: AnimeInfo;
  progress?: WatchProgress;
  className?: string;
  /** Limits the height of the tags to whole rows. */
  tagsClassName?: string;
}) => {
  const episodes = [
    progress &&
      !(info.status === "upcoming" && progress.watched === 0) &&
      `${progress.watched} watched`,
    formatEpisodes(info, progress?.total ?? info.episodes),
  ].filter(Boolean);
  const tags = getAnimeTags(info).slice(0, MAX_CARD_TAGS);

  return (
    <div
      className={cn(
        "absolute inset-x-0 px-3 flex flex-col items-center gap-2 text-xs font-medium pointer-events-none",
        className,
      )}
    >
      {episodes.length > 0 && (
        <p className="max-w-full truncate tabular-nums">
          {episodes.join(" · ")}
        </p>
      )}
      {tags.length > 0 && (
        <ul
          className={cn(
            "flex flex-wrap justify-center gap-1 overflow-hidden",
            tagsClassName,
          )}
        >
          {tags.map((tag) => (
            // solid shapes are buttons, so the tags are only tinted
            <li
              key={tag}
              className="flex h-5 max-w-full items-center rounded-md bg-primary-foreground/20 px-2"
            >
              <span className="truncate">{tag}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

/** A line on the bottom edge: watched on top of aired on top of all episodes. */
export const AnimeCardProgress = ({
  info,
  progress,
  className,
}: {
  info?: AnimeInfo;
  progress: WatchProgress;
  className?: string;
}) => {
  const aired = info && getAiredEpisodes(info)?.count;
  const total = progress.total ?? info?.episodes ?? aired;
  if (!total) return null;

  const width = (count: number) => `${Math.min(1, count / total) * 100}%`;
  return (
    <div
      className={cn(
        "absolute z-1 bottom-0 inset-x-0 h-1 bg-primary-foreground/20 pointer-events-none",
        className,
      )}
    >
      {!!aired && (
        <div
          className="absolute inset-y-0 left-0 bg-primary-foreground/40"
          style={{ width: width(aired) }}
        />
      )}
      <div
        className="absolute inset-y-0 left-0 bg-primary-foreground"
        style={{ width: width(progress.watched) }}
      />
    </div>
  );
};
