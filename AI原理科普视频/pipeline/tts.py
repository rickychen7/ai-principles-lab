# -*- coding: utf-8 -*-
"""旁白配音 + 字幕时间轴。
usage: python tts.py shots.json work_dir
输出: work_dir/shots_timed.json, voice.wav, subs.ass, subs.srt
"""
import asyncio, json, os, re, sys, hashlib, subprocess
import numpy as np
import edge_tts

VOICE, RATE, PITCH = 'zh-CN-YunxiNeural', '+10%', '+0Hz'
PACE = 1.1  # 整体节奏加速（停顿同比缩短）
SR = 48000
shots = json.load(open(sys.argv[1])); W = sys.argv[2]
cache = os.path.join(W, 'tts_cache'); os.makedirs(cache, exist_ok=True)

def spoken(s): return re.sub(r'\[\[([^|\]]*)\|([^\]]*)\]\]', r'\2', s)
def shown(s): return re.sub(r'\[\[([^|\]]*)\|([^\]]*)\]\]', r'\1', s)
def sentences(t):
    parts = re.findall(r'[^。！？]+[。！？]?', t)
    out = []
    for p in parts:
        p = p.strip()
        if not p: continue
        # a closing quote belongs to the previous sentence
        if out and re.fullmatch(r'[”’」）)]+', p): out[-1] += p; continue
        out.append(p)
    return out

def chunks(sent, maxc=19):
    """split a sentence into subtitle lines at punctuation, each ≤ maxc chars when possible"""
    pieces = re.findall(r'[^，；：、,]+[，；：、,]?', sent)
    lines, cur = [], ''
    for p in pieces:
        if cur and len(cur) + len(p) > maxc: lines.append(cur); cur = p
        else: cur += p
    if cur: lines.append(cur)
    out = []
    for l in lines:  # hard-wrap very long pieces
        while len(l) > maxc + 6:
            cut = maxc
            out.append(l[:cut]); l = l[cut:]
        out.append(l)
    return out

def clean_line(l):
    l = l.strip()
    l = re.sub(r'[，。；：、,]+$', '', l)
    return l

async def synth(text, path):
    """整段一次合成（语调连贯），同时拿到每句话的时间点"""
    for attempt in range(5):
        try:
            c = edge_tts.Communicate(text, VOICE, rate=RATE, pitch=PITCH, boundary='SentenceBoundary')
            audio, marks = bytearray(), []
            async for ch in c.stream():
                if ch['type'] == 'audio': audio += ch['data']
                elif ch['type'] == 'SentenceBoundary': marks.append((ch['offset'] / 1e7, ch['duration'] / 1e7, ch['text']))
            open(path, 'wb').write(audio); json.dump(marks, open(path + '.json', 'w'), ensure_ascii=False); return
        except Exception as e:
            print('retry', attempt, e); await asyncio.sleep(2 + attempt * 2)
    raise RuntimeError('tts failed: ' + text)

async def main():
    jobs = []
    for s in shots:
        sp = spoken(s['say']); h = hashlib.md5(('v2' + VOICE + RATE + PITCH + sp).encode()).hexdigest()[:16]
        p = os.path.join(cache, h + '.mp3'); s['_mp3'] = p
        if not os.path.exists(p + '.json'): jobs.append((sp, p))
    sem = asyncio.Semaphore(6)
    async def run(sp, p):
        async with sem: await synth(sp, p)
    print('tts jobs:', len(jobs))
    await asyncio.gather(*(run(sp, p) for sp, p in jobs))

asyncio.run(main())

def load(p):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', p, '-f', 's16le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768

