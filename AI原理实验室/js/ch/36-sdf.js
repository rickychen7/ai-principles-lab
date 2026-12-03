/* 图形 · SDF 与隐式表示 — a 2-D distance field, boolean ops with min/max, marching squares back to a boundary, the family of implicit representations */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  sdfterm:  { name: 'SDF 有向距离场', def: '空间里每个点存一个数：到最近表面的距离。外面为正、里面为负，表面就是“等于 0”的那一圈。', ch: 'sdf' },
  mcubes:   { name: 'Marching Cubes', def: '把空间切成小立方体，看每个角在表面里面还是外面，查表决定这个格子里画哪几个三角形。从 SDF 提取网格的标准算法。', ch: 'sdf' },
  gaussian3d: { name: '3D 高斯泼溅', def: '用成千上万个半透明的彩色椭球表示场景，渲染时把它们“泼”到屏幕上叠加。速度极快、照片级逼真，但不是网格。', ch: 'sdf' },
});

const sdCircle = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) - r;
const sdBox = (x, y, cx, cy, bx, by, r) => { const qx = Math.abs(x - cx) - bx + r, qy = Math.abs(y - cy) - by + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
const smin = (a, b, k) => { const h = L.clamp(.5 + .5 * (b - a) / k, 0, 1); return L.lerp(b, a, h) - k * h * (1 - h); };
const OPS = [['union', '并（min）'], ['inter', '交（max）'], ['sub', '减'], ['smooth', '平滑融合']];

L.chapter('sdf', {
  learn: ['距离场', '布尔运算', 'Marching Squares', '隐式表示家族'],
  takeaway: 'SDF 不存表面，只存“离表面多远”。它连续、好算、适合神经网络学习；要用的时候，再用 Marching Cubes 提取成网格。',
  steps: [
    {
      title: '距离场：每个点离表面多远',
      body: `<p>换一种存 3D 形状的办法：不存三角形，而是给空间里<b>每个点</b>记一个数——它离物体表面有多远。外面为正，里面为负，表面正好是 0。这叫 ${Lab.term('sdfterm')}。</p>
             <p>右边是一个圆和一个圆角方块的距离场（2D 版本）。蓝色在里面，橙色在外面，细线是等距线。拖动滑块，把“表面”定在不同的距离上——形状就整体胖了或瘦了。</p>`,
      key: '对神经网络来说，SDF 是一个“输入坐标、输出一个数”的函数，非常好学。很多 3D 生成模型直接输出 SDF。',
      ui(el, S) { Lab.ui.slider(el, { label: '表面放在距离 =', min: -.2, max: .3, step: .01, value: S.iso, fmt: v => v.toFixed(2), onInput: v => { S.iso = v; } }); },
    },
    {
      title: '布尔运算：一行 min / max',
      body: `<p>两个形状合并？在网格上要做复杂的求交、切割、缝合；在距离场上只要<b>逐点取最小值</b>。交集取最大值，挖洞是 max(a, −b)。</p>
             <p>“平滑融合”能让两个形状像水滴一样融在一起，在网格上几乎做不到。</p>`,
      key: '这就是为什么很多建模工具（和 AI 模型）喜欢在距离场里做事，最后才变成网格。',
      ui(el, S) {
        Lab.ui.chips(el, { options: OPS.map(([v, l]) => ({ value: v, label: l })), value: S.op, onChange: v => { S.op = v; } });
        Lab.ui.slider(el, { label: '融合程度 k', min: .02, max: .4, step: .01, value: S.k, fmt: v => v.toFixed(2), onInput: v => { S.k = v; } });
      },
    },
    {
      title: '从距离场找回边界：Marching Squares',
      body: `<p>屏幕和 3D 打印机要的是三角形，不是距离场。怎么转回来？把空间切成网格，只看每个格子四个角的<b>正负号</b>：如果有的角在里、有的在外，表面一定穿过这个格子，按查表连一条线。</p>
             <p>这是 2D 版的 ${Lab.term('mcubes')}。拖动分辨率：格子越细，边界越准，线段越多。</p>`,
      key: 'AI 生成 3D 时，“分辨率”指的就是这个网格有多细：256³ 还是 512³。下一幕会算这笔账。',
      ui(el, S) { Lab.ui.slider(el, { label: '网格分辨率', min: 4, max: 64, step: 1, value: S.res, fmt: v => `${v} × ${v}`, onInput: v => { S.res = v; } }); },
    },
    {
      title: '隐式表示家族',
      body: `<p>SDF 只是“不直接存表面”的表示之一。常见的还有：</p>
             <p><b>体素</b>（3D 像素格子）、<b>占用场</b>（每个点只记“在里面还是外面”）、<b>NeRF</b>（神经网络记住每个点的颜色和密度）、${Lab.term('gaussian3d')}。点一个看看。</p>`,
      key: '它们各有长处：网格好用、体素直观、SDF 好算、NeRF 和 3D 高斯逼真。生成模型常在后几种里工作，最后再转成网格交付。',
      ui(el, S) { Lab.ui.chips(el, { options: ['网格', '体素', '点云', 'SDF', 'NeRF', '3D 高斯'].map((l, i) => ({ value: i, label: l })), value: S.fam, onChange: v => { S.fam = v; } }); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { iso: 0, op: 'smooth', k: .18, res: 16, fam: 3, vis: [1, 0, 0, 0] };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };

    const field = (x, y, t, op, k) => {
      const a = sdCircle(x, y, -.32 + .06 * Math.sin(t * .6), 0, .36), b = sdBox(x, y, .3, .05, .28, .22, .06);
      if (!op) return Math.min(a, b);
      return op === 'union' ? Math.min(a, b) : op === 'inter' ? Math.max(a, b) : op === 'sub' ? Math.max(a, -b) : smin(a, b, k);
    };
    const heat = (A, mob, fn, iso, cellPx = 6) => {
      const W = A.w, H = Math.min(A.h - 40, A.w * .66), x0 = A.x, y0 = A.y + (A.h - H) / 2 - 10, sx = 2.2 / W, cols = Math.ceil(W / cellPx), rows = Math.ceil(H / cellPx);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const x = (i + .5) * cellPx * sx - 1.1, y = -((j + .5) * cellPx * sx - H * sx / 2), d = fn(x, y) - iso;
        const band = Math.abs(((d * 10) % 1 + 1) % 1 - .5) < .06;
        const k = Math.min(1, Math.abs(d) * 2.2);
        ctx.fillStyle = d < 0 ? `rgba(110,160,255,${.65 - .45 * k + (band ? .15 : 0)})` : `rgba(255,170,110,${.5 - .4 * k + (band ? .15 : 0)})`;
        ctx.fillRect(x0 + i * cellPx, y0 + j * cellPx, cellPx, cellPx);
      }
      return { x0, y0, W, H, sx, X: x => x0 + (x + 1.1) / sx, Y: y => y0 + H / 2 - y / sx };
    };
    const contour = (G, fn, iso, n, col, showPts) => {
      // marching squares on an n-wide grid over the view
      const nx = n, ny = Math.max(2, Math.round(n * G.H / G.W)), dx = G.W * G.sx / nx, dy = G.H * G.sx / ny;
      const px = i => -1.1 + i * dx, py = j => G.H * G.sx / 2 - j * dy;
      const val = []; for (let j = 0; j <= ny; j++) { const r = []; for (let i = 0; i <= nx; i++) r.push(fn(px(i), py(j)) - iso); val.push(r); }
      const lerpP = (x1, y1, v1, x2, y2, v2) => { const f = v1 / (v1 - v2); return [x1 + (x2 - x1) * f, y1 + (y2 - y1) * f]; };
      let segs = 0;
      ctx.strokeStyle = col; ctx.lineWidth = 2;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const c = [[px(i), py(j), val[j][i]], [px(i + 1), py(j), val[j][i + 1]], [px(i + 1), py(j + 1), val[j + 1][i + 1]], [px(i), py(j + 1), val[j + 1][i]]];
        const pts = []; for (let e = 0; e < 4; e++) { const a = c[e], b = c[(e + 1) % 4]; if ((a[2] < 0) !== (b[2] < 0)) pts.push(lerpP(a[0], a[1], a[2], b[0], b[1], b[2])); }
        for (let q = 0; q + 1 < pts.length; q += 2) { ctx.beginPath(); ctx.moveTo(G.X(pts[q][0]), G.Y(pts[q][1])); ctx.lineTo(G.X(pts[q + 1][0]), G.Y(pts[q + 1][1])); ctx.stroke(); segs++; }
      }
      ctx.lineWidth = 1;
      if (showPts && n <= 32) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) g.circle(ctx, G.X(px(i)), G.Y(py(j)), n <= 12 ? 3 : 1.8, val[j][i] < 0 ? 'rgba(110,160,255,.95)' : 'rgba(255,170,110,.6)');
      return segs;
    };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['蓝：里面（负）· 橙：外面（正）', OPS.find(o => o[0] === S.op)[1], `Marching Squares · ${S.res}×${S.res}`, ['网格', '体素', '点云', 'SDF', 'NeRF', '3D 高斯'][S.fam]][api.step] || '';
    };

    function d0(A, t, mob) {
      const fn = (x, y) => field(x, y, t, null), G = heat(A, mob, fn, S.iso, mob ? 5 : 6);
      contour(G, fn, S.iso, 90, '#ffffff', false);
      T(`白线：距离 = ${S.iso.toFixed(2)} 的那一圈`, A.x, G.y0 + G.H + 18, { size: mob ? 11 : 13, color: C.fg2 });
    }
    function d1(A, t, mob) {
      const fn = (x, y) => field(x, y, t, S.op, S.k), G = heat(A, mob, fn, 0, mob ? 5 : 6);
      contour(G, fn, 0, 90, '#ffffff', false);
      const f = { union: 'd = min(圆, 方)', inter: 'd = max(圆, 方)', sub: 'd = max(圆, −方)', smooth: `d = smin(圆, 方, k=${S.k.toFixed(2)})` }[S.op];
      T(f, A.x, G.y0 + G.H + 18, { size: mob ? 12 : 15, font: 'mono', color: api.A });
    }
    function d2(A, t, mob) {
      const fn = (x, y) => field(x, y, 0, 'smooth', .18), G = heat(A, mob, fn, 0, mob ? 7 : 9);
      ctx.save(); ctx.globalAlpha *= .35; contour(G, fn, 0, 120, '#ffffff', false); ctx.restore();
      const segs = contour(G, fn, 0, S.res, C.gold, true);
      T(`${segs} 条线段 · 金线：从网格角点的正负号提取出来的边界`, A.x, G.y0 + G.H + 18, { size: mob ? 10.5 : 13, color: C.fg2 });
    }
    function d3(A, t, mob) {
      const cx = A.x + A.w / 2, cy = A.y + A.h * .42, R = Math.min(A.w, A.h) * .26, f = S.fam, r = L.rng(3);
      if (f === 0) { L.m3.render(ctx, L.m3.sphere(14, 9), { cx, cy, s: R, ax: .3, ay: t * .4, mode: 'flat', edges: 'rgba(255,255,255,.25)', col: (i, sh) => L.rgba(api.A, .15 + .7 * sh) }); }
      if (f === 1) { const n = 9, c = R * 2 / n; const cubes = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) { const x = (i + .5) / n * 2 - 1, y = (j + .5) / n * 2 - 1, z = (k + .5) / n * 2 - 1; if (Math.hypot(x, y, z) < .95 && Math.hypot(x, y, z) > .7) cubes.push(L.m3.rot([x, y, z], .4, t * .4)); } cubes.sort((a, b) => b[2] - a[2]).forEach(p => box(cx + p[0] * R - c * .45, cy - p[1] * R - c * .45, c * .9, c * .9, 2, L.rgba(api.A, .25 + .4 * (1 - (p[2] + 1) / 2)), 'rgba(5,6,11,.5)')); }
      if (f === 2) { for (let i = 0; i < 900; i++) { const u = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - u * u), p = L.m3.rot([s * Math.cos(a), u, s * Math.sin(a)], .3, t * .4); if (p[2] < .2) g.circle(ctx, cx + p[0] * R, cy - p[1] * R, 1.6, L.rgba(api.A, .8)); } }
      if (f === 3) { for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) { const x = (i + .5) / 20 - 1, y = (j + .5) / 20 - 1, d = Math.hypot(x, y) - .7; ctx.fillStyle = d < 0 ? `rgba(110,160,255,${.7 - Math.min(.6, -d)})` : `rgba(255,170,110,${.5 - Math.min(.45, d)})`; ctx.fillRect(cx + x * R - R / 40, cy + y * R - R / 40, R / 20, R / 20); } g.circle(ctx, cx, cy, R * .7, null, '#fff', 2); }
      if (f === 4) { for (let k = 0; k < 7; k++) { const a = -.6 + k * .2, x2 = cx + Math.cos(a) * R * 1.4, y2 = cy + Math.sin(a) * R * 1.4; g.line(ctx, cx - R * 1.5, cy + (k - 3) * 6, x2, y2, L.rgba(C.gold, .25), 1); for (let s = 0; s < 14; s++) { const f2 = s / 14, x = L.lerp(cx - R * 1.5, x2, f2), y = L.lerp(cy + (k - 3) * 6, y2, f2), inside = Math.hypot(x - cx, y - cy) < R * .7; g.circle(ctx, x, y, inside ? 3 : 1.6, inside ? L.rgba(api.A, .8) : 'rgba(255,255,255,.25)'); } } }
      if (f === 5) { for (let i = 0; i < 140; i++) { const u = r() * 2 - 1, a = r() * 6.283, s = Math.sqrt(1 - u * u), p = L.m3.rot([s * Math.cos(a) * .9, u * .9, s * Math.sin(a) * .9], .3, t * .3); if (p[2] > .3) continue; ctx.save(); ctx.translate(cx + p[0] * R, cy - p[1] * R); ctx.rotate(r() * 3); ctx.scale(1, .45); const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 16); const col = [C.gold, C.coral, api.A, C.rose][i % 4]; gr.addColorStop(0, L.rgba(col, .6)); gr.addColorStop(1, L.rgba(col, 0)); ctx.fillStyle = gr; ctx.fillRect(-16, -16, 32, 32); ctx.restore(); } }
      const rows = [['网格', '三角形 · 最通用 · 能直接渲染和打印'], ['体素', '3D 像素格子 · 直观 · 分辨率一高就爆内存'], ['点云', '只有点 · 扫描仪直接输出 · 没有面'], ['SDF', '每点存距离 · 布尔运算和 AI 生成很方便 · 要提取成网格'], ['NeRF', '神经网络记住每点的颜色和密度 · 逼真 · 渲染慢'], ['3D 高斯', '一团团彩色椭球 · 实时、逼真 · 不是网格，难编辑']];
      T(rows[f][1], A.x + A.w / 2, A.y + A.h - 22, { align: 'center', size: mob ? 11 : 14, color: C.fg2 });
    }

    return S;
  },
});
})();
