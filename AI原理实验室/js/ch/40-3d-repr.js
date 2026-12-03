/* AI+3D · 给 AI 的 3D 表示 — six representations, voxel cost, a vecset latent, mesh-as-tokens, comparison */
(() => {
const L = window.Lab, C = L.C, g = L.g, M3 = L.m3;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  vecset:   { name: '潜向量集', def: '把一个形状压成一组（比如 2048 个）向量。解码器拿任何一个空间坐标去“问”这组向量，得到这里的距离或占用值。', ch: '3d-repr' },
  triplane: { name: '三平面', def: '用三张互相垂直的 2D 特征图（XY、YZ、XZ）表示 3D。查一个点时，把它投影到三张图上取特征再相加。能直接复用 2D 网络。', ch: '3d-repr' },
  meshtok:  { name: '网格 token', def: '把网格的每个三角形写成 9 个数（3 个顶点 × xyz），量化成整数，排成一句“话”。用 GPT 一样的自回归模型一个一个生成。', ch: '3d-repr' },
});

const REPS = [
  { n: '点云', tok: '4096 ~ 16384 个点', pro: '简单，和扫描数据一致', con: '没有面，细节有限', col: C.ice },
  { n: '体素', tok: '64³ = 26 万格', pro: '像 3D 像素，最直观', con: '分辨率一高就爆内存', col: C.gold },
  { n: '三平面', tok: '3 × 256 × 256', pro: '能复用 2D 图像网络', con: '复杂形状会互相干扰', col: C.coral },
  { n: '潜向量集', tok: '1024 ~ 4096 个向量', pro: '紧凑，解码成任意分辨率的 SDF', con: '需要先训练一个 3D VAE', col: api => api.A },
  { n: '3D 高斯', tok: '几万 ~ 几十万个椭球', pro: '实时渲染、照片级', con: '不是网格，难编辑、难打印', col: C.violet },
  { n: '网格 token', tok: '每个面 9 个 token', pro: '直接出“像人做的”布线', con: '面数有上限（几千个面）', col: C.rose },
];

