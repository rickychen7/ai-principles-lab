/* AI+3D · 3D 训练数据 — how much 3D data exists, the cleaning funnel, what one training sample contains, normalisation, licences */
(() => {
const L = window.Lab, C = L.C, g = L.g, M3 = L.m3;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  objaverse: { name: 'Objaverse', def: '目前最常用的公开 3D 数据集：1.0 版约 80 万个模型，XL 版超过 1000 万个（质量参差不齐）。大部分来自网上公开分享的模型。', ch: '3d-data' },
  caption3d: { name: '自动描述', def: '把 3D 模型渲染成图片，再让图像理解模型写一段文字描述，作为“文字 → 3D”训练时的配对文本。', ch: '3d-data' },
});

const SIZES = [['文本（大模型预训练）', 15e12, 'token', C.ice], ['图片（LAION-5B）', 5.85e9, '图文对', C.violet], ['3D · Objaverse-XL', 1e7, '个模型', C.gold], ['3D · Objaverse', 8e5, '个模型', C.gold], ['3D · ShapeNet', 5.1e4, '个模型', C.gold]];
const FUNNEL = [
  ['原始收集', 1e7, '从公开平台、数据集汇总'],
  ['能打开、格式正常', 6e6, '去掉损坏文件、无法解析的格式'],
  ['去重', 3e6, '同一个模型的副本、只改了颜色的变体'],
  ['去掉低质量', 1.2e6, '扫描噪点、碎片、几个方块拼的、过于简单'],
  ['打分筛选', 5e5, '用模型给几何与外观打分，留高分的'],
  ['带好贴图的', 2e5, '训练贴图模型时，还要材质完整、光照干净'],
];
const SAMPLE = [['网格', '归一化后的三角形网格'], ['贴图', '基础色 + PBR 材质'], ['多视角渲染', '几十到上百张图 + 相机参数'], ['表面采样点', '几十万个点 + 法线'], ['SDF / 占用值', '空间采样点到表面的距离'], ['文字描述', '由图像理解模型自动生成']];

