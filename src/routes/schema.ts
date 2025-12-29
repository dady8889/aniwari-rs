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

export const searchTextSchema = v.object({
  searchText: v.optional(v.string()),
});

export const searchTextParser = <T>(search: T) =>
  v.parse(searchTextSchema, search);

export const magnetUriSchema = v.object({
  magnetUri: v.optional(v.string()),
});

export const magnetUriParser = <T>(search: T) =>
  v.parse(magnetUriSchema, search);
