/* 图形 · UV 展开 — a cube unfolding into a cross, checker texture on a sphere, stretching, islands & utilisation */
(() => {
const L = window.Lab, C = L.C, g = L.g, M3 = L.m3;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  uvmap:  { name: 'UV 坐标', def: '每个顶点除了 3D 位置 (x,y,z)，还带一对 2D 坐标 (u,v)，表示它对应贴图上的哪个位置。u、v 都在 0~1 之间。', ch: 'uv' },
  seam:   { name: '接缝', def: 'UV 展开时“剪开”的那些边。接缝两侧在 3D 里相连，在贴图上却分开，颜色对不齐就会出现明显的缝。', ch: 'uv' },
  island: { name: 'UV 岛', def: '展开后一块块连在一起的区域。所有岛摆进一张正方形贴图里，摆得越满，贴图越清晰。', ch: 'uv' },
});

// a cube's six faces: 3D corners and their place in a cross-shaped net (unit squares)
const FACES = [
  { n: '前', c: [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]], net: [1, 1] },
  { n: '右', c: [[1, -1, -1], [1, -1, 1], [1, 1, 1], [1, 1, -1]], net: [2, 1] },
  { n: '后', c: [[1, -1, 1], [-1, -1, 1], [-1, 1, 1], [1, 1, 1]], net: [3, 1] },
  { n: '左', c: [[-1, -1, 1], [-1, -1, -1], [-1, 1, -1], [-1, 1, 1]], net: [0, 1] },
  { n: '上', c: [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]], net: [1, 0] },
  { n: '下', c: [[-1, -1, 1], [1, -1, 1], [1, -1, -1], [-1, -1, -1]], net: [1, 2] },
];
const FCOL = ['#ffb38a', '#9fd8ff', '#b9f27c', '#ff8fd0', '#ffd36e', '#b79bff'];

