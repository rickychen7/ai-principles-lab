/* AI+3D · 出模型：从图到网格 — the main pipeline: image → encoder → 3D latent denoising → SDF → marching cubes → cleanup; other routes */
(() => {
const L = window.Lab, C = L.C, g = L.g, M3 = L.m3;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  bgremove: { name: '去背景', def: '生成前先把输入图里的物体抠出来，去掉背景和杂物。模型只该看到要生成的那个东西。', ch: '3d-shape' },
  crossattn:{ name: '交叉注意力', def: '一组 token 去“看”另一组 token：这里是 3D 潜向量去看输入图片切成的小块，从中取信息来决定形状。', ch: '3d-shape' },
  decimate: { name: '减面', def: '在尽量保持外形的前提下，合并三角形、减少面数。生成出来的上百万个面，常被减到几万甚至几千个。', ch: '3d-shape' },
  retopo:   { name: '重拓扑', def: '重新布线：把杂乱的三角形换成整齐的四边形网格，方便编辑、绑定骨骼和做动画。', ch: '3d-shape' },
});

// target shape: a rubber-duck from three spheres; sample its outer surface
const PARTS = [[[0, -.15, 0], [.62, .45, .48]], [[.42, .38, 0], [.3, .3, .3]], [[.78, .32, 0], [.14, .06, .1]]];
const inside = (p, skip) => PARTS.some(([c, r], i) => i !== skip && ((p[0] - c[0]) / r[0]) ** 2 + ((p[1] - c[1]) / r[1]) ** 2 + ((p[2] - c[2]) / r[2]) ** 2 < 1);
const rng = L.rng(14);
const TARGET = []; while (TARGET.length < 1100) { const k = rng() < .62 ? 0 : rng() < .8 ? 1 : 2, [c, r] = PARTS[k]; const u = rng() * 2 - 1, a = rng() * 6.283, s = Math.sqrt(1 - u * u); const p = [c[0] + r[0] * s * Math.cos(a), c[1] + r[1] * u, c[2] + r[2] * s * Math.sin(a)]; if (!inside(p, k)) TARGET.push([p, k]); }
const NOISE = TARGET.map(() => [L.gauss(rng) * .6, L.gauss(rng) * .6, L.gauss(rng) * .6]);
const STAGES = [['输入图片', '一张图，或文字先生成一张图', C.fg2], ['去背景', '只留物体本身', C.ice], ['图像编码器', '切成小块，变成一串向量', C.violet], ['3D 潜空间去噪', 'DiT · 流匹配 · 约 30~50 步', C.gold], ['VAE 解码', '在 256³~512³ 的网格上查询距离', C.coral], ['Marching Cubes', '距离场 → 三角形网格', '#7fe7d1'], ['后处理', '修洞、去碎片、减面、重拓扑', C.mint]];
const ROUTES = [['优化法（SDS）', '用 2D 模型当“评委”，一点点优化一个 3D 表示', '几十分钟 ~ 小时', 1], ['多视图 + 重建', '先生成多角度图片，再用重建模型拼成 3D', '几秒 ~ 几十秒', 3], ['原生 3D 扩散', '在 3D 潜空间里直接去噪（今天主流）', '十几秒 ~ 几十秒', 5], ['自回归网格', '一个三角形一个三角形写出来', '几十秒 ~ 几分钟', 3]];

