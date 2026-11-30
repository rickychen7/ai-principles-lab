#!/bin/bash
# 合成成片：拼接镜头 + 配音 + 背景音乐（人声自动压低） + 烧录字幕
set -e
W="$(cd "$(dirname "$0")/../work" && pwd)"; OUT="$(cd "$(dirname "$0")/.." && pwd)"
PY="${PY:-python3}"
cd "$W"
python3 -c "import json;[print(f\"file 'clips/{s['id']}.mp4'\") for s in json.load(open('shots_timed.json'))]" > concat.txt
ffmpeg -loglevel error -y -f concat -safe 0 -i concat.txt -c copy video_nosub.mp4
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 voice.wav)
[ -f bgm.wav ] || $PY "$OUT/pipeline/bgm.py" "$DUR" bgm.wav
ffmpeg -loglevel error -stats -y -i video_nosub.mp4 -i voice.wav -i bgm.wav -filter_complex \
 "[1:a]aresample=48000,asplit=2[v1][v2];[2:a]volume=0.20[b];[b][v2]sidechaincompress=threshold=0.015:ratio=5:attack=30:release=600[bd];[v1][bd]amix=inputs=2:normalize=0,loudnorm=I=-15:TP=-1.5:LRA=11[a];[0:v]subtitles=subs.ass:fontsdir=/System/Library/Fonts[v]" \
 -map "[v]" -map "[a]" -c:v libx264 -preset slow -crf 18 -profile:v high -pix_fmt yuv420p -c:a aac -b:a 192k -ar 48000 -movflags +faststart -shortest "$OUT/成片_AI原理科普.mp4"
cp subs.srt "$OUT/字幕.srt"
echo done
