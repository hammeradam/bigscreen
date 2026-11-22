# Synthetic multi-audio media

12 seconds of 160×90 navy video and two distinct mono AAC tones (440 Hz and
880 Hz), labeled English/Hungarian solely for track-selection tests. No speech,
provider media, signed addresses or external content. Generated locally with
FFmpeg 9.0 through a temporary imageio-ffmpeg executable; no runtime dependency.
Both DASH and HLS reference the same tiny fMP4 init/fragments (~208 KB total).

Reproduce with FFmpeg:

```sh
ffmpeg -y -f lavfi -i color=c=navy:s=160x90:r=24:d=12 \
  -f lavfi -i sine=frequency=440:sample_rate=48000:duration=12 \
  -f lavfi -i sine=frequency=880:sample_rate=48000:duration=12 \
  -map 0:v -map 1:a -map 2:a -c:v libx264 -preset fast -pix_fmt yuv420p -g 48 \
  -c:a aac -b:a 32k -metadata:s:a:0 language=eng -metadata:s:a:1 language=hun \
  -use_timeline 1 -use_template 1 -seg_duration 2 \
  -adaptation_sets 'id=0,streams=0 id=1,streams=1 id=2,streams=2' \
  -hls_playlist 1 -hls_master_name master.m3u8 -f dash manifest.mpd
```

Then replace HLS audio_1/audio_2 names with English/Hungarian, add respective
LANGUAGE="en"/"hu" to EXT-X-MEDIA, and remove EXT-X-PROGRAM-DATE-TIME lines to
keep fixtures independent of generation time. DASH language attributes are
already generated. Tests serve fixtures from opaque loopback routes; HLS engine
coverage does not imply that provider capture/relay accepts alternate groups.