track = []; t_total = 0.0; subs = []
for s in shots:
    lead = (.8 if s['type'] in ('title', 'big') else .35) / PACE
    tail = (.9 if s['type'] in ('title', 'big') else .5) / PACE
    a = load(s['_mp3']); marks = json.load(open(s['_mp3'] + '.json'))
    nz = np.where(np.abs(a) > 0.01)[0]
    head = max(0, nz[0] / SR - .03) if len(nz) else 0; end = (nz[-1] / SR + .1) if len(nz) else len(a) / SR
    a = a[int(head * SR):int(end * SR)]; d = len(a) / SR
    for off, du, txt in marks:
        st = lead + off - head
        lines = [clean_line(x) for x in chunks(txt)]; lines = [x for x in lines if x]
        tot = sum(len(x) for x in lines) or 1; tt = st
        for x in lines:
            dd = du * len(x) / tot
            subs.append((t_total + tt, t_total + tt + dd, x)); tt += dd
    dur = max(lead + d + tail, (3.3 if s['type'] == 'title' else 2.3))
    buf = np.zeros(int(round(dur * SR)), np.float32)
    i = int(lead * SR); buf[i:i + len(a)] += a[:len(buf) - i]
    track.append(buf)
    s['dur'] = round(dur, 3); s['start'] = round(t_total, 3)
    for ac in s.get('actions', []):  # fractions → seconds
        if 'f' in ac:
            f = ac.pop('f'); ac['t'] = [x * dur for x in f] if isinstance(f, list) else f * dur
    fx, fy = s.get('focus', (.66, .5)); c = s.get('cam', 'push')
    if c == 'push': s['cam'] = [[0, 1.0, fx, fy], [dur, 1.06, fx, fy]]
    elif c == 'pull': s['cam'] = [[0, 1.08, fx, fy], [dur, 1.0, fx, fy]]
    elif c == 'punch':
        a0 = min(dur * .35, 5.5); s['cam'] = [[0, 1.0, fx, fy], [a0, 1.0, fx, fy], [a0 + 1.4, 1.22, fx, fy], [dur, 1.26, fx, fy]]
    else: s['cam'] = [[0, 1.0, fx, fy]]
    if s['type'] == 'home': s['cam'] = [[0, 1.22, .70, .33, 1], [dur, 1.34, .70, .33, 1]]
    if s.get('camk'): s['cam'] = [[k[0] * dur] + k[1:] for k in s['camk']]
    if s.get('tag'): s['tag'] = '<b>' + s['tag'].split(' · ')[0] + '</b>  ·  ' + s['tag'].split(' · ', 1)[1]
    s.pop('_mp3', None)
    t_total += dur

voice = np.concatenate(track)
peak = np.max(np.abs(voice)) or 1; voice = voice / peak * .89
pcm = (voice * 32767).astype(np.int16)
import wave
with wave.open(os.path.join(W, 'voice.wav'), 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
json.dump(shots, open(os.path.join(W, 'shots_timed.json'), 'w'), ensure_ascii=False, indent=1)

def ts_ass(x): h = int(x // 3600); m = int(x % 3600 // 60); s = x % 60; return f'{h}:{m:02d}:{s:05.2f}'
def ts_srt(x): ms = int(round(x * 1000)); return f'{ms//3600000:02d}:{ms//60000%60:02d}:{ms//1000%60:02d},{ms%1000:03d}'
ass = ['[Script Info]', 'ScriptType: v4.00+', 'PlayResX: 1920', 'PlayResY: 1080', 'WrapStyle: 2', '',
       '[V4+ Styles]',
       'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
       'Style: Sub,Hiragino Sans GB,52,&H00FFFFFF,&H00FFFFFF,&H50000000,&H96000000,1,0,0,0,100,100,2,0,1,3.2,0,2,80,80,58,1',
       '', '[Events]', 'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text']
srt = []
for i, (a, b, x) in enumerate(subs):
    b2 = min(b + .12, subs[i + 1][0] - .02) if i + 1 < len(subs) else b + .3
    ass.append(f'Dialogue: 0,{ts_ass(a)},{ts_ass(b2)},Sub,,0,0,0,,{{\\fad(80,80)\\blur2.5}}{x}')
    srt += [str(i + 1), f'{ts_srt(a)} --> {ts_srt(b2)}', x, '']
open(os.path.join(W, 'subs.ass'), 'w').write('\n'.join(ass) + '\n')
open(os.path.join(W, 'subs.srt'), 'w').write('\n'.join(srt))
print(f'total {t_total/60:.1f} min, {len(subs)} subtitle lines, {len(shots)} shots')
