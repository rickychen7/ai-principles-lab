# AI 原理科普视频

把「AI 原理实验室」网页做成一支 20 分钟的 B站科普视频。

## 文件

| 文件 | 说明 |
|---|---|
| `解说词与分镜.md` | 完整解说词，每一镜都标了时间和对应的网页步骤 |
| `字幕.srt` | 字幕，可以上传为 B站 CC 字幕 |
| `封面/` | B站封面，1146×717 和 1920×1080 两种尺寸，各有一个备选字体版本 |
| `B站发布文案.md` | 标题、简介、章节时间戳、标签、置顶评论 |
| `pipeline/` | 制作程序，见下文 |
| `work/` | 分镜时间表（`shots*.json`）、字幕（`subs.*`）和章节表；重新生成时，配音、镜头片段和背景音乐也会放在这里 |

成片：1080p / 30fps，约 20 分钟，男声配音，字幕已烧录，带背景音乐。

## 怎么做出来的（想改的话）

画面不是录屏，而是逐帧渲染出来的，所以动画绝对平滑、不会掉帧：

1. `pipeline/script.py`：解说词和分镜。每一镜对应网页的一步，写了旁白、运镜（缓推、缓拉、中途推近）和演示动作（点哪个按钮、拖哪个滑块）。
2. `pipeline/tts.py`：用微软神经语音「云希」（zh-CN-YunxiNeural）整段配音（语调更连贯），用返回的句子时间点生成字幕时间轴和每一镜的时长。
3. `pipeline/render.py`：无头 Chrome 打开网页，注入虚拟时钟（`vclock.js`），每帧推进 1/30 秒再截图，同时执行演示动作和运镜（`director.js` / `director.css`）。
4. `pipeline/bgm.py`：用程序合成一段原创的氛围垫底音乐，没有版权问题。
5. `pipeline/compose.sh`：拼接所有镜头，混入人声和背景音乐（人声出现时音乐自动压低），烧录字幕，响度统一到 -15 LUFS。
6. `pipeline/cover.py`：生成封面，`python cover.py ../封面`。
7. `pipeline/dump_controls.py`：调试用，列出每章每一步有哪些按钮和滑块，写分镜动作时查名字用。

### 重新生成

先在 `AI原理实验室` 文件夹里启动网页服务：

```bash
python3 -m http.server 8794 --bind 127.0.0.1
```

然后在 `pipeline/` 里依次运行。需要一个装了 `edge-tts playwright numpy` 的 Python 环境，并且电脑上装有 Google Chrome。

```bash
python3 script.py ../work/shots.json
```

```bash
python tts.py ../work/shots.json ../work
```

```bash
python render.py ../work/shots_timed.json ../work/clips --worker 0/4
```

`--worker` 可以开 4 个进程并行：`0/4`、`1/4`、`2/4`、`3/4` 各跑一个。

```bash
./compose.sh
```

输出 `成片_AI原理科普.mp4` 到本文件夹。

只想改一句话：先改 `script.py`，再重跑 `tts.py`。时长变了的镜头要加 `--force --only s012` 重新渲染，最后跑一次 `compose.sh`。
