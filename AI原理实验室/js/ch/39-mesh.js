/* 图形 · 顶点、边与面 — one rotating shape shown as points → wireframe → triangles; index buffer; resolution */
(() => {
const L = window.Lab, C = L.C, g = L.g, M3 = L.m3;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  vertex:   { name: '顶点', def: '3D 空间里的一个点，用 (x, y, z) 三个数表示。模型的形状完全由顶点的位置决定。', ch: 'mesh' },
  triangle: { name: '三角面', def: '由 3 个顶点围成的平面。GPU 只会画三角形，四边形和多边形最后都会被拆成三角形。', ch: 'mesh' },
  indexbuf: { name: '索引缓冲', def: '三角形不直接存坐标，而是存“第几号顶点”。相邻的三角形共用顶点，省下大量重复数据。', ch: 'mesh' },
  meshterm: { name: '网格 Mesh', def: '顶点 + 把顶点连成三角形的规则。游戏、电影、3D 打印、AI 生成的 3D 模型，最后几乎都是网格。', ch: 'mesh' },
});

const SHAPES = [['box', '立方体'], ['sphere', '球'], ['torus', '圆环']];
const make = (k, res) => k === 'box' ? M3.box() : k === 'sphere' ? M3.sphere(res, Math.max(3, Math.round(res * .6))) : M3.torus(res, Math.max(4, Math.round(res * .45)));

