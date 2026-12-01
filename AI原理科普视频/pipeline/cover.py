"""B站封面：左边大标题，右边是“文字/图片/声音 → 神经网络 → 说话/画画/做事”的示意图。
usage: python cover.py ../封面           # 主版本
       V=b SUF=_备选 python cover.py ../封面  # 备选字体版本"""
import os, sys, math, random
from playwright.sync_api import sync_playwright
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
random.seed(4)
GOLD, CYAN, PINK = '#ffd36e', '#6fe3f0', '#ff8fa3'
# network geometry (right half)
cols = [(1250, 3), (1395, 6), (1540, 6), (1665, 3)]
nodes = [[(x, 540 + (i - (n - 1) / 2) * (118 if n < 5 else 96)) for i in range(n)] for x, n in cols]
svg = []
svg.append('<defs><linearGradient id="eg" x1="0" x2="1"><stop offset="0" stop-color="%s"/><stop offset="1" stop-color="%s"/></linearGradient>'
           '<filter id="gl" x="-50%%" y="-50%%" width="200%%" height="200%%"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
           '<radialGradient id="ng"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="%s"/><stop offset="1" stop-color="%s" stop-opacity="0"/></radialGradient></defs>' % (CYAN, GOLD, GOLD, GOLD))
# hot path: token chain lighting up toward "好"
hot = {(0, 1, 2), (0, 2, 3), (1, 2, 3), (1, 3, 3), (2, 3, 0), (2, 1, 0), (0, 0, 1), (1, 1, 1), (2, 1, 1), (2, 3, 2)}
for L in range(len(nodes) - 1):
    for i, a in enumerate(nodes[L]):
        for j, b in enumerate(nodes[L + 1]):
            h = (L, i, j) in hot
            w = random.random()
            op = .9 if h else .08 + .22 * w; sw = 3.2 if h else .8 + 1.6 * w
            col = 'url(#eg)' if h else ('#8fa0c8')
            svg.append(f'<path d="M{a[0]},{a[1]} C{(a[0]+b[0])/2},{a[1]} {(a[0]+b[0])/2},{b[1]} {b[0]},{b[1]}" stroke="{col}" stroke-width="{sw:.1f}" fill="none" opacity="{op:.2f}" {"filter=\'url(#gl)\'" if h else ""}/>')
for L, col in enumerate(nodes):
    for i, (x, y) in enumerate(col):
        lit = (L, i) in {(0, 1), (0, 2), (0, 0), (1, 2), (1, 3), (1, 1), (2, 3), (2, 1), (3, 0), (3, 1), (3, 2)}
        if lit: svg.append(f'<circle cx="{x}" cy="{y}" r="34" fill="url(#ng)" opacity=".55"/>')
        svg.append(f'<circle cx="{x}" cy="{y}" r="{15 if lit else 12}" fill="{"#fff6dc" if lit else "#1a1d2e"}" stroke="{GOLD if lit else "#4a5270"}" stroke-width="2.5"/>')
# input tokens
toks = ['文字', '图片', '声音']
for (x, y), t in zip(nodes[0], toks):
    hl = t == '___'
    svg.append(f'<g transform="translate({x-150},{y-30})"><rect width="104" height="60" rx="16" fill="{"rgba(255,211,110,.14)" if hl else "rgba(255,255,255,.06)"}" stroke="{GOLD if hl else "rgba(255,255,255,.22)"}" stroke-width="2"/>'
               f'<text x="52" y="40" text-anchor="middle" font-size="30" font-weight="700" fill="{GOLD if hl else "#e9e9f2"}" font-family="PingFang SC">{t}</text></g>')
    svg.append(f'<path d="M{x-44},{y} L{x-18},{y}" stroke="rgba(255,255,255,.35)" stroke-width="2"/>')
# outputs: what the model can do
outs = [('说话', GOLD), ('画画', CYAN), ('做事', PINK)]
for (x, y), (w, c) in zip(nodes[3], outs):
    svg.append(f'<g transform="translate({x+36},{y-32})"><rect width="128" height="64" rx="18" fill="rgba(255,255,255,.05)" stroke="{c}" stroke-width="2.5"/>'
               f'<text x="64" y="44" text-anchor="middle" font-size="34" font-weight="700" fill="{c}" font-family="PingFang SC">{w}</text></g>')
# sparkle dots
for _ in range(60):
    x, y = random.uniform(1000, 1920), random.uniform(60, 1040); r = random.uniform(.8, 2.4)
    svg.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r:.1f}" fill="{random.choice([GOLD, CYAN, "#fff"])}" opacity="{random.uniform(.2,.7):.2f}"/>')
