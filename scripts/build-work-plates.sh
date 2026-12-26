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
plate "$netho/signal/population.mp4" nethobench 1 'crop=1080:1080:820:0,scale=560:560' 15 135
plate ../extropic/z1t-extropic/assets/z1-sparse-graph.mp4 z1t 2.8 'crop=1080:1080,scale=560:560' 23 78

magick ../extropic/torx/examples/figures/03_bunny_graph_heat_flow.png \
  -crop 440x420+250+166 +repage -colorspace Gray -level 30%,89% \
  +level-colors '#12456f',white -quality 92 static/work/torx.webp
magick 'static/blog/the_shape_of_inference.webp[0]' -resize 740x -quality 87 static/work/inference.webp
