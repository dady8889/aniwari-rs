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
