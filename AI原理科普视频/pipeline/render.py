"""Render shots of the AI 原理实验室 site frame-by-frame with a virtual clock.
usage: python render.py shots.json outdir [--only s001,s002] [--fps 30] [--dsf 1]
Each shot -> outdir/<id>.mp4 (silent). Requires the site served at http://127.0.0.1:8794/
"""
import json, sys, os, subprocess, math, time, argparse
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = 'http://127.0.0.1:8794/'
ap = argparse.ArgumentParser()
ap.add_argument('shots'); ap.add_argument('out')
ap.add_argument('--only', default=''); ap.add_argument('--fps', type=int, default=30)
ap.add_argument('--dsf', type=float, default=1); ap.add_argument('--force', action='store_true')
ap.add_argument('--worker', default='0/1')
A = ap.parse_args()
shots = json.load(open(A.shots))
only = set(x for x in A.only.split(',') if x)
wi, wn = map(int, A.worker.split('/'))
os.makedirs(A.out, exist_ok=True)

def ease(x):  # smooth in-out
    x = max(0.0, min(1.0, x)); return x * x * (3 - 2 * x)
def ease_io(x):
    x = max(0.0, min(1.0, x)); return 0.5 - 0.5 * math.cos(math.pi * x)

def cam_at(keys, t):
    if not keys: return (1.0, .66, .5, 0)
    keys = [list(k) + [0] * (5 - len(k)) for k in keys]
    if t <= keys[0][0]: return tuple(keys[0][1:])
    for a, b in zip(keys, keys[1:]):
        if a[0] <= t <= b[0]:
            u = ease_io((t - a[0]) / max(1e-6, b[0] - a[0]))
            return tuple(a[i] + (b[i] - a[i]) * u for i in (1, 2, 3, 4))
    return tuple(keys[-1][1:])

def main():
    todo = [s for k, s in enumerate(shots) if (not only or s['id'] in only) and k % wn == wi]
    todo = [s for s in todo if A.force or not os.path.exists(os.path.join(A.out, s['id'] + '.mp4'))]
    if not todo: print('nothing to do'); return
    with sync_playwright() as p:
        br = p.chromium.launch(channel='chrome', headless=True, args=['--hide-scrollbars', '--force-color-profile=srgb'])
        ctx = br.new_context(viewport={'width': 1920, 'height': 1080}, device_scale_factor=A.dsf, color_scheme='dark')
        ctx.add_init_script(path=os.path.join(HERE, 'vclock.js'))
        pg = ctx.new_page()
        pg.on('console', lambda m: m.type == 'error' and print('  [console]', m.text[:200]))
        pg.on('pageerror', lambda e: print('  [pageerror]', str(e)[:200]))
        pg.goto(SITE, wait_until='networkidle')
        pg.add_style_tag(path=os.path.join(HERE, 'director.css'))
        pg.add_script_tag(path=os.path.join(HERE, 'director.js'))
        pg.evaluate('document.fonts.ready')
        cur_ch = None
        for s in todo:
            t0 = time.time()
            render_shot(pg, s, cur_ch)
            cur_ch = s.get('ch')
            print(f"{s['id']} {s.get('ch','')}:{s.get('step','')} {s['dur']:.1f}s rendered in {time.time()-t0:.0f}s", flush=True)
        br.close()

def tick(pg, sec, sub=2):
    pg.evaluate(f'__tick({sec*1000}, {sub})')

