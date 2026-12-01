#!/usr/bin/env bash
set -euo pipefail

# Prepare browser-decodable Pocket assets from the authorized source repository.
# Usage: prepare-web-audio-assets.sh <source-audio-branch-root> <source-main-root> <output-dir>
BRANCH_ROOT="${1:?source audio branch checkout is required}"
MAIN_ROOT="${2:?source main checkout is required}"
OUTPUT_DIR="${3:?output directory is required}"

command -v ffmpeg >/dev/null 2>&1 || {
  echo "ffmpeg is required to convert the original ADX sources." >&2
  exit 1
}
mkdir -p "$OUTPUT_DIR"

copy_asset() {
  local source="$1" target="$2"
  test -s "$source" || { echo "Missing original audio source: $source" >&2; exit 1; }
  cp "$source" "$OUTPUT_DIR/$target"
}

convert_adx() {
  local source="$1" target="$2"
  test -s "$source" || { echo "Missing original ADX source: $source" >&2; exit 1; }
  ffmpeg -nostdin -hide_banner -loglevel error -y -i "$source" \
    -map 0:a:0 -vn -c:a libvorbis -q:a 5 "$OUTPUT_DIR/$target"
  test -s "$OUTPUT_DIR/$target" || { echo "Conversion produced no output: $target" >&2; exit 1; }
}

AUDIO="$BRANCH_ROOT/review-apk/web/public/audio"
copy_asset "$AUDIO/Happy-1a.ogg" "happy.ogg"
copy_asset "$AUDIO/chill-1a.ogg" "chill.ogg"
copy_asset "$AUDIO/Retroatrical-a1.ogg" "retroatrical-1.ogg"
copy_asset "$AUDIO/Retroatrical-2.ogg" "retroatrical-2.ogg"
convert_adx "$AUDIO/needle drop+vinyls crackle_dragdropdo.adx" "needle-drop.ogg"
convert_adx "$AUDIO/record placement_dragdropdo.adx" "record-placement.ogg"
convert_adx "$AUDIO/organic vinyl record crackle_dragdropdo.adx" "vinyl-surface-noise.ogg"

for number in 1 2 3 4 5 6 7; do
  convert_adx "$MAIN_ROOT/Merzkava Official Theme - $number.adx" "official-theme-$number.ogg"
done

expected=14
actual="$(find "$OUTPUT_DIR" -maxdepth 1 -type f \( -iname '*.ogg' -o -iname '*.mp3' \) | wc -l | tr -d ' ')"
if [[ "$actual" != "$expected" ]]; then
  echo "Expected $expected browser audio assets; found $actual." >&2
  exit 1
fi

for file in "$OUTPUT_DIR"/*; do
  ffprobe -v error -select_streams a:0 -show_entries stream=codec_name,sample_rate,channels \
    -of csv=p=0 "$file" >/dev/null || {
      echo "Invalid browser audio output: $file" >&2
      exit 1
    }
done

echo "Prepared and verified $actual browser-decodable Pocket audio assets."