L.chapter('3d-shape', {
  learn: ['流水线全貌', '图片怎么引导形状', '在 3D 潜空间里去噪', '解码与提网格', '后处理', '其他路线'],
  takeaway: '主流的“图生 3D”：抠图 → 图像编码 → 在 3D 潜空间里去噪 → 解码成距离场 → Marching Cubes 提网格 → 修复、减面。文字生 3D 通常先文字生图，再走这条路。',
  steps: [
    {
      title: '一张图进去，一个网格出来',
      body: `<p>今天主流的“图片生成 3D”，大致是右边这七步。文字生成 3D 通常多一步：先用图像模型把文字画成一张图。</p>
             <p>其中真正的“生成”只有第 4 步；前面是在理解输入，后面是在把结果变成能用的网格。</p>`,
      key: '这条路线的核心组件——3D VAE + 扩散 Transformer——和图像生成模型几乎一模一样，只是换成了 3D 的潜空间。',
    },
    {
      title: '图片怎么“告诉”模型要什么形状',
      body: `<p>先${Lab.term('bgremove')}，再用一个图像编码器把图片切成小块（比如 16×16 = 256 块），每块变成一个向量。</p>
             <p>去噪时，3D 潜向量通过${Lab.term('crossattn')}去“看”这些图片块：这一部分该是什么形状？图里看不到的背面，就靠模型从训练数据里学到的“常识”去猜。</p>`,
      key: '所以一张图生 3D，正面通常最准，背面靠猜。输入多张不同角度的图片，背面就会更准。',
    },
    {
      title: '在 3D 潜空间里去噪',
      body: `<p>和第 ${Lab.byId.diffusion.n} 章的图像生成一模一样：从一团纯噪声出发，网络每一步预测“往哪走”，走几十步。不同的只是，被去噪的是那组 3D 潜向量。</p>
             <p>右边用表面上的点示意这个过程。拖动滑块，看一团雾怎么一步步变成一只小鸭子。</p>`,
      key: '步数越多越精细、越慢。很多系统用 30~50 步；蒸馏过的快速版本可以压到几步。',
      ui(el, S) {
        S.slT = Lab.ui.slider(el, { label: '去噪进度', min: 0, max: 1, step: .01, value: S.u, fmt: v => `${Math.round(v * 50)} / 50 步`, onInput: v => { S.u = v; S.auto = false; } });
        Lab.ui.button(Lab.ui.row(el), { label: '自动播放', onClick: () => { S.auto = true; S.t0 = null; } });
      },
    },
    {
      title: '解码：网格越细，细节越多',
      body: `<p>去噪完成后，VAE 解码器在一个 n × n × n 的网格上逐点查询距离，得到完整的距离场，再用上一幕的 Marching Cubes 提取三角形。</p>
             <p><b>n 决定细节</b>：256³ 要查 1677 万个点，512³ 要查 1.3 亿个点；提取出的网格从几十万到上百万个面。</p>`,
      key: '分辨率翻倍，查询量乘 8、面数大约乘 4。所以“高清”3D 的代价比高清图片陡得多。',
      ui(el, S) { Lab.ui.seg(el, { options: [64, 128, 256, 512].map(n => ({ value: n, label: `${n}³` })), value: S.res, onChange: v => { S.res = v; } }); S.roR = Lab.ui.readouts(el, [['q', '要查询的点'], ['f', '大约的面数']]); S.syncR(); },
    },
    {
      title: '后处理：减面、修复、重拓扑',
      body: `<p>Marching Cubes 出来的网格又密又乱：上百万个大小差不多的三角形，可能还带着小洞和碎片。直接用在游戏或动画里太重了。</p>
             <p>所以要后处理：修洞、删碎片（上一幕的“网格健康”）、${Lab.term('decimate')}，需要编辑或做动画的还要${Lab.term('retopo')}。</p>`,
      key: '同样的外形，几千个整齐的四边形比一百万个三角形好用得多。这一步也越来越多地交给 AI 来做。',
      ui(el, S) { Lab.ui.slider(el, { label: '目标面数', min: 0, max: 1, step: .01, value: S.dec, fmt: v => `${Math.round(L.lerp(1e6, 3e3, v)).toLocaleString()} 个面`, onInput: v => { S.dec = v; } }); },
    },
    {
      title: '其他几条路线',
      body: `<p>原生 3D 扩散是今天的主流，但不是唯一的路：</p>
             <p><b>优化法</b>（最早的文字生 3D）：用 2D 模型给 3D 表示打分，一点点优化，慢但不需要 3D 数据。<b>多视图 + 重建</b>：先画多角度图，再拼成 3D，快。<b>自回归网格</b>：直接写出三角形，布线好但面数有限。</p>`,
      key: '路线在快速演进：越来越多的系统把几条路线组合起来用。',
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { u: .7, auto: true, t0: null, res: 256, dec: .3, vis: [1, 0, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const cn = n => n >= 1e8 ? `${+(n / 1e8).toPrecision(3)} 亿` : n >= 1e4 ? `${+(n / 1e4).toPrecision(3)} 万` : String(n);
    S.syncR = () => { if (!S.roR) return; const n = S.res; S.roR.set('q', cn(n ** 3)); S.roR.set('f', `≈ ${cn(Math.round(4 * n * n))}`); };
    const PCOL = [C.gold, C.gold, C.coral];
    const drawDuck = (A, t, mob, u, cx, cy, R) => {
      const tt = 1 - L.ease.inOut(u), ay = .5 + t * .25;
      const pts = TARGET.map(([p, k], i) => { const n = NOISE[i], q = M3.rot([L.lerp(p[0], n[0], tt), L.lerp(p[1], n[1], tt), L.lerp(p[2], n[2], tt)], .25, ay); return [q, k]; }).sort((a, b) => b[0][2] - a[0][2]);
      pts.forEach(([q, k]) => g.circle(ctx, cx + q[0] * R, cy - q[1] * R, mob ? 1.5 : 2, L.rgba(tt > .5 ? api.A : PCOL[k], .35 + .55 * (1 - (q[2] + 1) / 2))));
    };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      if (S.auto && api.step === 2) { if (S.t0 == null) S.t0 = t; S.u = L.clamp(((t - S.t0) % 6) / 4.5, 0, 1); S.slT && S.slT.set(S.u); }
      [d0, d1, d2, d3, d4, d5].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['图生 3D 的主流流程', '3D 潜向量 ↔ 图片小块：交叉注意力', '用表面点示意潜空间去噪', `解码分辨率 ${S.res}³`, '减面：保持外形，减少三角形', '四条路线'][api.step] || '';
    };

    function d0(A, t, mob) {
      const n = STAGES.length, hot = Math.floor(t * .9) % n, rh = Math.min(mob ? 40 : 58, (A.h - 10) / n), w = Math.min(A.w * (mob ? .94 : .66), 460), x = A.x + (mob ? (A.w - w) / 2 : 0);
      STAGES.forEach(([a, b, col], i) => {
        const y = A.y + 4 + i * rh, on = i === hot, core = i === 3;
        if (on) g.glow(ctx, x + w / 2, y + rh / 2, w * .5, col, .18);
        box(x, y + 3, w, rh - 10, 10, L.rgba(col, on ? .22 : core ? .12 : .06), L.rgba(col, on || core ? .9 : .35), on || core ? 1.5 : 1);
        T(`${i + 1}  ${a}`, x + 14, y + (rh - 4) / 2, { size: mob ? 11.5 : 14.5, color: C.fg, weight: 500 });
        T(b, x + w - 14, y + (rh - 4) / 2, { align: 'right', size: mob ? 9.5 : 12, color: col });
        if (i < n - 1) g.arrow(ctx, x + w / 2, y + rh - 7, x + w / 2, y + rh + 3, L.rgba(C.fg, .3), 1, 5);
      });
      if (!mob) { drawDuck(A, t, mob, 1, A.x + A.w * .86, A.y + A.h * .45, Math.min(A.w * .12, A.h * .2)); T('生成的形状（示意）', A.x + A.w * .86, A.y + A.h * .45 + Math.min(A.w * .12, A.h * .2) + 30, { align: 'center', size: 11.5, color: C.fg3 }); }
    }

    function d1(A, t, mob) {
      const gs = Math.min(A.w * .3, A.h * .5), gx = A.x + (mob ? 4 : A.w * .04), gy = A.y + A.h * .45 - gs / 2, n = 8, c = gs / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = (i + .5) / n * 2 - 1, y = 1 - (j + .5) / n * 2, isDuck = ((x + .1) / .7) ** 2 + ((y + .2) / .5) ** 2 < 1 || ((x - .4) / .3) ** 2 + ((y - .4) / .3) ** 2 < 1; box(gx + i * c + 1, gy + j * c + 1, c - 2, c - 2, 2, isDuck ? L.rgba(C.gold, .55) : 'rgba(255,255,255,.05)'); }
      T('输入图 → 64 块', gx + gs / 2, gy - 14, { align: 'center', size: mob ? 10.5 : 12, color: C.fg3 });
      const tx = A.x + A.w * (mob ? .62 : .66), tw = Math.min(A.w * .28, 220), th = gs, m = 6;
      for (let k = 0; k < m * m; k++) box(tx + (k % m) * tw / m, gy + Math.floor(k / m) * th / m, tw / m - 3, th / m - 3, 2, L.rgba(api.A, .2 + .35 * (.5 + .5 * Math.sin(t * 2 + k))));
      T('3D 潜向量', tx + tw / 2, gy - 14, { align: 'center', size: mob ? 10.5 : 12, color: api.A });
      const q = Math.floor(t * 1.5) % (m * m), qx = tx + (q % m + .5) * tw / m, qy = gy + (Math.floor(q / m) + .5) * th / m;
      for (let i = 0; i < n * n; i++) { const x = gx + (i % n + .5) * c, y = gy + (Math.floor(i / n) + .5) * c, w = .5 + .5 * Math.sin(q * 1.7 + i * 2.3); if (w < .7) continue; g.line(ctx, qx, qy, x, y, L.rgba(C.gold, (w - .7) * 2), 1); }
      g.circle(ctx, qx, qy, 4, C.fg);
    }

    function d2(A, t, mob) {
      const R = Math.min(A.w, A.h) * (mob ? .3 : .32);
      drawDuck(A, t, mob, S.u, A.x + A.w / 2, A.y + A.h * .48, R);
      T(`第 ${Math.round(S.u * 50)} / 50 步`, A.x + A.w / 2, A.y + A.h - 18, { align: 'center', size: mob ? 12 : 15, font: 'mono', color: C.gold });
    }

    function d3(A, t, mob) {
      const n = S.res, seg = Math.max(5, Math.round(n / 12)), m = M3.sphere(seg, Math.max(4, Math.round(seg * .6)));
      const cx = A.x + A.w * (mob ? .5 : .32), cy = A.y + A.h * .45, R = Math.min(A.w * .5, A.h) * .3;
      M3.render(ctx, m, { cx, cy, s: R, ax: .3, ay: t * .3, mode: 'flat', edges: 'rgba(5,6,11,.5)', col: (i, sh) => L.rgba(C.gold, .15 + .75 * sh) });
      if (mob) return;
      const bx = A.x + A.w * .62, by = A.y + A.h * .22, bw = A.w * .34;
      [[64, '粗：轮廓发圆、细节糊掉'], [128, '一般'], [256, '常用'], [512, '精细：查询量是 256³ 的 8 倍']].forEach(([r, s], i) => {
        const y = by + i * 46, on = r === n, f = Math.log2(r / 32) / 4;
        T(`${r}³`, bx, y, { size: 13, font: 'mono', color: on ? C.gold : C.fg3 });
        box(bx + 56, y - 7, bw - 56, 14, 5, 'rgba(255,255,255,.04)'); box(bx + 56, y - 7, (bw - 56) * f, 14, 5, L.rgba(on ? C.gold : C.fg, on ? .8 : .25));
        T(s, bx + 56, y + 18, { size: 11, color: on ? C.fg2 : C.fg4 });
      });
    }

    function d4(A, t, mob) {
      const v = S.dec, seg = Math.round(L.lerp(40, 7, v)), m = M3.sphere(seg, Math.max(4, Math.round(seg * .6)));
      const cx = A.x + A.w * (mob ? .5 : .32), cy = A.y + A.h * .45, R = Math.min(A.w * .5, A.h) * .3;
      M3.render(ctx, m, { cx, cy, s: R, ax: .3, ay: t * .3, mode: 'flat', edges: 'rgba(255,255,255,.22)', col: (i, sh) => L.rgba(C.mint, .12 + .75 * sh) });
      if (mob) return;
      const x = A.x + A.w * .62, y = A.y + A.h * .3;
      T(`${Math.round(L.lerp(1e6, 3e3, v)).toLocaleString()} 个面`, x, y, { size: 24, font: 'serif', color: C.mint });
      T(`文件大小 ≈ ${(L.lerp(1e6, 3e3, v) * 36 / 1e6).toFixed(1)} MB（只算坐标和索引）`, x, y + 32, { size: 12.5, color: C.fg2 });
      [['电影、3D 打印', 1e6], ['游戏主角', 8e4], ['手机游戏、网页', 1e4]].forEach(([s, f], i) => { const cur = L.lerp(1e6, 3e3, v); T(`${cur <= f ? '✓' : '·'} ${s}：≤ ${f.toLocaleString()}`, x, y + 76 + i * 24, { size: 12.5, color: cur <= f ? C.mint : C.fg4 }); });
    }

    function d5(A, t, mob) {
      const rh = Math.min(mob ? 62 : 84, (A.h - 10) / ROUTES.length);
      ROUTES.forEach(([nm, how, time, pop], i) => {
        const y = A.y + 6 + i * rh, main = i === 2;
        box(A.x, y, A.w, rh - 12, 12, main ? L.rgba(C.gold, .1) : 'rgba(255,255,255,.025)', main ? L.rgba(C.gold, .7) : 'rgba(255,255,255,.1)', main ? 1.4 : 1);
        T(nm, A.x + 16, y + (rh - 12) / 2 - (mob ? 8 : 11), { size: mob ? 13 : 16, color: main ? C.gold : C.fg });
        T(how, A.x + 16, y + (rh - 12) / 2 + (mob ? 10 : 13), { size: mob ? 10 : 12.5, color: C.fg2 });
        if (!mob) T(time, A.x + A.w - 16, y + (rh - 12) / 2, { align: 'right', size: 12.5, font: 'mono', color: C.fg3 });
      });
    }

    return S;
  },
});
})();
