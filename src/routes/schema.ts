import * as v from "valibot";

export const animeIdSchema = v.object({
  animeId: v.pipe(v.string(), v.toNumber()),
});

export const animeIdParser = <T>(params: T) => v.parse(animeIdSchema, params);

export const episodeIdSchema = v.object({
  episodeId: v.pipe(v.string(), v.toNumber()),
});

export const episodeIdParser = <T>(params: T) =>
  v.parse(episodeIdSchema, params);

export const episodeIdOptionalSchema = v.object({
  episodeId: v.pipe(v.optional(v.string()), v.toNumber()),
});

export const episodeIdOptionalParser = <T>(params: T) =>
  v.parse(episodeIdOptionalSchema, params);


export const searchTextSchema = v.object({
  searchText: v.optional(v.string()),
  isBatch: v.optional(v.boolean()),
});

export const searchTextParser = <T>(search: T) =>
  v.parse(searchTextSchema, search);

export const magnetUriSchema = v.object({
  magnetUri: v.optional(v.string()),
  isBatch: v.optional(v.boolean()),
});

export const magnetUriParser = <T>(search: T) =>
  v.parse(magnetUriSchema, search);

export const watchlistSearchSchema = v.object({
  sortBy: v.optional(v.picklist(["name", "watched", "missing", "released"])),
  sortOrder: v.optional(v.picklist(["asc", "desc"])),
  filter: v.optional(v.picklist(["visible", "completed", "hidden"])),
});

export type WatchlistSearch = v.InferOutput<typeof watchlistSearchSchema>;

export const watchlistSearchParser = <T>(search: T) =>
  v.parse(watchlistSearchSchema, search);

export const scheduleSearchSchema = v.object({
  year: v.optional(v.number()),
  season: v.optional(v.string()),
  tags: v.optional(v.array(v.string())),
});

export const scheduleSearchParser = <T>(search: T) =>
  v.parse(scheduleSearchSchema, search);
