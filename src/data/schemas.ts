import { z } from "zod";
import { defaults, playbackKey, type Media } from "../types";
import { validateMediaUrl } from "../lib/media";
const id = z.number().int().positive();
const number = z.number().finite().nonnegative();
const optionalNumber = number.optional().catch(undefined);
const optionalText = z.string().optional().catch(undefined);
const image = z.string().nullable().catch(null);
export const preferencesSchema = z.object({
  token: z.string().catch(defaults.token),
  language: z
    .string()
    .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/)
    .catch(defaults.language),
  playbackProvider: z
    .enum(["native", "vidsrc", "cinezo", "vidlink", "vidy"])
    .catch(defaults.playbackProvider),
  playbackSetupComplete: z.boolean().optional().catch(undefined),
  autoplay: z.boolean().catch(defaults.autoplay),
  subtitles: z.boolean().catch(defaults.subtitles),
  largeText: z.boolean().catch(defaults.largeText),
  reducedMotion: z.boolean().catch(defaults.reducedMotion),
  developerButton: z.boolean().catch(false),
  backgroundTint: z.boolean().catch(true),
  pageTransitions: z.boolean().catch(true),
  focusTargets: z.boolean().catch(false),
  layoutBounds: z.boolean().catch(false),
});
const collectionReferenceSchema = z.object({ id, name: z.string().min(1) });
export const mediaSchema: z.ZodType<Media> = z.lazy(() =>
  z.object({
    id,
    type: z.enum(["movie", "tv"]),
    title: z.string().min(1),
    overview: z.string().catch(""),
    year: z.string(),
    poster: image,
    backdrop: image,
    genres: z.array(z.string()),
    rating: number.max(10).optional().catch(undefined),
    votes: optionalNumber,
    runtime: optionalNumber,
    certification: optionalText,
    director: optionalText,
    cast: z.array(z.string()).optional().catch(undefined),
    castMembers: z
      .array(
        z.object({
          name: z.string(),
          character: optionalText,
          profile: image,
        }),
      )
      .optional()
      .catch(undefined),
    logo: z.string().nullable().optional().catch(undefined),
    seasons: z
      .array(
        z.object({
          number: id,
          name: z.string(),
          episodes: z.number().int().nonnegative(),
        }),
      )
      .optional()
      .catch(undefined),
    recommendations: z.array(mediaSchema).optional().catch(undefined),
    collection: collectionReferenceSchema.optional().catch(undefined),
  }),
);
export const episodeSchema = z.object({
  id,
  number: id,
  season: id,
  title: z.string(),
  overview: z.string().catch(""),
  still: image,
  runtime: optionalNumber,
  airDate: optionalText,
});
const key = z.string().regex(/^(movie|tv):[1-9]\d*(?::[1-9]\d*:[1-9]\d*)?$/);
export const progressSchema = z
  .object({
    provider: z.enum(["vidsrc", "cinezo", "vidlink", "vidy"]).optional(),
    positionKnown: z.boolean().optional(),
    key,
    media: mediaSchema,
    episode: episodeSchema.optional(),
    seconds: number,
    duration: number,
    updatedAt: number,
    watched: z.boolean().optional(),
  })
  .refine((entry) => entry.key === playbackKey(entry.media, entry.episode));
const url = z.string().refine((value) => {
  try {
    validateMediaUrl(value);
    return true;
  } catch {
    return false;
  }
}, "A safe HTTPS media URL is required.");
export const sourceSchema = z.object({ key, url, subtitleUrl: url.optional() });
export const cacheEnvelopeSchema = z.object({
  value: z.unknown(),
  expires: z.number().finite(),
});

const genreSchema = z.object({ id: z.number().int(), name: z.string() });
export const catalogImagesSchema = z.object({
  logos: z
    .array(
      z.object({
        iso_639_1: z.string().nullable().optional(),
        file_path: z.string(),
      }),
    )
    .optional(),
});
export const catalogMediaSchema = z
  .object({
    id,
    media_type: z.string().optional(),
    title: optionalText,
    name: optionalText,
    overview: z
      .string()
      .nullish()
      .transform((value) => value ?? ""),
    release_date: optionalText,
    first_air_date: optionalText,
    poster_path: image,
    backdrop_path: image,
    genres: z.array(genreSchema).optional(),
    genre_ids: z.array(z.number().int()).optional(),
    vote_average: number.max(10).optional().catch(undefined),
    vote_count: optionalNumber,
    popularity: optionalNumber,
    runtime: optionalNumber,
    episode_run_time: z.array(number).optional().catch(undefined),
    credits: z
      .object({
        crew: z
          .array(z.object({ job: z.string().optional(), name: z.string() }))
          .optional(),
        cast: z
          .array(
            z.object({
              name: z.string(),
              character: optionalText,
              profile_path: image,
            }),
          )
          .optional(),
      })
      .nullish()
      .catch(undefined),
    images: catalogImagesSchema.nullish(),
    belongs_to_collection: collectionReferenceSchema.nullish().catch(undefined),
    seasons: z
      .array(
        z.object({
          season_number: z.number().int().nonnegative(),
          name: z.string(),
          episode_count: z.number().int().nonnegative(),
        }),
      )
      .optional(),
    release_dates: z
      .object({
        results: z.array(
          z.object({
            iso_3166_1: z.string(),
            release_dates: z.array(z.object({ certification: z.string() })),
          }),
        ),
      })
      .nullish(),
    content_ratings: z
      .object({
        results: z.array(
          z.object({ iso_3166_1: z.string(), rating: z.string() }),
        ),
      })
      .nullish(),
  })
  .refine((value) => !!(value.title || value.name), "A title is required.");
export const catalogPageSchema = z.object({
  results: z.array(catalogMediaSchema),
  total_pages: z.number().int().nonnegative().optional(),
});
export const catalogDiscoverSchema = catalogPageSchema.extend({
  total_pages: z.number().int().nonnegative(),
});
export const catalogGenresSchema = z.object({ genres: z.array(genreSchema) });
export const catalogDetailsSchema = catalogMediaSchema.safeExtend({
  recommendations: z.object({ results: z.array(catalogMediaSchema) }).nullish(),
});
export const catalogSeasonSchema = z.object({
  episodes: z.array(
    z.object({
      id,
      episode_number: id,
      name: z.string(),
      overview: z
        .string()
        .nullish()
        .transform((value) => value ?? ""),
      still_path: image,
      runtime: optionalNumber,
      air_date: optionalText,
    }),
  ),
});
export type CatalogMedia = z.infer<typeof catalogMediaSchema>;

export const catalogCollectionSchema = collectionReferenceSchema.extend({
  parts: z.array(catalogMediaSchema),
});
export const movieCollectionSchema = collectionReferenceSchema.extend({
  items: z.array(mediaSchema),
});
