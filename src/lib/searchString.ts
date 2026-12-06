/**
 * Nyaa search strings of an anime contain an episode placeholder:
 *
 * - `@ep` is the episode number padded to two digits (`03`),
 * - `@EP` is the episode number without padding (`3`),
 * - either may carry an offset, `@ep+N`, for shows whose releases keep
 *   counting episodes across seasons.
 */
const PLACEHOLDER = /@(ep|EP)(?:\+(\d+))?/g;

/** Fills every placeholder in `searchString` for the given episode. */
export const parseSearchString = (
  searchString: string,
  episode: number,
): string =>
  searchString.replace(PLACEHOLDER, (_match, numberType, addStr) => {
    let episodeIndex = episode;
    if (addStr) {
      episodeIndex += parseInt(addStr as string, 10);
    }
    return numberType === "ep"
      ? episodeIndex.toString().padStart(2, "0")
      : episodeIndex.toString();
  });

/** Drops every placeholder, leaving the search string for a batch torrent. */
export const parseBatchSearchString = (searchString: string): string =>
  searchString.replace(PLACEHOLDER, "").replace(/\s+/g, " ").trim();
