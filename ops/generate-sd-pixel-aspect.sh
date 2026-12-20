#!/bin/sh
set -eu
for pair in 16-15 64-45 1-1 0-1;do
 ratio=$(echo "$pair"|tr '-' '/')
 label=$pair;[ "$label" != 0-1 ] || label=unspecified
 "${FFMPEG:-ffmpeg}" -v error -f lavfi -i "testsrc2=size=720x576:rate=25:duration=1" -vf "setsar=$ratio" -an -c:v libx264 -threads 1 -pix_fmt yuv420p -crf 23 -movflags +faststart -n "sd-$label.mp4"
done
