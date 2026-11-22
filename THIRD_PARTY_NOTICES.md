# Third-party notices

## Movie and television information and artwork

The Movie Database (TMDB): https://www.themoviedb.org

This product uses the TMDB API but is not endorsed or certified by TMDB.

Artwork is requested from TMDB's image CDN, not generated or bundled as film assets. It retains the rights of its owners. Starter descriptions are short illustrative summaries. An approved TMDB logo is included unmodified in `public/tmdb.svg`, retrieved from:

https://www.themoviedb.org/assets/v4/logos/v2/blue_long_2-9665a76b1ae401a510ec1e0ca40ddcb3b0cfe45f1d51b77a308fea0845885648.svg

Attribution guidance: https://www.themoviedb.org/about/logos-attribution

API use and commercial licensing: https://developer.themoviedb.org/docs/faq

## Playback test fixture

`tests/fixtures/flower.mp4` is the CC0 flower video distributed with MDN's interactive examples:

https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4

It is only a short test fixture. It is not included in the TV build or presented as a movie stream.

## Software dependencies

React and React DOM: MIT. Lucide: ISC. Vite and TypeScript: MIT. Vitest and fake-indexeddb: MIT. Playwright: Apache-2.0. Refer to installed packages and the lockfile for precise versions, licenses and transitive notices.

## CleanFrame reference

https://github.com/nthnclrk/CleanFrame (MIT)

Used as a reference for TV interaction and packaging principles; no implementation or third-party assets were copied. Its platform limitations do not establish compatibility for CineSphere.

## AndroidX Material loading indicator

The loading indicator's seven shape definitions, generated matched cubic data
and motion adaptation derive from AndroidX Material 3 and graphics-shapes.
Copyright 2024 The Android Open Source Project. Licensed under Apache-2.0.
Source provenance and regeneration instructions: `scripts/material-loader/README.md`.
The complete license is in `scripts/material-loader/LICENSE-AndroidX.txt` and
bundled in the TV package as `res/LICENSE.AndroidX`.