L.chapter('mesh', {
  learn: ['点', '边', '三角面', '索引', '分辨率'],
  takeaway: '3D 模型 = 一堆顶点 + 把它们连成三角形的规则。面越多越精细，也越占空间。',
  steps: [
    {
      title: '点：每个顶点就是三个数',
      body: `<p>屏幕上的 3D 物体，在电脑里首先是一堆<b>点</b>。每个 ${Lab.term('vertex')} 只是三个数：x、y、z。</p>
             <p>右边这些点在旋转——光看点，你已经能认出它的形状了。换几个形状看看。</p>`,
      key: '一个顶点用 3 个 FP32 存，是 12 字节。一个 10 万顶点的模型，光坐标就 1.2 MB。',
      ui(el, S) { S.chS = Lab.ui.chips(el, { options: SHAPES.map(([v, l]) => ({ value: v, label: l })), value: S.shape, onChange: v => { S.shape = v; S.rebuild(); } }); },
    },
    {
      title: '边：把点连起来',
      body: `<p>把相邻的点用线连起来，就是<b>线框</b>。线框让你看清模型的“骨架”：哪里密、哪里疏、线怎么走。</p>
             <p>建模师说的“布线”“拓扑”，指的就是这些线的走向。好的布线在弯曲处密、平坦处疏。</p>`,
      key: '背面的线画得淡一些——这就是建模软件里线框模式的样子。',
    },
    {
      title: '面：一切都是三角形',
      body: `<p>每三个点围成一个 ${Lab.term('triangle')}，填上颜色，物体就“实”了。</p>
             <p>为什么偏偏是三角形？因为<b>三个点永远在同一个平面上</b>，不会扭曲；而且判断一个像素在不在三角形里非常简单。GPU 每秒能画几十亿个三角形，但它只会画三角形。</p>`,
      key: '建模时常用四边形（布线整齐、好编辑），交给 GPU 前每个四边形都会被切成两个三角形。',
    },
    {
      title: '索引：共用顶点，省一大半',
      body: `<p>立方体有 12 个三角形，如果每个三角形都存自己的 3 个点，要存 36 个点；可立方体其实只有 <b>8 个角</b>。</p>
             <p>所以网格分两张表：<b>顶点表</b>存坐标，${Lab.term('indexbuf')} 只存“这个三角形用第几号点”。右边每个三角形亮起时，看它引用了哪三个编号。</p>`,
      key: `这就是 ${Lab.term('meshterm')} 的本质：顶点表 + 三角形索引表。OBJ、glTF 这些 3D 文件格式里存的就是这两张表。`,
    },
    {
      title: '分辨率：面越多，越圆',
      body: `<p>球面是弯的，三角形是平的。想让球看起来圆，就得用更多、更小的三角形去拼。</p>
             <p>拖动滑块：面少的时候，轮廓是一圈折线；面多了才光滑。但面数越多，文件越大、渲染越慢。</p>`,
      key: '游戏角色常用几万个面，电影级模型上百万。AI 生成的模型刚出来时往往面数过多，需要“减面”（下一幕「AI + 3D 生成」会讲）。',
      ui(el, S) { Lab.ui.slider(el, { label: '每圈分段数', min: 4, max: 48, step: 1, value: S.res, fmt: v => String(v), onInput: v => { S.res = v; S.rebuild(); } }); S.roR = Lab.ui.readouts(el, [['v', '顶点'], ['f', '三角面']]); S.rebuild(); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { shape: 'sphere', res: 14, m: null, vis: [1, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    S.rebuild = () => { S.m = make(S.shape, S.res); if (S.roR) { S.roR.set('v', String(S.m.v.length)); S.roR.set('f', String(S.m.f.length)); } };
    S.rebuild();
    const BOX = M3.box();

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3, d4].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['顶点', '线框', '三角面', '顶点表 + 索引表', `${S.m.f.length} 个三角面`][api.step] || '';
    };
    const view = (A, mob, frac = .38) => ({ cx: A.x + A.w / 2, cy: A.y + A.h * .46, s: Math.min(A.w, A.h) * (mob ? .34 : frac) });

    function d0(A, t, mob) {
      const V = view(A, mob);
      M3.render(ctx, S.m, { ...V, ax: .35, ay: t * .5, mode: 'points', pointCol: L.rgba(api.A, .9), r: mob ? 1.8 : 2.4 });
      T(`${S.m.v.length} 个顶点`, A.x + A.w / 2, A.y + A.h - 20, { align: 'center', size: mob ? 13 : 16, font: 'mono', color: api.A });
    }
    function d1(A, t, mob) {
      const V = view(A, mob);
      M3.render(ctx, S.m, { ...V, ax: .35, ay: t * .5, mode: 'wire', wireCol: (i, back) => back ? 'rgba(255,255,255,.08)' : L.rgba(api.A, .75) });
      T('线框：正面实、背面淡', A.x + A.w / 2, A.y + A.h - 20, { align: 'center', size: mob ? 12 : 15, color: C.fg2 });
    }
    function d2(A, t, mob) {
      const V = view(A, mob), hue = i => [api.A, C.ice, C.gold, C.violet][i % 4];
      M3.render(ctx, S.m, { ...V, ax: .35, ay: t * .5, mode: 'flat', edges: 'rgba(5,6,11,.5)', col: (i, sh) => L.rgba(hue(i), .2 + .75 * sh) });
      T(`${S.m.f.length} 个三角形 · 每个颜色不同，方便看清`, A.x + A.w / 2, A.y + A.h - 20, { align: 'center', size: mob ? 11 : 14, color: C.fg2 });
    }
    function d3(A, t, mob) {
      const hot = Math.floor(t * .8) % 12, tri = BOX.f[hot];
      const V = { cx: A.x + A.w * (mob ? .5 : .3), cy: A.y + A.h * (mob ? .3 : .45), s: Math.min(A.w, A.h) * (mob ? .18 : .2) };
      const P = M3.render(ctx, BOX, { ...V, ax: .5, ay: .7, mode: 'flat', col: (i, sh) => i === hot ? L.rgba(C.gold, .8) : L.rgba(api.A, .1 + .4 * sh), edges: 'rgba(255,255,255,.25)', cull: true });
      P.forEach((p, i) => { const on = tri.includes(i); g.circle(ctx, p[0], p[1], on ? 5 : 3, on ? C.gold : C.fg2); T(String(i), p[0] + 8, p[1] - 8, { size: 11, font: 'mono', color: on ? C.gold : C.fg3 }); });
      // tables
      const tx = mob ? A.x : A.x + A.w * .52, ty = mob ? A.y + A.h * .6 : A.y + 20, rh = mob ? 13 : 19;
      T('顶点表（8 行）', tx, ty, { size: mob ? 10.5 : 12.5, color: api.A });
      BOX.v.forEach((v, i) => T(`${i}: (${v.map(x => (x > 0 ? ' ' : '') + x).join(', ')})`, tx, ty + 18 + i * rh, { size: mob ? 9 : 11.5, font: 'mono', color: tri.includes(i) ? C.gold : C.fg3 }));
      const ix = tx + (mob ? 150 : 190);
      T('索引表（12 行）', ix, ty, { size: mob ? 10.5 : 12.5, color: C.gold });
      BOX.f.forEach((f, i) => T(`${f.join('  ')}`, ix, ty + 18 + i * rh, { size: mob ? 9 : 11.5, font: 'mono', color: i === hot ? C.gold : C.fg3 }));
      const by = ty + 18 + 12 * rh + 14;
      if (!mob) { T('共用顶点：8 个点 × 12 字节 + 36 个编号 × 4 字节 = 240 字节', tx, by, { size: 11.5, color: C.mint }); T('不共用：36 个点 × 12 字节 = 432 字节', tx, by + 20, { size: 11.5, color: C.fg3 }); }
    }
    function d4(A, t, mob) {
      const V = view(A, mob, .36);
      M3.render(ctx, S.m, { ...V, ax: .35, ay: t * .4, mode: 'flat', edges: 'rgba(255,255,255,.18)', col: (i, sh) => L.rgba(api.A, .12 + .8 * sh) });
      const bytes = S.m.v.length * 12 + S.m.f.length * 12;
      T(`约 ${(bytes / 1024).toFixed(1)} KB（坐标 + 索引）`, A.x + A.w / 2, A.y + A.h - 20, { align: 'center', size: mob ? 12 : 15, font: 'mono', color: C.fg2 });
    }

    return S;
  },
});
})();
