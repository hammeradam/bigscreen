import { z } from "zod";
export const subtitlePreferenceSchema = z.object({
  version: z.literal(1),
  enabled: z.boolean(),
  label: z.string().trim().min(1).max(128).nullable(),
});
export type SubtitlePreference = z.infer<typeof subtitlePreferenceSchema>;
export const subtitleTitleKeySchema = z.string().regex(/^(movie|tv):[1-9]\d*$/);
const normalized = (label: string) =>
  label.trim().toLowerCase().replace(/\s+/g, " ");
const aliases: Record<string, string> = {
  english: "en",
  en: "en",
  eng: "en",
  hungarian: "hu",
  magyar: "hu",
  hu: "hu",
  hun: "hu",
  french: "fr",
  français: "fr",
  fr: "fr",
  fra: "fr",
  fre: "fr",
  german: "de",
  deutsch: "de",
  de: "de",
  deu: "de",
  ger: "de",
  spanish: "es",
  español: "es",
  es: "es",
  spa: "es",
  portuguese: "pt",
  português: "pt",
  pt: "pt",
  por: "pt",
};
export function matchSubtitleLabel(
  saved: string | null,
  labels: string[],
): string | undefined {
  if (!saved) return undefined;
  const wanted = normalized(saved);
  const exact = labels.find((label) => normalized(label) === wanted);
  if (exact) return exact;
  const language = aliases[wanted];
  if (!language) return undefined;
  const matches = labels.filter(
    (label) => aliases[normalized(label)] === language,
  );
  return matches.length === 1 ? matches[0] : undefined;
}
