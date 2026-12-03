/* 图形 · 网格健康 — holes (watertight), non-manifold edges, flipped faces, floating fragments; checks computed on the mesh itself */
(() => {
const L = window.Lab, C = L.C, g = L.g, M3 = L.m3;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  watertight:  { name: '水密', def: '网格完全封闭、没有破洞：每条边都恰好被两个三角形共用。3D 打印、计算体积、布尔运算都要求水密。', ch: 'mesh-health' },
  nonmanifold: { name: '非流形', def: '现实中不可能存在的结构：比如一条边连着三个或更多面，或两块只靠一个点粘在一起。很多软件遇到它会出错。', ch: 'mesh-health' },
});

// build a test mesh with a chosen defect
// weld duplicate vertices (the UV sphere repeats the seam and the poles) so edge counting sees one closed surface
const weld = m => { const key = p => p.map(x => Math.round(x * 1e4)).join(','), map = new Map(), v = [], re = m.v.map(p => { const k = key(p); if (!map.has(k)) { map.set(k, v.length); v.push(p); } return map.get(k); }); return { v, f: m.f.map(f => f.map(i => re[i])).filter(f => f[0] !== f[1] && f[1] !== f[2] && f[0] !== f[2]) }; };
const BASE = weld(M3.sphere(14, 9));
function variant(kind) {
  const m = { v: BASE.v.map(p => p.slice()), f: BASE.f.map(f => f.slice()) };
  const mark = new Set();
  if (kind === 'hole') { m.f = m.f.filter(f => { const c = [0, 1, 2].map(k => (m.v[f[0]][k] + m.v[f[1]][k] + m.v[f[2]][k]) / 3); return !(c[2] < -.55 && c[1] > -.2 && c[1] < .55); }); }
  if (kind === 'nonman') { const f0 = m.f[60]; const mid = [0, 1, 2].map(k => (m.v[f0[0]][k] + m.v[f0[1]][k]) / 2 * 1.9); m.v.push(mid); const fin = [f0[0], f0[1], m.v.length - 1]; m.f.push(fin, [f0[1], f0[0], m.v.length - 1]); mark.add(m.f.length - 1); mark.add(m.f.length - 2); }
  if (kind === 'flip') { m.f = m.f.map((f, i) => { if (i % 6 === 0) { mark.add(i); return [f[0], f[2], f[1]]; } return f; }); }
  if (kind === 'frag') { const add = (cx, cy, cz, s) => { const b = M3.box(), o = m.v.length; b.v.forEach(p => m.v.push([cx + p[0] * s, cy + p[1] * s, cz + p[2] * s])); b.f.forEach(f => { m.f.push(f.map(k => k + o)); mark.add(m.f.length - 1); }); }; add(1.35, .6, 0, .12); add(-1.3, -.7, .3, .08); add(.2, 1.4, -.4, .1); }
  return { m, mark };
}
function analyse(m) {
  const E = new Map(); m.f.forEach(f => [[0, 1], [1, 2], [2, 0]].forEach(([a, b]) => { const k = Math.min(f[a], f[b]) + '_' + Math.max(f[a], f[b]); E.set(k, (E.get(k) || 0) + 1); }));
  let boundary = 0, nonman = 0; const bad = [];
  E.forEach((c, k) => { if (c === 1) { boundary++; bad.push([k, 'b']); } if (c > 2) { nonman++; bad.push([k, 'n']); } });
  // consistent winding: each interior edge should appear once in each direction
  const D = new Map(); m.f.forEach(f => [[0, 1], [1, 2], [2, 0]].forEach(([a, b]) => { const k = f[a] + '>' + f[b]; D.set(k, (D.get(k) || 0) + 1); }));
  let wrong = 0; D.forEach((c, k) => { if (c > 1) wrong++; });
  // connected components (union-find over vertices used by faces)
  const par = m.v.map((_, i) => i), fd = x => par[x] === x ? x : (par[x] = fd(par[x]));
  m.f.forEach(f => { par[fd(f[1])] = fd(f[0]); par[fd(f[2])] = fd(f[0]); });
  const comps = new Set(); m.f.forEach(f => comps.add(fd(f[0])));
  return { boundary, nonman, wrong, comps: comps.size, bad };
}

const KINDS = [['hole', '破洞'], ['nonman', '非流形'], ['flip', '翻面'], ['frag', '碎片']];

