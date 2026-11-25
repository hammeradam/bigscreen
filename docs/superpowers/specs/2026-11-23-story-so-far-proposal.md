# Story So Far — feature proposal

Date: 2026-11-23. Status: concept recorded at the user's request; not an
approved implementation design. Future work is tracked in
[backlog item 30](../../backlog.md#30-story-so-far--story-companion-proposal).

## The idea

CineSphere remembers the story with you. Returning to a series after six
weeks should mean returning to its characters and unfinished threads, not
just resuming a timestamp.

The paired phone becomes a private story companion while the TV remains
focused on watching. Pause and ask, “Who is this woman, and why doesn't he
trust her?” The companion explains only what the viewer has already seen,
with evidence they can inspect. The TV stays paused while they read; answering
does not automatically resume playback.

## The larger vision

- **Remind me before I continue:** a short catch-up focused on relevant
  unfinished threads, with optional returns to important earlier moments
  where playback and reliable timestamps permit.
- **Living character relationships:** explore identities, alliances and
  relationships as understood at the viewer's current story boundary.
  Even names, portraits and relationship labels must respect that boundary.
- **Questions about the story:** ask who, why or how without searching the
  open web and accidentally learning the ending.
- **Personal breadcrumbs:** bookmark a moment as “this seems important,”
  save a note or theory on the phone, and revisit it after a reveal.
  Dictation can use the phone keyboard where available.
- **A shared catch-up point:** when watching with someone who is behind,
  choose the episodes they have seen and keep explanations within that
  shared boundary. This does not assume household profiles already exist.

Episode tracking and the existing phone companion provide useful foundations.
Reliable story evidence and knowledge boundaries are new capabilities, not
properties the current catalog or playback progress already guarantees.

## First candidate release

Start with completed-episode catch-ups for a small, explicitly supported
collection. Offer a “Remind me before I continue” entry from series
continuation and show the catch-up on the paired phone. Let the viewer review
and correct which episodes count as seen before generating an explanation.

Every factual statement needs reliable evidence scoped to those episodes,
with clear source references. If evidence is missing, ambiguous or outside
the allowed boundary, say “I don't have enough information.” Unsupported
titles should be clearly identified rather than receiving improvised recaps.

Mid-episode questions, timestamped scene returns, character maps, saved theories
and shared-viewer tools are expansion candidates rather than promises for this
first release. The minimum release should prove that catch-ups are helpful
and that their evidence can be kept within the viewer's boundary.

## Spoiler trust and source constraints

The allowed knowledge is the set of episodes actually confirmed seen, not
everything before the highest episode number. Skipped episodes, incomplete
episodes, specials and alternate viewing orders need explicit treatment.
Progress records alone cannot establish what someone knows. A guest's lower
boundary must constrain the entire response, not just its summary paragraph.

Spoiler control must happen before generation: only eligible evidence may
enter the answer context. A request to an unconstrained model to “avoid
spoilers” is insufficient. Source references and all visible metadata must
also avoid later revelations. The approach still needs adversarial evaluation;
this proposal does not establish a guarantee of spoiler safety.

Do not assume TMDB overviews, subtitles, transcripts or online recaps are
available, licensed for this use, accurate or confined to one episode.
Mid-episode explanations require reliable timestamped evidence and a trustworthy
playback position; an episode number alone cannot support them. Narrative
evidence does not establish that a provider can play or seek to a scene.

## Decisions still needed

Choose an initial supported collection and a lawful, maintainable source of
episode-scoped evidence. Compare curated catch-ups with retrieval-assisted
generation before choosing a model or service. Decide how sources are checked,
corrected and kept separate when episodes have different cuts or ordering.

Model/provider selection, credentials, hosting, costs and latency remain open.
So do consent for sending viewing history or questions to a service, retention
and deletion of questions and notes, and local versus remote storage. None of
these choices was approved by the request to record this concept.

## What would make it worth building

A returning viewer can recover the important story threads quickly, inspect
where an explanation came from, and trust the companion to abstain when it
cannot answer within their confirmed viewing history. Unsupported content and
uncertain progress produce clear choices rather than invented certainty.

Before implementation, agree the scope and approach, demonstrate feasible
source boundaries, and approve a design with acceptance cases for skipped
episodes, incomplete viewing, missing evidence, misleading questions and shared
viewers. Automated evaluation and explicit phone/TV acceptance are separate;
no physical-device or provider check is claimed by this proposal.
