#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p static/work

plate() {
  local input=$1 name=$2 start=$3 size=$4 low=$5 high=$6
  local tone="clip((val-$low)/($high-$low),0,1)"
  ffmpeg -loglevel error -y -ss "$start" -i "$input" -t 4.8 -an \
    -vf "fps=24,$size,format=gray,format=rgb24,lutrgb=r='255-237*$tone':g='255-186*$tone':b='255-144*$tone',format=yuv420p" \
    -c:v libx264 -crf 22 -movflags +faststart "static/work/$name.mp4"
  ffmpeg -loglevel error -i "static/work/$name.mp4" -frames:v 1 -f image2pipe -vcodec png - |
    magick png:- -quality 90 "static/work/$name.webp"
}

netho=../netholabs-studies/public
plate "$netho/gallop.mp4" pursuit 0.2 'scale=1120:630' 24 158
plate "$netho/signal/population.mp4" nethobench 1 'crop=920:920:916:84,scale=560:560' 15 135
plate ../extropic/z1t-extropic/assets/z1-sparse-graph.mp4 z1t 2.8 'crop=912:912:504:72,scale=560:560' 23 78

# Z1 hardware plate: full-colour gold-on-black raking view (excluded from ink filter).
ffmpeg -loglevel error -y -ss 16.2 -i ../extropic-z1-assets/VISUALS/00_DELIVERY/03_TRAILERS/reel_chip-closeups-v2_19s.mp4 \
  -t 3.1 -an -vf "fps=24,crop=1920:820:0:200,scale=1600:-2,format=yuv420p" \
  -c:v libx264 -crf 20 -movflags +faststart static/work/z1-launch.mp4
ffmpeg -loglevel error -i static/work/z1-launch.mp4 -frames:v 1 -f image2pipe -vcodec png - |
  magick png:- -quality 90 static/work/z1-launch.webp

# Saturation carries the ear-tip heat signal so the tip stays dark ink by day and glows at night.
bunny=../extropic/torx/examples/figures/03_bunny_graph_heat_flow.png
magick \( "$bunny" -crop 440x420+250+166 +repage -colorspace Gray -level 30%,89% +level 45%,100% \) \
  \( "$bunny" -crop 440x420+250+166 +repage -colorspace HSB -channel G -separate +channel -level 25%,75% -negate \) \
  -compose multiply -composite -colorspace sRGB +level-colors '#12456f',white \
  -quality 92 static/work/torx.webp
magick 'static/blog/the_shape_of_inference.webp[0]' -fuzz 3% -trim +repage \
  -resize 740x -crop 704x460+2+0 +repage -quality 88 static/work/inference.webp
magick static/blog/the_black_box_of_biology.webp -background white -flatten \
  -fuzz 3% -trim +repage -channel RGB -level 0%,85% +channel \
  -resize 480x -quality 90 static/work/microscope.webp
magick src/lib/blog/anim/media/hawf/field.png -crop 540x555+418+164 +repage \
  -colorspace Gray -level 18%,92% +level-colors '#12456f',white \
  -resize 560x -quality 90 static/work/hawf.webp
