import type {
  AnimeListStore,
  AnimeSettingStore,
  EpisodeStore,
} from "@/services/storeService";

/**
 * - `visible`: everything that is not hidden,
 * - `completed`: every episode is watched, hidden or not,
 * - `hidden`: hidden by the user, or automatically because it is completed.
 */
export type WatchlistFilter = "visible" | "completed" | "hidden";

/**
 * Whether every episode of an anime is watched. An unknown number of episodes
 * never counts, as there may be more to come.
 */
export const isCompleted = (
  watchedIds: ReadonlySet<number> | undefined,
  episodeCount: number | undefined,
): boolean => {
  if (!episodeCount || !watchedIds) return false;
  let watched = 0;
  for (const id of watchedIds) {
    if (id <= episodeCount) watched++;
  }
  return watched >= episodeCount;
};

/** Ids of the watched episodes by anime. */
export const getWatchedIds = (
  episodes: EpisodeStore[],
): Map<number, Set<number>> => {
  const watched = new Map<number, Set<number>>();
  for (const { malId, episodeId, whenFinished } of episodes) {
    if (!whenFinished) continue;
    const ids = watched.get(malId) ?? new Set<number>();
    watched.set(malId, ids.add(episodeId));
  }
  return watched;
};

/** Ids of the completed anime. The user's episode count wins over the API's. */
export const getCompletedIds = (
  animeList: AnimeListStore[],
  settings: AnimeSettingStore[],
  episodes: EpisodeStore[],
  getEpisodeCount: (malId: number) => number | undefined,
): Set<number> => {
  const watched = getWatchedIds(episodes);
  const overrides = new Map(
    settings.map((s) => [s.malId, s.episodeCountOverride]),
  );
  return new Set(
    animeList
      .map((anime) => anime.malId)
      .filter((malId) =>
        isCompleted(
          watched.get(malId),
          overrides.get(malId) ?? getEpisodeCount(malId),
        ),
      ),
  );
};

/** Completed anime are hidden unless the user decided otherwise. */
export const isHidden = (
  { visibility }: Pick<AnimeListStore, "visibility">,
  completed: boolean,
): boolean => (visibility ? visibility === "hidden" : completed);

/**
 * The visibility to store for hiding or showing an anime. It is only a decision
 * of the user if it differs from what happens anyway; otherwise the anime keeps
 * following its completion.
 */
export const getVisibility = (
  hide: boolean,
  completed: boolean,
): AnimeListStore["visibility"] => {
  if (hide === completed) return undefined;
  return hide ? "hidden" : "visible";
};

export const matchesFilter = (
  anime: Pick<AnimeListStore, "visibility">,
  completed: boolean,
  filter: WatchlistFilter,
): boolean => {
  if (filter === "completed") return completed;
  return isHidden(anime, completed) === (filter === "hidden");
};
