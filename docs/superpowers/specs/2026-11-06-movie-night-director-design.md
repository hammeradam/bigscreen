# Movie Night Director — proposed design

Date: 2026-11-06. Status: planning proposal; implementation not started.

## Intent

Make choosing a film together part of the evening. The TV hosts a shared
shortlist and reveal; phones collect preferences and ballots quietly.
The first release ends with a real title launched through existing playback.

## Approaches

Recommended: a local host-owned room, deterministic shortlist and private phone
ballots. This builds on the native HTTP server and works without an AI account.
A cloud room would enable remote guests but introduces accounts, hosting and
cross-device synchronization outside current scope. An AI-first concierge adds
cost, credentials and uncertain recommendation quality before the social flow
is proven. Keep those as future decisions.

## First release

TV flow: Movie Night → choose time budget and genres → review/edit a shortlist
of 3–5 films → open voting → lock ballots → reveal → confirm Play on TV.
The host may manually add a catalog title or remove a proposed title before
voting. No automatic playback on reveal.

Phone flow: scan the evening QR → request admission → TV approves guest →
choose a nickname → submit one private favorite and optional genre vetoes.
Nickname length: 1–24 characters. At most eight guests per room. A paired remote
may join, but joining alone never grants remote-control or library access.
A guest can change their ballot until voting closes. One identity gets one
ballot; reconnecting replaces no identity and adds no vote.

Time budget: 30–240 minutes, with an optional 0–30 minute break allowance.
Only movies with a known runtime fitting the remaining budget are automatically
eligible. Runtime is an estimate; explain that it does not guarantee an end time.
Unknown-runtime titles may be manually added with an explicit warning.
The initial mood controls are genre choices, not promises to understand
“tense but not bleak.” Missing genre metadata cannot bypass an explicit veto.

Candidates come from My List plus a bounded catalog fetch (at most 40 candidates
per generation), with title details fetched through a concurrency limit of four.
Deduplicate by media type and ID. Exclude effectively watched films by default;
provide an explicit Include watched toggle. Cache details using existing query
patterns. Show honest reasons such as “In My List · 104 min · Thriller.” Do not
claim a title is playable merely because catalog metadata exists.

Freeze the shortlist when voting opens. Guest vetoes are submitted before that
freeze; host regenerates or edits if the room's constraints change. Empty
intersection: explain the conflicting constraints and let the host edit them;
never quietly relax vetoes. Voting counts favorites. Ties are shown and resolved
by the TV host. No ballots: keep the shortlist and ask for a host choice.

Room lifecycle: setup → collecting preferences → voting → revealed → ended.
Host can cancel from any state. Preferences can be reopened only by invalidating
all existing ballots and incrementing the room revision. Ending a room or app
restart clears guests and ballots. Idle rooms expire after two hours without
participant or host activity. No indefinite background tasks.

## Ownership and privacy

Native host owns room state, guest admission, revision checks and ballots.
The TV app supplies a bounded candidate snapshot and performs the eventual title
launch; phones never become the library source of truth. Public room snapshots
expose shortlist, phase and participation counts, not individual ballots or
pairing credentials. Each guest sees only their own submitted preferences and
ballot until reveal; reveal exposes aggregate counts, never named votes.
Local HTTP is currently unencrypted, so describe ballots as hidden in the UI,
not confidential against other network users. HTTPS is a separate backlog item.

QR contains an expiring invitation, never a remote session token. Require TV
approval before issuing a short-lived, room-scoped guest bearer token. Keep
that token in phone session storage; revoke on room end, removal or expiry.
Reuse existing host/origin checks and request limits. Rate-limit join attempts
and votes; no guest can control playback, pairing, catalog credentials or power.

## Later releases

Add mood vocabulary with inspectable matching; remember explicitly saved group
preferences on the TV; build multi-film evenings with breaks and optional shorts.
Natural-language AI needs a separate provider, privacy and cost decision.
Microphone input depends on secure-context work. Remote attendance, synchronized
streaming, provider extraction and individual profiles remain outside this plan.

## Acceptance

Two phones independently join, vote and reconnect; TV reveals a deterministic
winner or explicit tie; host confirms playback through existing provider/source
flows. Unknown runtime, no candidates, no ballots, duplicate joins, expired
invitations, disconnected guests, stale revisions and provider mode have readable
outcomes. Remote navigation, larger text, reduced motion and phone portrait/
landscape remain usable. Physical phone/TV/provider acceptance requires explicit
user sign-off; automated checks cannot close it.
