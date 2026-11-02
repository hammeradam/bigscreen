export type PairingRequest = {
  requestId: string;
  requestToken: string;
};

// The challenge arrives in the fragment so it never reaches the server log or
// a referrer. Remove it from the address once read.
export function readChallenge(): string | null {
  const challenge = new URLSearchParams(location.hash.slice(1)).get("pair");
  if (location.hash) history.replaceState(null, "", location.pathname);
  return challenge;
}
