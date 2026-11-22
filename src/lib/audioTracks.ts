export interface AudioOption {
  id: string;
  label: string;
}
export interface AudioState {
  tracks: AudioOption[];
  selectedId: string | null;
}
interface TrackDescription {
  id: string;
  label?: string;
  language?: string;
  roles?: string[];
  channels?: string;
}
const languages: Record<string, string> = {
  en: "English",
  eng: "English",
  hu: "Hungarian",
  hun: "Hungarian",
  fr: "French",
  fra: "French",
  fre: "French",
  de: "German",
  deu: "German",
  ger: "German",
  es: "Spanish",
  spa: "Spanish",
  pt: "Portuguese",
  por: "Portuguese",
  it: "Italian",
  ita: "Italian",
  ja: "Japanese",
  jpn: "Japanese",
  ko: "Korean",
  kor: "Korean",
  zh: "Chinese",
  zho: "Chinese",
  chi: "Chinese",
  ru: "Russian",
  rus: "Russian",
};
export function audioOptions(tracks: TrackDescription[]): AudioOption[] {
  const options = tracks.map((track, index) => {
    const code = track.language?.trim();
    const language =
      code && code !== "und" ? languages[code.toLowerCase()] || code : "";
    const name = track.label?.trim();
    const parts = [name || language || `Audio ${index + 1}`];
    if (name && language && name.toLowerCase() !== language.toLowerCase())
      parts.push(language);
    if (track.channels)
      parts.push(
        `${track.channels} ${track.channels === "1" ? "channel" : "channels"}`,
      );
    for (const role of track.roles ?? []) {
      if (["description", "descriptions"].includes(role))
        parts.push("Audio description");
      else if (role === "commentary") parts.push("Commentary");
    }
    return { id: track.id, label: [...new Set(parts)].join(" · ") };
  });
  return options.map((option, index) =>
    options.filter((other) => other.label === option.label).length > 1
      ? { ...option, label: `${option.label} · Track ${index + 1}` }
      : option,
  );
}
