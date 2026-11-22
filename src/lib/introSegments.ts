import { z } from "zod";
export interface IntroSegment {
  start: number;
  end: number;
}
export interface IntroTarget {
  tmdbId: number;
  season: number;
  episode: number;
  duration: number;
}
const segmentsSchema = z.object({
  type: z.literal("tv"),
  season: z.number().int().positive(),
  episode: z.number().int().positive(),
  group_duration_ms: z.number().finite().positive().nullable().optional(),
  intro: z
    .array(
      z.object({
        start_ms: z.number().finite().nonnegative().nullable(),
        end_ms: z.number().finite().positive(),
      }),
    )
    .max(16)
    .optional(),
});
export function parseIntroSegments(
  value: unknown,
  target: IntroTarget,
): IntroSegment[] {
  if (!Number.isFinite(target.duration) || target.duration <= 0) return [];
  const decoded = segmentsSchema.safeParse(value);
  if (!decoded.success) return [];
  const body = decoded.data;
  if (
    body.season !== target.season ||
    body.episode !== target.episode ||
    (body.group_duration_ms != null &&
      Math.abs(body.group_duration_ms / 1000 - target.duration) > 30)
  )
    return [];
  return (body.intro ?? [])
    .map((range) => ({
      start: (range.start_ms ?? 0) / 1000,
      end: range.end_ms / 1000,
    }))
    .filter((range) => range.end > range.start && range.end < target.duration)
    .sort((a, b) => a.start - b.start);
}
// Credits require a known start, but a null end runs to the media end.
export function parseCreditsSegments(
  value: unknown,
  target: IntroTarget,
): IntroSegment[] {
  if (!Number.isFinite(target.duration) || target.duration <= 0) return [];
  const decoded = segmentsSchema
    .omit({ intro: true })
    .extend({
      credits: z
        .array(
          z.object({
            start_ms: z.number().finite().nonnegative(),
            end_ms: z.number().finite().positive().nullable(),
          }),
        )
        .max(16)
        .optional(),
    })
    .safeParse(value);
  if (!decoded.success) return [];
  const body = decoded.data;
  if (
    body.season !== target.season ||
    body.episode !== target.episode ||
    (body.group_duration_ms != null &&
      Math.abs(body.group_duration_ms / 1000 - target.duration) > 30)
  )
    return [];
  return (body.credits ?? [])
    .map((range) => ({
      start: range.start_ms / 1000,
      end: range.end_ms == null ? target.duration : range.end_ms / 1000,
    }))
    .filter((range) => range.end > range.start && range.end <= target.duration)
    .sort((a, b) => a.start - b.start);
}
export function introAt(segments: IntroSegment[], time: number) {
  return segments.find(
    (segment) => time >= segment.start && time < segment.end,
  );
}
/** Parsed intro ranges are sorted; offer the first one that has not ended. */
export function introToSkip(segments: IntroSegment[], time: number) {
  return segments.find((segment) => time < segment.end);
}
export interface EpisodeSegments {
  intro: IntroSegment[];
  credits: IntroSegment[];
}
export const emptyEpisodeSegments: EpisodeSegments = { intro: [], credits: [] };
export async function fetchEpisodeSegments(
  target: IntroTarget,
  signal?: AbortSignal,
): Promise<EpisodeSegments> {
  if (
    signal?.aborted ||
    !Number.isFinite(target.duration) ||
    target.duration <= 0
  )
    return emptyEpisodeSegments;
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, 5000);
  try {
    const query = new URLSearchParams({
      tmdb_id: String(target.tmdbId),
      season: String(target.season),
      episode: String(target.episode),
      duration_ms: String(Math.round(target.duration * 1000)),
      mapping: "official",
      details: "true",
      merge_unknown: "false",
    });
    const response = await fetch(
      `https://api.theintrodb.org/v4/media?${query}`,
      {
        signal: controller.signal,
        credentials: "omit",
        headers: { Accept: "application/json" },
      },
    );
    if (!response.ok) return emptyEpisodeSegments;
    const body: unknown = await response.json();
    return controller.signal.aborted
      ? emptyEpisodeSegments
      : {
          intro: parseIntroSegments(body, target),
          credits: parseCreditsSegments(body, target),
        };
  } catch {
    return emptyEpisodeSegments;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}