L.chapter('3d-repr', {
  learn: ['六种表示', '体素的代价', '潜向量集', '网格 token', '怎么选'],
  takeaway: '给 AI 用的 3D 表示要同时满足：网络好处理、信息够细、能变回网格。今天的主流是“3D VAE 压成潜向量 → 在潜空间里扩散 → 解码成距离场 → 提取网格”。',
  steps: [
    {
      title: '同一个物体，六种给 AI 的存法',
      body: `<p>上一幕讲过，3D 可以存成网格、体素、SDF、3D 高斯……但<b>给神经网络学</b>和<b>给人用</b>，要求不一样：网络需要固定大小、规整、连续的输入；网格的顶点数不固定、连接关系不规则，最难直接学。</p>
             <p>点下面每种表示，看它的规模和优缺点。</p>`,
      key: '选对表示，3D 生成就成功了一半。很多关键论文的贡献，就是提出了一种新的表示。',
      ui(el, S) { Lab.ui.chips(el, { options: REPS.map((r, i) => ({ value: i, label: r.n })), value: S.rep, onChange: v => { S.rep = v; } }); },
    },
    {
      title: '体素：分辨率翻一倍，数据乘 8',
      body: `<p>体素最直观：把空间切成 n × n × n 的小方块。可它的代价是<b>立方增长</b>：64³ 是 26 万格，256³ 是 1677 万，512³ 是 1.3 亿。</p>
             <p>真正有用的只有表面附近那一薄层，所以现在常用<b>稀疏体素</b>：只存表面附近的格子，数量大约随 n² 增长。</p>`,
      key: '这就是“直接在 3D 里做扩散”早期很难做细的原因，也是潜空间表示流行起来的原因。',
      ui(el, S) { Lab.ui.slider(el, { label: '分辨率 n', min: 4, max: 9, step: 1, value: S.lg, fmt: v => `${2 ** v}³`, onInput: v => { S.lg = v; } }); S.roV = Lab.ui.readouts(el, [['d', '稠密体素'], ['s', '稀疏（只存表面）']]); S.syncV(); },
    },
    {
      title: '潜向量集：用几千个向量描述形状',
      body: `<p>今天效果最好的一类做法，先训练一个 <b>3D VAE</b>：从物体表面采样几万个点，用注意力把它们压成一组固定数量的向量（比如 2048 个），这叫 ${Lab.term('vecset')}。</p>
             <p>解码时，拿空间里任意一点 (x, y, z) 去“问”这组向量：这里离表面多远？问遍一个网格的所有点，就得到完整的距离场。</p>`,
      key: '好处：大小固定、和 Transformer 天然契合、解码分辨率可以随意调。扩散模型只需要在这几千个向量上去噪。',
    },
    {
      title: '网格 token：像写句子一样写网格',
      body: `<p>另一条路：干脆直接生成网格。把每个三角形写成 9 个数（三个顶点的 x、y、z），量化成 0~127 的整数，所有三角形按顺序排成一长串——这就是 ${Lab.term('meshtok')}。</p>
             <p>然后用 GPT 一样的自回归模型，一个 token 一个 token 地写出网格。</p>`,
      key: '好处：布线干净、像建模师做的，面数少。缺点：序列很长，目前通常只能做几千个面以内的模型。',
    },
    {
      title: '怎么选？',
      body: `<p>没有万能的表示。大致的分工：</p>
             <p><b>形状生成</b>主流用潜向量集或稀疏体素潜变量，解码成 SDF 再提网格；<b>场景重建</b>用 3D 高斯；<b>需要干净布线</b>的（游戏资产）用网格 token 或后处理重拓扑；<b>借力 2D 模型</b>的用三平面或多视图。</p>`,
      key: '下一章，跟着主流路线，看一张图片怎么一步步变成一个网格。',
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { rep: 3, lg: 6, vis: [1, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const colOf = r => typeof r.col === 'function' ? r.col(api) : r.col;
    const cn = n => n >= 1e8 ? `${+(n / 1e8).toPrecision(3)} 亿` : n >= 1e4 ? `${+(n / 1e4).toPrecision(3)} 万` : String(n);
    S.syncV = () => { if (!S.roV) return; const n = 2 ** S.lg; S.roV.set('d', `${cn(n ** 3)} 格`); S.roV.set('s', `≈ ${cn(Math.round(6 * n * n * 1.5))} 格`); };
    const rnd = L.rng(8), PTS = Array.from({ length: 700 }, () => { const a = rnd() * 6.283, b = rnd() * 6.283; return [(0.65 + .3 * Math.cos(b)) * Math.cos(a), .3 * Math.sin(b), (0.65 + .3 * Math.cos(b)) * Math.sin(a)]; });
    const TOR = M3.torus(22, 9);

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      if (api.step === 1) S.syncV();
      [d0, d1, d2, d3, d4].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob); ctx.globalAlpha = 1; } });
      api.cap.textContent = [REPS[S.rep].n, `体素 ${2 ** S.lg}³`, '3D VAE：点 → 潜向量集 → 任意点查询', '网格 → token 序列', '大致的分工'][api.step] || '';
    };

    function d0(A, t, mob) {
      const r = REPS[S.rep], col = colOf(r), cx = A.x + A.w / 2, cy = A.y + A.h * .42, R = Math.min(A.w, A.h) * .24, ay = t * .4;
      if (S.rep === 0) PTS.forEach(p => { const q = M3.rot(p, .5, ay); if (q[2] < .2) g.circle(ctx, cx + q[0] * R, cy - q[1] * R, 1.8, L.rgba(col, .85)); });
      if (S.rep === 1) { const n = 12, c = R * 2 / n, cubes = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) { const x = (i + .5) / n * 2 - 1, y = (j + .5) / n * 2 - 1, z = (k + .5) / n * 2 - 1, q = Math.hypot(Math.hypot(x, z) - .65, y); if (q < .3 && q > .12) cubes.push(M3.rot([x, y, z], .5, ay)); } cubes.sort((a, b) => b[2] - a[2]).forEach(p => box(cx + p[0] * R - c * .45, cy - p[1] * R - c * .45, c * .9, c * .9, 1.5, L.rgba(col, .3 + .4 * (1 - (p[2] + 1) / 2)), 'rgba(5,6,11,.5)')); }
      if (S.rep === 2) { const s = R * 1.1; [[0, '#ffb38a'], [1, '#9fd8ff'], [2, '#b9f27c']].forEach(([k, c2]) => { ctx.save(); ctx.translate(cx + (k - 1) * s * 1.15, cy); ctx.transform(1, k === 1 ? .3 : 0, k === 2 ? .3 : 0, 1, 0, 0); for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) { const v = Math.sin(i * .9 + k) * Math.cos(j * .7 - k) * .5 + .5; ctx.fillStyle = L.rgba(c2, .1 + .6 * v); ctx.fillRect(-s / 2 + i * s / 10, -s / 2 + j * s / 10, s / 10 - 1, s / 10 - 1); } ctx.restore(); T(['XY', 'YZ', 'XZ'][k], cx + (k - 1) * s * 1.15, cy + s * .7, { align: 'center', size: 12, font: 'mono', color: c2 }); }); }
      if (S.rep === 3) { const n = 48; for (let i = 0; i < n; i++) { const x = cx - R * 1.4 + (i % 12) * R * 2.8 / 12, y = cy - R * .6 + Math.floor(i / 12) * R * .4; box(x, y, R * 2.8 / 12 - 4, R * .32, 3, L.rgba(col, .2 + .5 * (.5 + .5 * Math.sin(t * 2 + i * .7)))); } T('…… 共 2048 个向量，每个 64 维', cx, cy + R * 1.2, { align: 'center', size: 12, color: C.fg3 }); }
      if (S.rep === 4) { const rr = L.rng(2); for (let i = 0; i < 220; i++) { const p = M3.rot(PTS[i * 3 % PTS.length], .5, ay); if (p[2] > .25) continue; ctx.save(); ctx.translate(cx + p[0] * R, cy - p[1] * R); ctx.rotate(rr() * 3); ctx.scale(1, .5); const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 13); const c2 = [C.violet, C.pink, C.ice][i % 3]; gr.addColorStop(0, L.rgba(c2, .6)); gr.addColorStop(1, L.rgba(c2, 0)); ctx.fillStyle = gr; ctx.fillRect(-13, -13, 26, 26); ctx.restore(); } }
      if (S.rep === 5) { M3.render(ctx, TOR, { cx, cy, s: R, ax: .5, ay, mode: 'flat', edges: 'rgba(5,6,11,.6)', col: (i, sh) => L.rgba(col, .15 + .7 * sh) }); }
      const y = A.y + A.h - (mob ? 56 : 70);
      T(`规模：${r.tok}`, A.x, y, { size: mob ? 11 : 14, font: 'mono', color: col });
      T(`✓ ${r.pro}`, A.x, y + (mob ? 18 : 24), { size: mob ? 10.5 : 13, color: C.mint }); T(`✗ ${r.con}`, A.x, y + (mob ? 36 : 46), { size: mob ? 10.5 : 13, color: C.red });
    }

    function d1(A, t, mob) {
      const n = 2 ** S.lg, show = Math.min(n, 16), R = Math.min(A.w * .4, A.h * .62) * .5, cx = A.x + (mob ? A.w / 2 : A.w * .3), cy = A.y + A.h * .42, c = R * 2 / show, cubes = [];
      for (let i = 0; i < show; i++) for (let j = 0; j < show; j++) for (let k = 0; k < show; k++) { const x = (i + .5) / show * 2 - 1, y = (j + .5) / show * 2 - 1, z = (k + .5) / show * 2 - 1, d = Math.hypot(x, y, z); if (d < .9 && d > .9 - 2.2 / show) cubes.push(M3.rot([x, y, z], .4, t * .3)); }
      cubes.sort((a, b) => b[2] - a[2]).forEach(p => box(cx + p[0] * R - c * .46, cy - p[1] * R - c * .46, c * .92, c * .92, 1, L.rgba(C.gold, .3 + .45 * (1 - (p[2] + 1) / 2)), 'rgba(5,6,11,.45)'));
      if (n > 16) T(`（只画了 16³ 的样子）`, cx, cy + R + 18, { align: 'center', size: 11, color: C.fg3 });
      if (mob) return;
      const bx = A.x + A.w * .62, bw = A.w * .34, by = A.y + A.h * .2;
      const lg = v => Math.log10(v) / 9;
      [['稠密 n³', n ** 3, C.red], ['稀疏 ≈ 9n²', 9 * n * n, C.mint]].forEach(([nm, v, col], i) => { const y = by + i * 70; T(nm, bx, y, { size: 13, color: C.fg2 }); box(bx, y + 14, bw, 16, 6, 'rgba(255,255,255,.04)'); box(bx, y + 14, bw * lg(v), 16, 6, L.rgba(col, .75)); T(cn(v), bx + bw * lg(v) + 8, y + 22, { size: 12, font: 'mono', color: C.fg }); });
      T(`每格存 1 个 FP32：稠密 ${((n ** 3) * 4 / 1e6).toFixed(n > 64 ? 0 : 2)} MB`, bx, by + 170, { size: 12.5, font: 'mono', color: C.fg2 });
      T('对数刻度', bx, by + 194, { size: 11, color: C.fg4 });
    }

    function d2(A, t, mob) {
      const cy = A.y + A.h * .42, x1 = A.x + A.w * (mob ? .16 : .14), x2 = A.x + A.w * .5, x3 = A.x + A.w * (mob ? .84 : .86), R = Math.min(A.w * .12, A.h * .22);
      PTS.slice(0, 400).forEach(p => { const q = M3.rot(p, .5, t * .3); if (q[2] < .3) g.circle(ctx, x1 + q[0] * R, cy - q[1] * R, 1.4, L.rgba(C.ice, .8)); });
      T('表面采样点', x1, cy + R + 22, { align: 'center', size: mob ? 10 : 12.5, color: C.ice }); T('几万个', x1, cy + R + 40, { align: 'center', size: 10.5, color: C.fg3 });
      const tw = mob ? 54 : 90, th = R * 1.8;
      for (let k = 0; k < 16; k++) box(x2 - tw / 2 + (k % 4) * tw / 4, cy - th / 2 + Math.floor(k / 4) * th / 4, tw / 4 - 3, th / 4 - 3, 2, L.rgba(api.A, .25 + .45 * (.5 + .5 * Math.sin(t * 2 + k))));
      T('潜向量集', x2, cy + R + 22, { align: 'center', size: mob ? 10 : 12.5, color: api.A }); T('2048 × 64', x2, cy + R + 40, { align: 'center', size: 10.5, font: 'mono', color: C.fg3 });
      g.arrow(ctx, x1 + R + 8, cy, x2 - tw / 2 - 8, cy, L.rgba(C.fg, .35), 1.2, 6); if (!mob) T('编码器（注意力）', (x1 + R + x2 - tw / 2) / 2, cy - 14, { align: 'center', size: 11, color: C.fg3 });
      // query grid on the right: a 2-D slice of the decoded SDF
      const gs = R * 1.8, n = 18;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = (i + .5) / n * 2 - 1, y = (j + .5) / n * 2 - 1, d = Math.abs(Math.hypot(x, y) - .6) - .22; ctx.fillStyle = d < 0 ? 'rgba(110,160,255,.6)' : `rgba(255,170,110,${Math.max(.05, .4 - d)})`; ctx.fillRect(x3 - gs / 2 + i * gs / n, cy - gs / 2 + j * gs / n, gs / n - 1, gs / n - 1); }
      const q = Math.floor(t * 3) % (n * n), qi = q % n, qj = Math.floor(q / n);
      box(x3 - gs / 2 + qi * gs / n, cy - gs / 2 + qj * gs / n, gs / n, gs / n, 1, null, C.fg, 1.5);
      g.arrow(ctx, x2 + tw / 2 + 8, cy, x3 - gs / 2 - 8, cy, L.rgba(C.fg, .35), 1.2, 6); if (!mob) T('解码器：问每个点', (x2 + tw / 2 + x3 - gs / 2) / 2, cy - 14, { align: 'center', size: 11, color: C.fg3 });
      T('距离场（切面）', x3, cy + R + 22, { align: 'center', size: mob ? 10 : 12.5, color: C.gold });
    }

    function d3(A, t, mob) {
      const n = TOR.f.length, shown = Math.floor((t * 40) % (n + 60)), cx = A.x + A.w * (mob ? .5 : .32), cy = A.y + A.h * .4, R = Math.min(A.w * .5, A.h) * .3;
      const sub = { v: TOR.v, f: TOR.f.slice(0, Math.min(n, shown)) };
      M3.render(ctx, sub, { cx, cy, s: R, ax: .6, ay: .5, mode: 'flat', cull: false, edges: 'rgba(5,6,11,.6)', col: (i, sh) => i === shown - 1 ? C.gold : L.rgba(C.rose, .2 + .6 * sh) });
      const f = TOR.f[Math.min(n - 1, Math.max(0, shown - 1))], q = v => Math.round((v + 1) / 2 * 127);
      const toks = f.flatMap(i => TOR.v[i].map(q));
      const tx = mob ? A.x : A.x + A.w * .6, ty = mob ? A.y + A.h * .74 : A.y + A.h * .3;
      T(`第 ${Math.min(n, shown)} / ${n} 个面 → 9 个 token：`, tx, ty, { size: mob ? 10.5 : 13, color: C.fg2 });
      toks.forEach((v, i) => { const x = tx + (i % 9) * (mob ? 34 : 40), y = ty + 22; box(x, y, mob ? 30 : 36, 24, 5, L.rgba([C.rose, C.gold, C.ice][Math.floor(i / 3)], .25), L.rgba([C.rose, C.gold, C.ice][Math.floor(i / 3)], .7)); T(String(v), x + (mob ? 15 : 18), y + 12, { align: 'center', size: mob ? 10 : 12, font: 'mono', color: C.fg }); });
      T(`整个模型 = ${n} × 9 = ${n * 9} 个 token`, tx, ty + 70, { size: mob ? 11 : 13, font: 'mono', color: C.rose });
    }

    function d4(A, t, mob) {
      const rows = [['形状生成', '潜向量集 / 稀疏体素潜变量 → SDF → 网格', api.A], ['场景重建、新视角', '3D 高斯', C.violet], ['干净布线的资产', '网格 token，或生成后重拓扑', C.rose], ['借力 2D 模型', '多视图图片 / 三平面', C.coral]];
      const rh = Math.min(mob ? 60 : 84, (A.h - 20) / rows.length);
      rows.forEach(([a, b, col], i) => { const y = A.y + 10 + i * rh; box(A.x, y, A.w, rh - 12, 12, L.rgba(col, .06), L.rgba(col, .45)); T(a, A.x + 18, y + (rh - 12) / 2 - (mob ? 8 : 10), { size: mob ? 13 : 16, color: col }); T(b, A.x + 18, y + (rh - 12) / 2 + (mob ? 10 : 14), { size: mob ? 10.5 : 13, color: C.fg2 }); });
    }

    return S;
  },
});
})();