def render_shot(pg, s, cur_ch):
    fps = A.fps; dt = 1 / fps
    typ = s.get('type', 'step'); ch = s.get('ch')
    if typ == 'home':
        pg.evaluate('__V.home()'); tick(pg, 1.5, 30)
    elif ch and (ch != cur_ch or s.get('reload')):
        pg.evaluate(f'__V.go({json.dumps(ch)})')
        for _ in range(80):
            tick(pg, .05, 3)
            if pg.evaluate(f'__V.ready({json.dumps(ch)})'): break
        tick(pg, 1.2, 40)  # let page-enter finish
    if ch: pg.evaluate(f'__V.setActColor({json.dumps(ch)})')
    pg.evaluate(f"__V.cls('v-noui', {json.dumps(not s.get('ui', True))}); __V.cls('v-nokey', {json.dumps(not s.get('key', True))})")
    if typ == 'step':
        pg.evaluate(f"__V.step({s.get('step',0)})")
    for pre in s.get('pre', []):  # instant actions before capture
        run_action(pg, pre, None)
    tick(pg, s.get('warm', .6), 20)
    pg.evaluate('__V.title(0); __V.big(0); __V.tag(0); __V.fxOff(); __V.blurStage(false)')
    if typ == 'title':
        a = s['title']; pg.evaluate('([k,h,e,sub]) => __V.title(0,k,h,e,sub)', [a.get('kick', ''), a.get('h1', ''), a.get('en', ''), a.get('sub', '')])
    if typ == 'big':
        pg.evaluate('h => __V.big(0, h)', s['big'])
    if typ in ('title', 'big'): pg.evaluate('__V.blurStage(true)')
    if s.get('tag'): pg.evaluate('h => __V.tag(0, h)', s['tag'])
    tmp = os.path.join(A.out, s['id'] + '.tmp.mp4')
    W, H = 1920, 1080
    enc = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', str(fps), '-c:v', 'mjpeg', '-i', '-',
                            '-vf', f'scale={W}:{H}:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-r', str(fps), tmp],
                           stdin=subprocess.PIPE)
    n = max(1, round(s['dur'] * fps)); dur = s['dur']
    acts = list(s.get('actions', []))
    for f in range(n):
        t = f * dt
        for a in acts: run_action(pg, a, t)
        sc, fx, fy, pn = cam_at(s.get('cam'), t)
        fin = s.get('fadein', .5); fout = s.get('fadeout', .35)
        o = ease(min(t / fin if fin else 1, (dur - t) / fout if fout else 1))
        js = [f'__V.cam({sc},{fx}*innerWidth,{fy}*innerHeight,{pn})']
        if typ == 'step': js.append(f'__V.card({o if s.get("cardfade", True) else 1})')
        if typ == 'title': js.append(f'__V.title({o})')
        if typ == 'big': js.append(f'__V.big({o})')
        if typ in ('title', 'big'): js.append(f'__V.fx({t},{o},{dur})')
        if s.get('tag'): js.append(f'__V.tag({o * .9})')
        pg.evaluate(';'.join(js))
        tick(pg, dt, 2)
        pg.evaluate('__present()')
        enc.stdin.write(pg.screenshot(type='jpeg', quality=93))
    enc.stdin.close(); enc.wait()
    os.replace(tmp, os.path.join(A.out, s['id'] + '.mp4'))

def run_action(pg, a, t):
    # a: {t: x, click: 'text'} | {t:[a,b], slide:i, from:x, to:y} | {t:x, slide:i, to:y} | {t:x, js:'...'}
    if t is None: tt = None
    else:
        tt = a.get('t', 0)
    if 'slide' in a:
        if isinstance(tt, list):
            if t is None or not (tt[0] - 1e-6 <= t <= tt[1] + 1 / A.fps): return
            u = ease_io((t - tt[0]) / max(1e-6, tt[1] - tt[0]))
            v = a['from'] + (a['to'] - a['from']) * u
        else:
            if t is not None and not (tt <= t < tt + 1 / A.fps): return
            v = a['to']
        pg.evaluate(f"__V.slide({a['slide']}, {v})"); return
    if t is not None and not (tt <= t < tt + 1 / A.fps): return
    if 'click' in a:
        ok = pg.evaluate('x => __V.click(x)', a['click'])
        if not ok: print('   ! click miss', a['click'], pg.evaluate('__V.buttons()'))
    if 'js' in a: pg.evaluate(a['js'])

if __name__ == '__main__':
    main()
