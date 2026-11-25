# Synthetic resume fixture

Twelve seconds of 160×90 navy H.264 video, with no audio or external content.
Video-only subset of the locally generated multi-audio fixture, copied here so
resume regressions have an independent, committed dependency (~10 KB).

Reproduce using FFmpeg with a generated color source, H.264, a 48-frame GOP
and two-second fragmented-MP4 HLS segments. The playlist uses relative init and
fragment names and has EXT-X-ENDLIST. No provider media or signed URLs.
