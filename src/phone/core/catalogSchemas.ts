import { z } from "zod";
const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const text = z.string().max(8192);
const optional = <T extends z.ZodType>(schema: T) =>
  schema.nullish().transform((value) => value ?? undefined);
export const catalogSummarySchema = z.object({
  type: z.enum(["movie", "tv"]),
  id,
  title: text,
  year: optional(z.number().int().nonnegative().max(9999)),
  poster: optional(text),
  rating: optional(z.number().finite().min(0).max(10)),
});
const list = <T extends z.ZodType>(item: T) => z.array(item).max(5000);
export const catalogResultsSchema = z.object({
  results: list(catalogSummarySchema).default([]),
});
export const catalogDetailsSchema = z.object({
  summary: catalogSummarySchema,
  overview: optional(text),
  genres: list(text).default([]),
  runtime: optional(z.number().finite().nonnegative()),
  seasons: list(
    z.object({
      number: id,
      name: text,
      episodeCount: z.number().int().nonnegative(),
    }),
  ).default([]),
  following: z.boolean().default(false),
  progress: z
    .record(
      z.string().max(128),
      z.object({
        watched: z.boolean(),
        updatedAt: z.number().finite().nonnegative(),
      }),
    )
    .default({}),
});
export const catalogEpisodesSchema = z.object({
  episodes: list(
    z.object({
      season: id,
      number: id,
      title: text,
      airDate: optional(text),
      runtime: optional(z.number().finite().nonnegative()),
    }),
  ).default([]),
});
export const libraryCatalogSchema = z.object({
  saved: list(catalogSummarySchema.extend({ key: text.optional() })),
  continuing: list(
    catalogSummarySchema.extend({
      key: text.optional(),
      season: id.optional(),
      episode: id.optional(),
      seconds: z.number().finite().nonnegative().optional(),
      duration: z.number().finite().nonnegative().optional(),
      provider: z.enum(["vidsrc", "cinezo", "vidlink", "vidy"]).optional(),
      positionKnown: z.boolean().optional(),
    }),
  ),
});