L.chapter('mesh-health', {
  learn: ['水密：没有破洞', '非流形', '翻面', '碎片', '检查清单'],
  takeaway: '一个“健康”的网格：水密、流形、法线一致、只有一块。看起来没问题的模型，可能在 3D 打印、游戏引擎、布尔运算里处处出错。',
  steps: [
    {
      title: '水密：每条边都被两个面共用',
      body: `<p>一个封闭的物体，表面上<b>每条边都恰好属于两个三角形</b>。如果某条边只属于一个三角形，那里就是一个洞的边缘。没有任何这种边的网格，叫 ${Lab.term('watertight')}。</p>
             <p>右边的球被挖掉了几个面，红色的就是“只有一个面”的边。下面的数字是网页实时数出来的。</p>`,
      key: '不水密的模型没法 3D 打印（切片软件不知道哪里是里面），也算不出体积。',
    },
    {
      title: '非流形：一条边连了三个面',
      body: `<p>现实中的物体表面，任何一条边两侧都只有两个面。如果一条边上“长”出了第三个、第四个面（像一片鳍插在表面上），这条边就是 ${Lab.term('nonmanifold')} 的。</p>
             <p>右边黄色的边被三个以上的面共用。很多建模、打印、物理引擎遇到它会直接报错。</p>`,
      key: '扫描数据、AI 生成的模型、拼接出来的模型，最容易出现非流形边。',
    },
    {
      title: '翻面：相邻的面方向不一致',
      body: `<p>上上章讲过：顶点顺序决定法线方向。如果相邻两个三角形一个朝外、一个朝里，它们共用的那条边会被<b>按同一个方向</b>走两次。</p>
             <p>数一数“方向冲突”的边，就知道有没有翻面。</p>`,
      key: '翻面的模型渲染时会出现黑块或破洞，导出到其他软件后问题会更明显。',
    },
    {
      title: '碎片：漂浮的小块',
      body: `<p>有时网格里除了主体，还混着几块<b>漂浮的小碎片</b>：扫描时的噪点、生成时多出来的残渣。</p>
             <p>把顶点按“是否通过三角形相连”分组，就能数出模型由几块组成（连通分量）。健康的单个物体应该只有 1 块。</p>`,
      key: 'AI 生成的模型常见这种问题：主体旁边飘着几片小三角形。删掉面积很小的连通块是标准的清理步骤。',
    },
    {
      title: '检查清单与修复',
      body: `<p>拿到一个模型（尤其是 AI 生成或扫描的），先过一遍检查清单：<b>水密？流形？法线一致？只有一块？面数合理？</b></p>
             <p>常用修复：补洞、删除非流形结构、统一法线、删碎片；严重时干脆“体素化再重新提取表面”，得到一个干净的新网格。</p>`,
      key: '这正是下一幕「AI + 3D 生成」里 AI 生成模型的“后处理”在做的事。',
      ui(el, S) {
        Lab.ui.chips(el, { options: KINDS.map(([v, l]) => ({ value: v, label: l })), value: S.kind, onChange: v => { S.kind = v; S.fix = 0; S.segFix.set(0); } });
        S.segFix = Lab.ui.seg(el, { options: [{ value: 0, label: '有问题' }, { value: 1, label: '修复后' }], value: S.fix, onChange: v => { S.fix = v; } });
      },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { kind: 'hole', fix: 0, vis: [1, 0, 0, 0, 0] };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const V = {}; KINDS.forEach(([k]) => { V[k] = variant(k); V[k].a = analyse(V[k].m); });
    const CLEAN = { m: BASE, mark: new Set(), a: analyse(BASE) };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      const kinds = ['hole', 'nonman', 'flip', 'frag'];
      for (let i = 0; i < 5; i++) if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; draw(A, t, mob, i < 4 ? V[kinds[i]] : (S.fix ? CLEAN : V[S.kind]), i < 4 ? kinds[i] : S.kind); ctx.globalAlpha = 1; }
      api.cap.textContent = ['红：只属于一个面的边（洞的边缘）', '黄：被三个以上面共用的边', '红面：方向和邻居相反', '颜色不同 = 不相连的块', '检查结果由网页实时计算'][api.step] || '';
    };

    function draw(A, t, mob, it, kind) {
      const { m, mark, a } = it;
      const v = { cx: A.x + A.w * (mob ? .5 : .38), cy: A.y + A.h * .45, s: Math.min(A.w * .5, A.h) * (mob ? .3 : .32), ax: .35, ay: t * .35 };
      M3.render(ctx, m, { ...v, mode: 'flat', cull: kind !== 'hole', light: [-.4, .6, -.7], edges: 'rgba(5,6,11,.45)', col: (i, sh) => mark.has(i) ? (kind === 'flip' ? L.rgba(C.red, .35 + .5 * sh) : kind === 'frag' ? L.rgba(C.violet, .4 + .5 * sh) : L.rgba(C.gold, .5 + .4 * sh)) : `rgba(200,210,230,${.12 + .8 * sh})` });
      // highlight boundary / non-manifold edges
      a.bad.forEach(([k, type]) => {
        const [i, j] = k.split('_').map(Number), p = M3.rot(m.v[i], v.ax, v.ay), q = M3.rot(m.v[j], v.ax, v.ay);
        g.line(ctx, v.cx + p[0] * v.s, v.cy - p[1] * v.s, v.cx + q[0] * v.s, v.cy - q[1] * v.s, type === 'b' ? C.red : C.gold, 2.4);
      });
      // checklist
      const items = [['水密（无洞）', a.boundary === 0, `${a.boundary} 条洞边`], ['流形', a.nonman === 0, `${a.nonman} 条非流形边`], ['法线一致', a.wrong === 0, `${a.wrong} 条方向冲突`], ['只有一块', a.comps === 1, `${a.comps} 块`]];
      const x = mob ? A.x : A.x + A.w * .7, y0 = mob ? A.y + A.h * .82 : A.y + A.h * .3, rh = mob ? 18 : 34;
      items.forEach(([nm, ok, det], i) => {
        const y = y0 + (mob ? Math.floor(i / 2) * rh : i * rh), xx = mob ? x + (i % 2) * A.w / 2 : x;
        T(ok ? '✓' : '✗', xx, y, { size: mob ? 12 : 16, color: ok ? C.mint : C.red });
        T(nm, xx + 18, y, { size: mob ? 10.5 : 14, color: C.fg });
        if (!mob) T(det, xx + 18, y + 16, { size: 11, font: 'mono', color: C.fg3 });
      });
    }

    return S;
  },
});
})();
