/**
 * Offline mode support.
 *
 * When offline mode is enabled in the settings the app must not perform any
 * API request: metadata providers, Nyaa and MyAnimeList are all off limits and
 * only locally cached or stored data may be used.
 */

/**
 * Episode count assumed for an anime while offline when neither the user nor
 * the cache knows any better.
 */
export const DEFAULT_OFFLINE_EPISODE_COUNT = 12;

/** Thrown instead of performing a request while offline mode is enabled. */
export class OfflineError extends Error {
  constructor(what = "This data") {
    super(`${what} is not available while offline mode is enabled.`);
    this.name = "OfflineError";
  }
}

/**
 * Resolves how many episodes an anime should show.
 *
 * The user's override always wins, followed by the count reported by the
 * metadata provider (which may come from the cache). Offline mode can have
 * neither, so it falls back to the highest locally stored episode and finally
 * to {@link DEFAULT_OFFLINE_EPISODE_COUNT}.
 */
export const resolveEpisodeCount = ({
  override,
  fetched,
  stored = 0,
  offlineMode,
}: {
  override?: number;
  fetched?: number;
  stored?: number;
  offlineMode: boolean;
}): number => {
  const known = override ?? fetched;
  if (known !== undefined) {
    return known;
  }
  if (!offlineMode) {
    return 0;
  }
  return stored > 0 ? stored : DEFAULT_OFFLINE_EPISODE_COUNT;
};
