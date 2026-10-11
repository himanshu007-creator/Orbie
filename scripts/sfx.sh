#!/usr/bin/env bash
# Turns the raw downloads in sfx-raw/ into crisp, exactly cut, evenly loud assets in packages/web/public/audio.
# Name each raw file after its cue (tap.mp3, whoosh.wav, music.mp3 ...; any format ffmpeg reads).
#   short cues -> audio/sfx/<cue>.wav   16-bit mono WAV: no decoder delay, so playback starts instantly
#   music      -> audio/music/music.ogg (Ogg Opus) plus music.mp3 for browsers that cannot decode Ogg
set -euo pipefail
cd "$(dirname "$0")/.."
RAW=sfx-raw
OUT=packages/web/public/audio

# cue:maximum seconds. Anything longer is cut, with a short fade so the cut never clicks.
MAX="tap:0.10 print:0.80 stamp:0.40 ding:0.60 ghost:1.50 levelUp:1.00 achievement:2.00 whoosh:0.50 pop:0.15 error:0.50 undo:0.30 confirm:0.40 micOn:0.20 micOff:0.20 toast:0.15"
# Trim leading and trailing silence, so a cue starts on its first sample.
TRIM="silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.005,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.005,areverse"

find_raw() { ls "$RAW/$1".* 2>/dev/null | head -1 || true; }

for pair in $MAX; do
  cue=${pair%%:*}; max=${pair##*:}
  src=$(find_raw "$cue")
  [ -n "$src" ] || { echo "skip  $cue (no file in $RAW)"; continue; }
  dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$src")
  len=$(awk -v d="$dur" -v m="$max" 'BEGIN{print (d<m?d:m)}')
  fade=0.012
  ffmpeg -v error -y -i "$src" -ac 1 -ar 44100 \
    -af "$TRIM,atrim=duration=$len,afade=t=in:d=0.002,afade=t=out:st=$(awk -v l="$len" -v f="$fade" 'BEGIN{s=l-f; print (s<0?0:s)}'):d=$fade,loudnorm=I=-20:TP=-3:LRA=7" \
    -ac 1 -ar 44100 -c:a pcm_s16le "$OUT/sfx/$cue.wav"
  echo "ok    $cue  ${len}s"
done

music=$(find_raw music)
if [ -n "$music" ]; then
  # Opus in an Ogg container: the smallest file at this quality. Falls back to Vorbis where libopus is missing.
  if ffmpeg -hide_banner -encoders 2>/dev/null | grep -q libopus; then codec=(-c:a libopus -b:a 64k); else codec=(-c:a vorbis -strict -2); fi
  ffmpeg -v error -y -i "$music" -ac 2 -ar 48000 -af "loudnorm=I=-23:TP=-2:LRA=11" "${codec[@]}" "$OUT/music/music.ogg"
  # Older Safari cannot decode Ogg in Web Audio, so a lean mp3 rides along; the page tries Ogg first.
  ffmpeg -v error -y -i "$music" -ac 2 -ar 44100 -af "loudnorm=I=-23:TP=-2:LRA=11" -c:a libmp3lame -b:a 96k "$OUT/music/music.mp3"
  echo "ok    music"
else
  echo "skip  music (no file in $RAW)"
fi
