export const subtitleLanguages = [
  ["en", "English"],
  ["hu", "Magyar"],
  ["de", "Deutsch"],
  ["fr", "Français"],
  ["es", "Español"],
  ["it", "Italiano"],
  ["pt-pt", "Português"],
  ["pt-br", "Português (Brasil)"],
  ["pl", "Polski"],
  ["ro", "Română"],
  ["cs", "Čeština"],
  ["sk", "Slovenčina"],
  ["uk", "Українська"],
  ["ar", "العربية"],
  ["ja", "日本語"],
  ["ko", "한국어"],
  ["zh-cn", "中文"],
] as const;

export function subtitleLanguageName(code: string) {
  return (
    subtitleLanguages.find(([value]) => value === code.toLowerCase())?.[1] ??
    code
  );
}

export function subtitleSearchLanguage(code: string) {
  const normalized = code.toLowerCase();
  if (subtitleLanguages.some(([value]) => value === normalized))
    return normalized;
  const base = normalized.split("-")[0];
  if (base === "pt") return "pt-pt";
  if (base === "zh") return "zh-cn";
  return subtitleLanguages.some(([value]) => value === base) ? base : "en";
}