SVG = '<svg width="1920" height="1080" viewBox="0 0 1920 1080" style="position:absolute;inset:0">' + ''.join(svg) + '</svg>'
V = os.environ.get('V', 'a')  # a：AI 用 Orbitron + 运作原理用站酷庆科黄油体；b：思源黑体 Black 斜体
FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@500;700;900&family=ZCOOL+QingKe+HuangYou&family=Orbitron:wght@700;900&family=Space+Grotesk:wght@500;700&display=block">'
CN = "'Noto Sans SC',sans-serif"; HY = "'ZCOOL QingKe HuangYou',sans-serif"; OR = "'Orbitron',sans-serif"; SG = "'Space Grotesk',sans-serif"
GRAD = f'linear-gradient(100deg,{GOLD} 0%,#fff1c4 38%,{CYAN} 78%,#9ef3ff 100%)'
def gtext(css): return f'background:{GRAD};-webkit-background-clip:text;background-clip:text;color:transparent;{css}'
CHIP = lambda t, c: f'<span style="display:inline-block;padding:8px 20px;border-radius:999px;border:1.5px solid {c};color:{c};background:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,.01));box-shadow:0 0 18px {c}33, inset 0 0 12px {c}22">{t}</span>'
ARROW = '<span style="display:inline-block;width:34px;height:2px;margin:0 10px;vertical-align:middle;background:linear-gradient(90deg,rgba(255,255,255,.1),rgba(255,255,255,.6))"></span>'
PATH = ARROW.join(CHIP(t, c) for t, c in [('神经元', '#e9e9f2'), ('大模型', GOLD), ('多模态', CYAN), ('智能体', PINK)])
if V == 'a':
    TITLE = f'''
  <div style="font-family:{SG};font-weight:700;font-size:30px;letter-spacing:.42em;color:{CYAN};opacity:.9">HOW&nbsp;AI&nbsp;ACTUALLY&nbsp;WORKS</div>
  <div style="font-family:{CN};font-weight:900;font-size:116px;line-height:1.05;margin:26px 0 0;color:#fff;transform:skewX(-9deg);transform-origin:left;text-shadow:0 6px 30px rgba(0,0,0,.6)">一口气看懂</div>
  <div style="display:flex;align-items:flex-end;gap:26px;margin:14px 0 0;transform:skewX(-9deg);transform-origin:left;filter:drop-shadow(0 0 34px rgba(255,211,110,.38))">
    <span style="font-family:{OR};font-weight:900;font-size:176px;line-height:.95;{gtext('')}">AI</span>
    <span style="font-family:{HY};font-size:190px;line-height:1;{gtext('')}">运作原理</span>
  </div>'''
else:
    TITLE = f'''
  <div style="font-family:{SG};font-weight:700;font-size:30px;letter-spacing:.42em;color:{CYAN};opacity:.9">HOW&nbsp;AI&nbsp;ACTUALLY&nbsp;WORKS</div>
  <div style="font-family:{HY};font-size:128px;line-height:1.05;margin:24px 0 0;color:#fff">一口气看懂</div>
  <div style="font-family:{CN};font-weight:900;font-size:172px;line-height:1.1;margin:6px 0 0;font-style:italic;transform:skewX(-8deg);transform-origin:left;{gtext('filter:drop-shadow(0 0 34px rgba(255,211,110,.38))')}"><span style="font-family:{OR}">AI</span> 运作原理</div>'''
HTML = f'''{FONTS}<div id="cov" style="position:fixed;inset:0;z-index:999;overflow:hidden;background:#06070d;font-family:{CN}">
 <div style="position:absolute;width:1100px;height:1100px;left:1050px;top:-60px;border-radius:50%;background:radial-gradient(circle,rgba(111,227,240,.16),transparent 65%)"></div>
 <div style="position:absolute;width:1000px;height:1000px;left:-300px;top:200px;border-radius:50%;background:radial-gradient(circle,rgba(255,211,110,.16),transparent 65%)"></div>
 {SVG}
 <div style="position:absolute;left:96px;top:150px;width:1080px">
  <div style="display:inline-flex;align-items:center;gap:14px;font-size:34px;font-weight:700;color:#0b0b12;background:linear-gradient(90deg,{GOLD},#ffe9a8);padding:9px 24px 9px 18px;border-radius:10px;margin-bottom:30px;box-shadow:0 0 30px rgba(255,211,110,.35)"><span style="width:14px;height:14px;border-radius:50%;background:#0b0b12"></span>20 分钟 · 全程动画可视化</div>
  {TITLE}
  <div style="font-size:36px;font-weight:700;margin:50px 0 0;white-space:nowrap;font-family:{CN}">{PATH}</div>
 </div></div>'''
SUF = os.environ.get('SUF', '')
with sync_playwright() as p:
    br = p.chromium.launch(channel='chrome', headless=True)
    pg = br.new_context(viewport={'width': 1920, 'height': 1080}).new_page()
    pg.set_content('<html><body style="margin:0;background:#06070d"></body></html>')
    pg.evaluate('h => document.body.insertAdjacentHTML("beforeend", h)', HTML)
    pg.wait_for_load_state('networkidle'); pg.evaluate('document.fonts.ready'); pg.wait_for_timeout(1500)
    pg.screenshot(path=os.path.join(OUT, f'封面_1920x1080{SUF}.png')); br.close()
os.system(f'ffmpeg -loglevel error -y -i "{OUT}/封面_1920x1080{SUF}.png" -vf scale=1146:717:flags=lanczos "{OUT}/封面_1146x717{SUF}.png"')