L.chapter('uv', {
  learn: ['为什么要 UV', '把立方体剪开', '缝与拉伸', 'UV 岛与利用率'],
  takeaway: '3D 模型 = 网格（形状）+ UV（剪纸图）+ 贴图（颜色）。UV 展得好，贴图才清晰、不变形、没有缝。',
  steps: [
    {
      title: '颜色存在一张 2D 图里',
      body: `<p>模型表面的颜色、花纹，不是一个点一个点存在 3D 里的，而是画在一张普通的 2D 图片上（<b>贴图</b>）。</p>
             <p>为此，每个顶点除了 (x, y, z)，还要带一对 ${Lab.term('uvmap')} (u, v)：它对应贴图上的哪一点。右边的棋盘格，就是通过 UV 贴上去的。</p>`,
      key: '为什么不直接存在 3D 里？因为 GPU 读 2D 图片极快，而且图片可以用任何画图工具编辑。',
    },
    {
      title: '把立方体剪开、摊平',
      body: `<p>怎么给每个顶点分配 (u, v)？想象把纸盒子沿着几条边<b>剪开</b>，摊成一张平面的“十字”。剪开的边叫 ${Lab.term('seam')}。</p>
             <p>拖动滑块，看立方体的六个面摊开。每个面在平面上的位置，就是它的 UV。</p>`,
      key: '立方体的面本来就是平的，摊开不会变形。弯曲的表面就没这么幸运了（下一步）。',
      ui(el, S) {
        S.slU = Lab.ui.slider(el, { label: '展开', min: 0, max: 1, step: .01, value: S.unf, fmt: v => `${Math.round(v * 100)}%`, onInput: v => { S.unf = v; S.auto = false; } });
        Lab.ui.button(Lab.ui.row(el), { label: '自动展开 / 合上', onClick: () => { S.auto = true; } });
      },
    },
    {
      title: '弯曲的表面，摊平就会变形',
      body: `<p>地球仪没法不变形地摊成一张平面地图——球面也一样。最常见的球面 UV（像经纬度）在两极处被严重<b>挤压</b>，贴图在那里会变形。</p>
             <p>打开“显示拉伸”：越红的地方，贴图被拉得越厉害。</p>`,
      key: 'UV 展开永远在取舍：缝少一点就会变形多一点，想不变形就得多剪几刀。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: '棋盘格贴图' }, { value: 1, label: '显示拉伸' }], value: S.str, onChange: v => { S.str = v; } }); },
    },
    {
      title: 'UV 岛：摆得越满越清晰',
      body: `<p>一个复杂模型会被剪成很多块，每块叫一个 ${Lab.term('island')}。所有的岛要摆进一张正方形贴图里。</p>
             <p>摆得越满（<b>利用率</b>越高），每块分到的像素越多，贴图就越清晰。空白处的像素全浪费了。</p>`,
      key: 'AI 生成的模型常用自动展开，岛又多又碎、利用率低，这也是它们贴图看着不够清晰的原因之一。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: '随手摆' }, { value: 1, label: '紧密排列' }], value: S.pack, onChange: v => { S.pack = v; } }); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { unf: 0, auto: true, str: 0, pack: 0, vis: [1, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const SPH = M3.sphere(28, 16);
    const checker = (u, v) => (Math.floor(u * 16) + Math.floor(v * 8)) % 2;

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      if (S.auto && api.step === 1) { S.unf = .5 - .5 * Math.cos(t * .7); S.slU && S.slU.set(S.unf); }
      [d0, d1, d2, d3].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['棋盘格贴图 · 经纬度 UV', '立方体展开成十字', S.str ? '红：被拉伸得多' : '球面 UV 在两极被挤压', 'UV 岛摆进一张正方形贴图'][api.step] || '';
    };

    const sphereView = (A, mob, frac) => ({ cx: A.x + A.w * frac, cy: A.y + A.h * .46, s: Math.min(A.w * .5, A.h) * (mob ? .32 : .34) });
    function texturedSphere(A, t, mob, frac, colFn) {
      const v = sphereView(A, mob, frac);
      M3.render(ctx, SPH, { ...v, ax: .35, ay: t * .3, mode: 'flat', light: [-.4, .6, -.7], col: (i, sh, n, f) => colFn(f, sh) });
    }
    const faceUV = f => { let u = 0, v = 0; f.forEach(k => { u += SPH.uv[k][0]; v += SPH.uv[k][1]; }); return [u / 3, v / 3]; };

    function d0(A, t, mob) {
      texturedSphere(A, t, mob, mob ? .5 : .32, (f, sh) => { const [u, v] = faceUV(f); const c = checker(u, v) ? [255, 179, 138] : [40, 44, 60]; const k = .3 + .7 * sh; return `rgb(${c[0] * k},${c[1] * k},${c[2] * k})`; });
      if (mob) return;
      const s = Math.min(A.w * .36, A.h * .5), x = A.x + A.w * .6, y = A.y + A.h * .46 - s / 4;
      for (let i = 0; i < 16; i++) for (let j = 0; j < 8; j++) { ctx.fillStyle = checker((i + .5) / 16, (j + .5) / 8) ? '#ffb38a' : '#282c3c'; ctx.fillRect(x + i * s / 16, y + j * s / 16, s / 16, s / 16); }
      box(x, y, s, s / 2, 2, null, 'rgba(255,255,255,.3)');
      T('贴图（2D）', x, y - 14, { size: 12, color: C.fg3 }); T('u →', x + s, y + s / 2 + 14, { align: 'right', size: 11, color: C.fg3 }); T('v ↓', x - 8, y + 10, { align: 'right', size: 11, color: C.fg3 });
    }

    function d1(A, t, mob) {
      const k = L.ease.inOut(S.unf), u = Math.min(A.w / 4.4, A.h / 3.4), ox = A.x + (A.w - u * 4) / 2, oy = A.y + (A.h - u * 3) / 2;
      const cx = A.x + A.w / 2, cy = A.y + A.h / 2, s = u * .9, ax = .45, ay = .6 + t * .2 * (1 - k);
      const polys = FACES.map((F, fi) => {
        const net = [[0, 1], [1, 1], [1, 0], [0, 0]].map(([a, b]) => [ox + (F.net[0] + a) * u, oy + (F.net[1] + b) * u]);
        const p3 = F.c.map(p => M3.rot(p, ax, ay));
        const pts = p3.map((q, i) => [L.lerp(cx + q[0] * s * .55, net[i][0], k), L.lerp(cy - q[1] * s * .55, net[i][1], k), q[2]]);
        const z = p3.reduce((a, q) => a + q[2], 0) / 4;
        return { pts, z: L.lerp(z, 0, k), fi, F };
      }).sort((a, b) => b.z - a.z);
      polys.forEach(({ pts, fi, F }) => {
        ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath();
        ctx.fillStyle = L.rgba(FCOL[fi], .55); ctx.fill(); ctx.strokeStyle = 'rgba(5,6,11,.6)'; ctx.lineWidth = 1.2; ctx.stroke();
        const mx = pts.reduce((a, p) => a + p[0], 0) / 4, my = pts.reduce((a, p) => a + p[1], 0) / 4;
        T(F.n, mx, my, { align: 'center', size: mob ? 12 : 16, font: 'sc', color: C.fg });
      });
      if (k > .95) T('十字形展开 · 外圈的边就是“剪开”的缝', A.x + A.w / 2, oy + u * 3 + 20, { align: 'center', size: mob ? 11 : 13, color: C.fg2 });
    }

    function d2(A, t, mob) {
      texturedSphere(A, t, mob, mob ? .5 : .34, (f, sh) => {
        const [u, v] = faceUV(f), k = .3 + .7 * sh;
        if (!S.str) { const c = checker(u, v) ? [255, 179, 138] : [40, 44, 60]; return `rgb(${c[0] * k},${c[1] * k},${c[2] * k})`; }
        const st = 1 - Math.sin(Math.PI * v), c = [L.lerp(120, 255, st), L.lerp(220, 90, st), L.lerp(180, 90, st)];
        return `rgb(${c[0] * k},${c[1] * k},${c[2] * k})`;
      });
      if (mob) return;
      const s = Math.min(A.w * .34, A.h * .5), x = A.x + A.w * .62, y = A.y + A.h * .46 - s / 4;
      for (let i = 0; i < 16; i++) for (let j = 0; j < 8; j++) { const st = 1 - Math.sin(Math.PI * (j + .5) / 8); ctx.fillStyle = S.str ? `rgb(${L.lerp(120, 255, st)},${L.lerp(220, 90, st)},${L.lerp(180, 90, st)})` : checker((i + .5) / 16, (j + .5) / 8) ? '#ffb38a' : '#282c3c'; ctx.fillRect(x + i * s / 16, y + j * s / 16, s / 16, s / 16); }
      box(x, y, s, s / 2, 2, null, 'rgba(255,255,255,.3)');
      T('顶行和底行 = 球的两极：一整行像素被挤到一个点上', x, y + s / 2 + 18, { size: 11.5, color: C.fg2 });
    }

    function d3(A, t, mob) {
      const s = Math.min(A.w * (mob ? .9 : .5), A.h * .78), x = A.x + (A.w - s) / 2, y = A.y + (A.h - s) / 2 - 6;
      box(x, y, s, s, 6, 'rgba(255,255,255,.03)', 'rgba(255,255,255,.3)');
      const r = L.rng(5);
      const islands = [[.5, .32], [.28, .2], [.36, .26], [.2, .34], [.24, .14], [.18, .18], [.3, .12], [.12, .22], [.16, .1]];
      let area = 0;
      const tight = (() => { const out = []; let cx = 0, cy = 0, rowH = 0; islands.forEach(([w, h]) => { if (cx + w > 1.001) { cx = 0; cy += rowH; rowH = 0; } out.push([cx, cy, w, h]); cx += w; rowH = Math.max(rowH, h); }); return out; })();
      const loose = islands.map(([w, h], i) => [(.05 + (i % 3) * .33 + r() * .04) * .9, (.05 + Math.floor(i / 3) * .32 + r() * .04) * .9, w * .6, h * .6]);
      const pos = S.pack ? tight : loose;
      pos.forEach(([u, v, w, h], i) => {
        const k = .5 + .5 * Math.sin(t + i);
        box(x + u * s + 1, y + v * s + 1, w * s - 2, h * s - 2, 4, L.rgba(FCOL[i % FCOL.length], .35 + .15 * k), L.rgba(FCOL[i % FCOL.length], .8));
        area += w * h;
      });
      T(`利用率 ${Math.round(area * 100)}%`, A.x + A.w / 2, y + s + 22, { align: 'center', size: mob ? 13 : 16, font: 'mono', color: S.pack ? C.mint : C.amber });
    }

    return S;
  },
});
})();
