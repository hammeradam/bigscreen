export type PairingRequest = {
  requestId: string;
  requestToken: string;
};

// The host issues 24 random bytes as lowercase hex. Keeping the shape strict
// means a stray QR code cannot put arbitrary text into the pairing request.
const CHALLENGE = /^[0-9a-f]{48}$/;

export function parsePairingCode(value: string): string | null {
  const text = value.trim();
  if (CHALLENGE.test(text)) return text;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const challenge =
    new URLSearchParams(url.hash.slice(1)).get("pair") ??
    url.searchParams.get("pair");
  return challenge && CHALLENGE.test(challenge) ? challenge : null;
}

// The challenge arrives in the fragment so it never reaches the server log or
// a referrer. Remove it from the address once read.
export function readChallenge(): string | null {
  const challenge = new URLSearchParams(location.hash.slice(1)).get("pair");
  if (location.hash) history.replaceState(null, "", location.pathname);
  return challenge;
}
