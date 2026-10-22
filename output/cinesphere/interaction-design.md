# CineSphere: television interaction design

These are visual concepts, not a functioning application. The existing four views establish the style; the additional screens complete common viewing journeys.

## Remote and focus rules

- Use one visible focus target. Focus uses white fill with dark text for controls, and a white outline for artwork cards. Selection uses a check or slate treatment so selection and focus remain distinct.
- Arrow keys follow visible rows and columns. Do not wrap from one edge to the opposite edge. Remember the last focused item in each row.
- OK activates the focused item. Back closes the topmost overlay, then returns to the previous screen. Restore the previous card and scroll position.
- At a 1920 × 1080 design baseline, allow roughly 64 px safe margins, 56–64 px minimum control height, and 24–28 px body text. Validate on an actual television before implementation; the mockups are visual direction.
- Do not rely on hover, color alone, or animation to communicate state. Support reduced motion and increased subtitle size.

## Search and keyboard

Keep the query above a left-side alphabetic keyboard and keep live results visible on the right. An alphabetic grid gives a basic remote a predictable spatial layout; compare it with QWERTY in a prototype before committing.

- The mockup illustrates letters and digits. Provide separate symbols and accented-character layouts with the same key geometry. The language setting determines accented characters.
- Space inserts a space; Delete removes one character; Clear removes the query without closing search. Holding Delete can repeat, with a short initial delay.
- Update results after a short debounce. Do not shift focus when results arrive. Announce result counts to assistive technology.
- Done moves focus to the first result and dismisses the keyboard. Back dismisses the keyboard while retaining the query. Reopening restores the last key.
- Empty query: recent searches and popular titles. No matches: retain the query and keyboard, show “No results for …”, and offer Clear search. Loading: stable placeholders, no grid jumps. Search failure: retry without losing the query.
- Optional voice input should appear only when supported and permitted. Basic search must work entirely with the remote.

## Missing screens now designed

1. Series details and episodes: season selection, watched status, episode progress and Resume. A series cannot use the movie detail screen unchanged.
2. Profile selection: separate progress, saved titles and recommendations. A Kids avatar is a profile concept, not evidence that parental controls exist; implement restrictions and a protected exit before offering a restricted mode.
3. Settings: video quality, next-episode autoplay, trailer autoplay, audio and subtitle defaults. Accessibility needs its own category.
4. Up Next: episode context, visible countdown, Play next and Stay here. Respect the autoplay setting; users can cancel without racing the timer.
5. Playback recovery: useful retry and back actions, retained resume position, no unexplained error codes.

## Other required states and transitions

These should reuse existing components rather than become unrelated page designs:

| State | Required behavior |
| --- | --- |
| First launch and sign-in | If accounts are required, offer QR/device-code pairing plus a remote-only alternative; show expiry and retry. Confirm the actual account model before designing provider-specific screens. |
| First playback | Offer Resume or Start from beginning when progress exists. Keep accidental restart reversible until playback begins. |
| Buffering | Retain the current frame, show a delayed loading indicator, and escalate persistent failure to the recovery dialog. |
| Seeking | Show elapsed and remaining time plus a thumbnail preview when available; OK commits and Back cancels. |
| Empty My List | Explain how to save a title and offer Browse movies. |
| Saving/removing | Update the icon immediately; give brief confirmation and an Undo action for removal. |
| Season or filter menu | Open a focused list beside its trigger; Back closes it and restores focus. |
| Unavailable title | Explain availability and offer Back or similar titles; suppress an unusable Play action. |
| Offline browsing | Preserve cached information when available, explain the connection state and offer Retry. |
| Profile management | Create, rename and remove profiles; confirm removal with its effects on watch history. |
| End of film | Offer Replay, Details and recommendations. Up Next is reserved for sequential episodes unless explicitly configured. |
| Launch/loading | Use a brief brand screen and stable content placeholders; no artificial delay. |

## Scope decisions

The current design assumes an existing catalog and working playback. Subscription checkout, media-server connection, downloads, casting destination selection and purchase flows depend on the actual product model. Do not invent them as required screens until that model is settled.

## Next validation

Build one remote-operated prototype covering Search → keyboard → result → details → playback → subtitles → Back, plus Series → season → episode → Up Next. Check focus restoration, text legibility from a sofa, slow-network behavior, and navigation without a pointer. A polished screenshot alone cannot validate these behaviors.