L.chapter('3d-data', {
  learn: ['3D 数据有多少', '清洗漏斗', '一条样本里有什么', '对齐方向和大小', '版权与合成数据'],
  takeaway: '3D 数据比图片少几个数量级，而且脏。能用的高质量数据往往只有原始收集的几十分之一——3D 生成模型的上限，很大程度上由数据决定。',
  steps: [
    {
      title: '3D 数据，比图片少一万倍',
      body: `<p>训练大语言模型用十几万亿个 token，图像模型用几十亿张图。而最大的公开 3D 数据集 ${Lab.term('objaverse')}-XL 只有<b>一千万个模型</b>，经典的 ShapeNet 只有 5 万个。</p>
             <p>右边是对数刻度：每一格差 10 倍。</p>`,
      key: '3D 生成的很多设计（借用 2D 模型、先生成多视角图片）都是为了弥补数据太少。',
    },
    {
      title: '清洗：一千万，最后只剩几十万',
      body: `<p>网上收集来的 3D 模型大多不能直接用：打不开的、重复的、扫描出来全是噪点的、几个方块拼成的、只有形状没有贴图的……</p>
             <p>右边是一个典型的清洗漏斗（数字为示意）。点每一层，看它筛掉了什么。</p>`,
      key: '公开论文里，高质量的 3D 训练集通常在几十万到一两百万个模型之间。',
      real: '例如 TRELLIS 论文报告用了约 50 万个筛选后的 3D 资产训练。',
      ui(el, S) { Lab.ui.chips(el, { options: FUNNEL.map((f, i) => ({ value: i, label: f[0] })), value: S.fn, onChange: v => { S.fn = v; } }); },
    },
    {
      title: '一条训练样本里，到底有什么',
      body: `<p>一个 3D 模型要变成“训练样本”，还得预先算出很多东西：</p>
             <p>从各个角度<b>渲染</b>几十到上百张图（训练多视角模型用）；在表面和空间里<b>采样</b>几十万个点，算出每个点到表面的距离（训练形状模型用）；再用图像理解模型写一段${Lab.term('caption3d')}。</p>`,
      key: '光是渲染这一步，几十万个模型 × 上百个视角，就是几千万张图片，要用大量 GPU 跑好几天。',
      ui(el, S) { Lab.ui.chips(el, { options: SAMPLE.map((s, i) => ({ value: i, label: s[0] })), value: S.part, onChange: v => { S.part = v; } }); },
    },
    {
      title: '统一方向和大小',
      body: `<p>来自不同作者的模型，大小差几千倍，有的躺着、有的倒立，坐标原点也不在中心。训练前要统一：<b>移到中心、缩放进同样大小的方框、转到同一个“朝上”方向</b>。</p>
             <p>训练形状模型时，还要把网格修成水密的（上一幕的“网格健康”），否则算不出可靠的距离场。</p>`,
      key: '不统一的话，模型会浪费大量能力去学“这个东西有多大、朝哪边”，而不是学形状本身。',
      ui(el, S) { Lab.ui.button(Lab.ui.row(el), { label: '统一一下', primary: true, onClick: () => { S.normT = 0; } }); },
    },
    {
      title: '版权，与“自己造数据”',
      body: `<p>公开 3D 模型大多有授权协议（比如有的允许商用、有的只能署名使用、有的禁止训练），严谨的团队会按授权筛选数据。</p>
             <p>数据不够，就自己造：程序化生成（家具、建筑这类有规律的东西）、请美术制作、以及用已有的 3D 生成模型生成后再人工筛选——形成“数据飞轮”。</p>`,
      key: '同样的模型结构，谁的数据更多、更干净、更多样，谁生成的效果就更好。',
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { fn: 3, part: 0, normT: 0, vis: [1, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 6) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));
    const cn = n => n >= 1e12 ? `${+(n / 1e12).toPrecision(3)} 万亿` : n >= 1e8 ? `${+(n / 1e8).toPrecision(3)} 亿` : n >= 1e4 ? `${+(n / 1e4).toPrecision(3)} 万` : String(n);
    const SPH = M3.sphere(16, 10), TOR = M3.torus(20, 8), BOX = M3.box();

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      S.normT += dt;
      [d0, d1, d2, d3, d4].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['对数刻度 · 公开数据集规模', '清洗漏斗（数字为示意）', '一条训练样本', '归一化：居中、缩放、朝上', '数据来源'][api.step] || '';
    };

    function d0(A, t, mob, dt) {
      const lo = 4, hi = 13.5, nameW = mob ? 120 : 200, X = v => A.x + nameW + (Math.log10(v) - lo) / (hi - lo) * (A.w - nameW - (mob ? 50 : 90));
      const rh = Math.min(mob ? 40 : 64, (A.h - 60) / SIZES.length);
      for (let e = 5; e <= 13; e += 2) { const x = X(10 ** e); g.line(ctx, x, A.y + 10, x, A.y + 10 + rh * SIZES.length, 'rgba(255,255,255,.06)', 1); T(`10^${e}`, x, A.y + 18 + rh * SIZES.length, { align: 'center', size: 10, font: 'mono', color: C.fg4 }); }
      SIZES.forEach(([nm, v, unit, col], i) => {
        const y = A.y + 10 + i * rh, w = dmp(`s${i}`, X(v) - (A.x + nameW), dt);
        T(nm, A.x, y + rh / 2, { size: mob ? 10.5 : 13, color: C.fg2 });
        box(A.x + nameW, y + rh * .25, Math.max(3, w), rh * .5, 4, L.rgba(col, .75));
        T(`${cn(v)} ${unit}`, A.x + nameW + w + 8, y + rh / 2, { size: mob ? 10 : 12, font: 'mono', color: C.fg });
      });
    }

    function d1(A, t, mob, dt) {
      const n = FUNNEL.length, rh = Math.min(mob ? 40 : 60, (A.h - 60) / n), maxW = A.w * (mob ? .9 : .62), cx = A.x + (mob ? A.w / 2 : maxW / 2 + 10);
      FUNNEL.forEach(([nm, v, why], i) => {
        const y = A.y + 6 + i * rh, w = dmp(`f${i}`, maxW * Math.pow(v / 1e7, .35), dt), on = i === S.fn;
        box(cx - w / 2, y + 4, w, rh - 10, 8, L.rgba(on ? C.gold : api.A, on ? .35 : .12 + .03 * (n - i)), L.rgba(on ? C.gold : api.A, on ? .9 : .4), on ? 1.5 : 1);
        T(nm, cx, y + rh / 2 - (mob ? 0 : 7), { align: 'center', size: mob ? 11 : 13.5, color: C.fg, weight: on ? 500 : 400 });
        if (!mob) T(`≈ ${cn(v)}`, cx, y + rh / 2 + 11, { align: 'center', size: 11, font: 'mono', color: C.fg3 });
      });
      const f = FUNNEL[S.fn];
      if (!mob) {
        const x = A.x + maxW + 40, y = A.y + A.h * .3;
        T(f[0], x, y, { size: 18, font: 'serif', color: C.gold });
        const words = [...f[2]]; let line = '', ly = y + 30; g.font(ctx, 13); words.forEach(c => { if (ctx.measureText(line + c).width > A.x + A.w - x - 10) { T(line, x, ly, { size: 13, color: C.fg2 }); line = ''; ly += 22; } line += c; }); if (line) T(line, x, ly, { size: 13, color: C.fg2 });
        if (S.fn > 0) T(`这一步去掉约 ${Math.round((1 - f[1] / FUNNEL[S.fn - 1][1]) * 100)}%`, x, ly + 32, { size: 13, font: 'mono', color: C.red });
      } else T(f[2], A.x, A.y + A.h - 14, { size: 11, color: C.fg2 });
    }

    function d2(A, t, mob) {
      const cx = A.x + A.w / 2, cy = A.y + A.h * .46, R = Math.min(A.w, A.h) * (mob ? .14 : .16);
      M3.render(ctx, TOR, { cx, cy, s: R, ax: .5, ay: t * .4, mode: 'flat', edges: 'rgba(5,6,11,.4)', col: (i, sh) => L.rgba(C.gold, .2 + .7 * sh) });
      const n = SAMPLE.length;
      SAMPLE.forEach(([nm, sub], i) => {
        const a = -Math.PI / 2 + i / n * Math.PI * 2, rx = Math.min(A.w * .38, R * 3.2), ry = Math.min(A.h * .36, R * 2.4);
        const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry, on = i === S.part, bw = mob ? 96 : 170, bh = mob ? 34 : 50;
        g.line(ctx, cx + Math.cos(a) * R * 1.1, cy + Math.sin(a) * R * 1.1, x, y, L.rgba(on ? C.gold : C.fg, on ? .6 : .15), 1);
        box(x - bw / 2, y - bh / 2, bw, bh, 10, on ? L.rgba(C.gold, .2) : 'rgba(12,15,26,.95)', L.rgba(on ? C.gold : api.A, on ? .9 : .35), on ? 1.5 : 1);
        T(nm, x, y - (mob ? 0 : 8), { align: 'center', size: mob ? 11 : 13.5, color: C.fg });
        if (!mob) T(sub, x, y + 11, { align: 'center', size: 10.5, color: C.fg3 });
      });
      // small illustration for the chosen part
      const k = S.part, ix = cx, iy = cy;
      if (k === 2) for (let v = 0; v < 8; v++) { const a = v / 8 * Math.PI * 2 + t * .2; g.circle(ctx, ix + Math.cos(a) * R * 1.6, iy + Math.sin(a) * R * .5, 3, C.gold); }
      if (k === 3) { const r = L.rng(4); for (let i = 0; i < 120; i++) { const a = r() * 6.283, b = r() * 6.283, p = M3.rot([(0.7 + .3 * Math.cos(b)) * Math.cos(a), .3 * Math.sin(b), (0.7 + .3 * Math.cos(b)) * Math.sin(a)], .5, t * .4); if (p[2] < .1) g.circle(ctx, ix + p[0] * R, iy - p[1] * R, 1.6, C.fg); } }
    }

    function d3(A, t, mob) {
      const k = L.ease.inOut(L.clamp(S.normT / 1.6, 0, 1)), cy = A.y + A.h * .45, n = 3, cw = A.w / n;
      const objs = [[SPH, 2.2, [.6, -.3], 1.2], [BOX, .25, [-.4, .5], 2.4], [TOR, 1.5, [.2, .7], -1.6]];
      objs.forEach(([m, scale, off, rotz], i) => {
        const cx = A.x + cw * (i + .5), s = Math.min(cw, A.h) * .22;
        const sc = L.lerp(scale, 1, k), ox = L.lerp(off[0], 0, k) * s, oy = L.lerp(off[1], 0, k) * s, rz = L.lerp(rotz, 0, k);
        const mm = { v: m.v.map(p => { const c = Math.cos(rz), sn = Math.sin(rz); return [(p[0] * c - p[1] * sn) * sc, (p[0] * sn + p[1] * c) * sc, p[2] * sc]; }), f: m.f };
        box(cx - s * 1.1, cy - s * 1.1, s * 2.2, s * 2.2, 6, null, L.rgba(C.fg, .15 + .4 * k));
        M3.render(ctx, mm, { cx: cx + ox, cy: cy + oy, s: s * (m === BOX ? .7 : 1), ax: .4, ay: .6, mode: 'flat', edges: 'rgba(5,6,11,.4)', col: (j, sh) => L.rgba([C.gold, api.A, C.violet][i], .2 + .7 * sh) });
      });
      T(k < 1 ? '大小、位置、朝向各不相同' : '都居中、缩放进同样的方框、朝向一致', A.x + A.w / 2, A.y + A.h - 20, { align: 'center', size: mob ? 12 : 15, color: k < 1 ? C.amber : C.mint });
    }

    function d4(A, t, mob) {
      const cx = A.x + A.w / 2, cy = A.y + A.h * .45, R = Math.min(A.w, A.h) * .3;
      const nodes = [['公开模型（按授权筛选）', C.ice], ['程序化生成', C.gold], ['美术制作', C.rose], ['生成模型 + 人工筛选', api.A]];
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.283); ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.stroke();
      const a0 = t * .4; g.circle(ctx, cx + Math.cos(a0) * R, cy + Math.sin(a0) * R, 5, C.fg);
      nodes.forEach(([nm, col], i) => { const a = -Math.PI / 2 + i * Math.PI / 2, x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R, bw = mob ? 110 : 190; box(x - bw / 2, y - 18, bw, 36, 18, 'rgba(12,15,26,.95)', L.rgba(col, .8)); T(nm, x, y, { align: 'center', size: mob ? 10.5 : 13, color: C.fg }); });
      T('训练集', cx, cy - 8, { align: 'center', size: mob ? 14 : 18, font: 'serif', color: C.fg }); T('越用越多：数据飞轮', cx, cy + 16, { align: 'center', size: mob ? 10.5 : 12, color: C.fg3 });
    }

    return S;
  },
});
})();
