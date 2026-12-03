/* 进阶 · 从噪声走回来 — the optimal denoiser E[x0|xt] (exact for a 1-D mixture), why one step is blurry (real sampling), the score field, ODE vs SDE paths, flow matching's straight lines (all computed) */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  denoiser: { name: '最优去噪器', def: '看到带噪声的 x_t，猜原图 x₀ 的最好办法（平方误差最小）是取条件期望 E[x₀ | x_t]：所有“可能的原图”按可能性加权平均。神经网络学的就是它。', ch: 'denoise-math' },
  score:    { name: '分数 score', def: '概率密度对数的梯度 ∇log p(x)：在每个位置指向“数据更密集”的方向。它和去噪器只差一个简单的换算。', ch: 'denoise-math' },
  odesde:   { name: 'ODE 与 SDE 采样', def: '从噪声走回数据的两种走法：ODE 每步确定地往前走（同一个起点永远到同一个终点）；SDE 每步额外加一点随机扰动。', ch: 'denoise-math' },
  flowmatch:{ name: '流匹配', def: '把噪声和数据之间的路径设成直线 x_t = (1−t)x₀ + tε，让网络学沿这条线走的速度 v = ε − x₀。路径更直，所以用更少的步数就能走到。', ch: 'denoise-math' },
});

// cosine schedule
const ab = t => { const s = .008, f = u => Math.cos((u + s) / (1 + s) * Math.PI / 2) ** 2; return L.clamp(f(t) / f(0), 1e-5, 1); };
// 1-D data: mixture of two narrow Gaussians
const MU = [-1, 1], PI = [.5, .5], S0 = .12;
function post1(x, t) {   // returns { w:[..], E }
  const a = Math.sqrt(ab(t)), v = ab(t) * S0 * S0 + (1 - ab(t));
  const lw = MU.map((m, k) => Math.log(PI[k]) - (x - a * m) ** 2 / (2 * v)), mx = Math.max(...lw), w = lw.map(l => Math.exp(l - mx)), s = w[0] + w[1];
  const K = a * S0 * S0 / v, E = MU.reduce((acc, m, k) => acc + w[k] / s * (m + K * (x - a * m)), 0);
  return { w: w.map(x => x / s), E };
}
function sample1(Kst, n = 3000) {
  const r = L.rng(42), out = [];
  for (let i = 0; i < n; i++) { let x = L.gauss(r); for (let k = 0; k < Kst; k++) { const t = 1 - k / Kst, t2 = 1 - (k + 1) / Kst, a = Math.sqrt(ab(t)), b = Math.sqrt(1 - ab(t)), a2 = Math.sqrt(ab(t2)), b2 = Math.sqrt(1 - ab(t2)), E = post1(x, t).E, eps = (x - a * E) / b; x = a2 * E + b2 * eps; } out.push(x); }
  return out;
}
// 2-D data: spiral
const rngD = L.rng(31);
const spiral = (u, arm) => { const th = u * 2.6 * Math.PI + arm * Math.PI, r = .12 + .78 * u; return [r * Math.cos(th) * 1.3, r * Math.sin(th) * 1.3]; };
const D2 = Array.from({ length: 260 }, (_, i) => { const [x, y] = spiral(rngD(), i % 2); return [x + L.gauss(rngD) * .02, y + L.gauss(rngD) * .02]; });
function E2(x, y, a, b) { let sw = 0, ex = 0, ey = 0, best = -1e9; const lw = D2.map(([dx, dy]) => { const l = -((x - a * dx) ** 2 + (y - a * dy) ** 2) / (2 * b * b); if (l > best) best = l; return l; }); D2.forEach(([dx, dy], i) => { const w = Math.exp(lw[i] - best); sw += w; ex += w * dx; ey += w * dy; }); return [ex / sw, ey / sw]; }
const START = Array.from({ length: 36 }, () => [L.gauss(rngD), L.gauss(rngD)]), KICK = Array.from({ length: 36 * 40 }, () => [L.gauss(rngD), L.gauss(rngD)]);
function paths(mode, Kst = 30) {
  return START.map(([x0, y0], si) => {
    let x = x0, y = y0; const p = [[x, y]];
    for (let k = 0; k < Kst; k++) {
      const t = 1 - k / Kst, t2 = 1 - (k + 1) / Kst;
      if (mode === 'fm') { const a = 1 - t, b = Math.max(t, 1e-3), [ex, ey] = E2(x, y, a, b), a2 = 1 - t2, b2 = t2; const epx = (x - a * ex) / b, epy = (y - a * ey) / b; x = a2 * ex + b2 * epx; y = a2 * ey + b2 * epy; }
      else {
        const A1 = ab(t), A2 = ab(t2), a = Math.sqrt(A1), b = Math.sqrt(1 - A1), a2 = Math.sqrt(A2), b2 = Math.sqrt(1 - A2), [ex, ey] = E2(x, y, a, b), epx = (x - a * ex) / b, epy = (y - a * ey) / b;
        const eta = mode === 'sde' ? 1 : 0, sig = eta * Math.sqrt(Math.max(0, (1 - A2) / (1 - A1) * (1 - A1 / A2))), c = Math.sqrt(Math.max(0, b2 * b2 - sig * sig)), z = KICK[si * 40 + k];
        x = a2 * ex + c * epx + sig * z[0]; y = a2 * ey + c * epy + sig * z[1];
      }
      p.push([x, y]);
    }
    return p;
  });
}

L.chapter('denoise-math', {
  learn: ['去噪器要猜什么', '为什么一步会糊', '分数：指向数据的箭头', 'ODE 与 SDE', '流匹配：走直线'],
  takeaway: '扩散模型的网络只学一件事：看到 x_t，猜 E[x₀ | x_t]（等价地，猜噪声、猜分数、猜速度）。把这个猜测一小步一小步地用起来，就能从纯噪声走回数据。流匹配把路径拉直，所以步数可以更少。',
  steps: [
    {
      title: '去噪器到底要猜什么',
      body: `<p>数据只有两种：要么在 −1 附近，要么在 +1 附近。现在看到一个加了噪声的值 x_t，原来是哪个？</p>
             <p>如果非要给一个数，平方误差最小的答案是<b>按可能性加权平均</b>：P(原来是 −1)·(−1) + P(原来是 +1)·(+1)。这就是${Lab.term('denoiser')}：</p>
             ${Lab.formula('\\hat x_0 = E[x_0\\mid x_t]')}
             <p>拖动 x_t 和 t：噪声小时它很有把握；噪声大时，两边都有可能，答案就落在中间。</p>`,
      key: '神经网络训练时就是在学这个函数：输入 x_t 和 t，输出对 x₀ 的最佳猜测。这里因为数据简单，网页可以精确算出来。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '看到的 x_t', min: -2.5, max: 2.5, step: .01, value: S.x, fmt: v => v.toFixed(2), onInput: v => { S.x = v; } });
        Lab.ui.slider(el, { label: '时刻 t（噪声多少）', min: .02, max: .98, step: .01, value: S.t1, fmt: v => v.toFixed(2), onInput: v => { S.t1 = v; } });
      },
    },
    {
      title: '为什么只走一步会“糊”',
      body: `<p>从纯噪声出发，如果<b>一步</b>直接跳到 E[x₀ | x_t]，所有样本都会落在两堆数据的“平均位置”——也就是中间。生成出来的是一团糊。</p>
             <p>走很多小步：每一步只往猜测的方向挪一点，噪声变小以后再重新猜，就能各自落进正确的那一堆。右边是网页真的跑了 3000 个样本的结果。</p>`,
      key: '这就是扩散模型要走几十步的根本原因，也是“一步生成”很难做好的原因。',
      ui(el, S) { Lab.ui.seg(el, { options: [1, 2, 5, 20, 50].map(k => ({ value: k, label: `${k} 步` })), value: S.K, onChange: v => { S.K = v; S.samp = sample1(v); } }); },
    },
    {
      title: '分数：处处指向数据的箭头',
      body: `<p>在二维空间里，把每个位置的“该往哪走”画成箭头，就得到一个场。它就是${Lab.term('score')}——对数概率密度的梯度，指向数据更密集的地方：</p>
             ${Lab.formula('\\nabla_x \\log p_t(x)=\\frac{\\sqrt{\\bar\\alpha_t}\\,E[x_0\\mid x_t]-x}{1-\\bar\\alpha_t}')}
             <p>拖动 t：噪声大时箭头都粗略地指向中心；噪声小时，箭头精确地指向螺旋的每一条臂。</p>`,
      key: '“预测噪声”“预测原图”“预测分数”“预测速度”，在数学上可以互相换算——不同论文只是选了不同的说法。',
      ui(el, S) { Lab.ui.slider(el, { label: '时刻 t', min: .05, max: .95, step: .01, value: S.t3, fmt: v => v.toFixed(2), onInput: v => { S.t3 = v; } }); },
    },
    {
      title: '两种走法：ODE 和 SDE',
      body: `<p>有了每一步的方向，怎么走？${Lab.term('odesde')}：</p>
             <p><b>ODE（确定性）</b>：每步严格沿着方向走，同一个起点永远走到同一个终点，路线平滑（DDIM 就是这样）。<b>SDE（随机）</b>：每步再额外加一点随机扰动，路线抖动，但更能“纠错”，样本也更多样（DDPM 原版）。</p>
             <p>右边 36 个起点完全相同，两种走法真实算出的路径。</p>`,
      key: '确定性的 ODE 走法让“同一个随机种子 → 同一张图”成为可能，也方便用更少步数。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 'ode', label: 'ODE 确定性' }, { value: 'sde', label: 'SDE 随机' }], value: S.mode, onChange: v => { S.mode = v; S.paths = paths(v); S.t4 = 0; } }); },
    },
    {
      title: '流匹配：把路线拉直',
      body: `<p>${Lab.term('flowmatch')} 换了一种加噪方式：数据和噪声之间直接连直线 x_t = (1−t)x₀ + tε。网络学的是沿这条线走的速度。</p>
             <p>右边是<b>训练时</b>每一对“数据点 ↔ 噪声”之间的路径：扩散（方差保持）是一段弧线，速度一路在变；流匹配是直线，速度恒定为 ε − x₀，网络要学的目标更简单。</p>
             <p>实际采样时的路线是许多条这样的路径“平均”出来的，两种方法都会有些弯曲；但流匹配的训练更简单稳定，配合一些技巧更容易用少量步数走到。新一代图像、视频、3D 模型大多改用了它。</p>`,
      key: `第 ${Lab.byId['gen-methods'].n} 章“四种生成方法”的扩散演示，用的就是流匹配 + 最优去噪器。`,
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 'vp', label: '扩散：弧线' }, { value: 'fm', label: '流匹配：直线' }], value: S.mode5, onChange: v => { S.mode5 = v; S.t5 = 0; } }); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { x: .3, t1: .5, K: 1, samp: null, t3: .4, mode: 'ode', paths: null, t4: 0, mode5: 'fm', t5: 0, field: null, fieldT: -1, vis: [1, 0, 0, 0, 0] };
    S.samp = sample1(1); S.paths = paths('ode');
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const plane = (A, mob) => { const s = Math.min(A.h - 50, A.w * (mob ? .95 : .62)); return { x: A.x + (mob ? (A.w - s) / 2 : 0), y: A.y + 8, s, X: v => A.x + (mob ? (A.w - s) / 2 : 0) + (v + 2.4) / 4.8 * s, Y: v => A.y + 8 + (2.4 - v) / 4.8 * s }; };
    const drawData = P => D2.forEach(([x, y]) => g.circle(ctx, P.X(x), P.Y(y), 1.6, 'rgba(238,240,247,.3)'));

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      if (api.step === 3) S.t4 += dt; if (api.step === 4) S.t5 += dt;
      [d0, d1, d2, d3, d4].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['两团数据 · 精确计算的条件期望', '3000 个样本 · 真实采样', '分数场 · 由数据精确计算', '36 个相同的起点', '训练时每一对“数据 ↔ 噪声”之间的路径'][api.step] || '';
    };

    function d0(A, t, mob) {
      const { w, E } = post1(S.x, S.t1), a = Math.sqrt(ab(S.t1));
      const V = L.view({ x: A.x + 10, y: A.y + 40, w: A.w - 20, h: A.h * .4 }, -2.5, 2.5, 0, 1);
      g.line(ctx, V.x, V.Y(0), V.x + V.w, V.Y(0), 'rgba(255,255,255,.25)', 1);
      MU.forEach((m, k) => { const x = V.X(m), h = w[k] * V.h; box(x - 22, V.Y(0) - h, 44, h, 6, L.rgba(k ? C.ice : C.rose, .7)); T(`P(原来是 ${m > 0 ? '+' : ''}${m}) = ${(w[k] * 100).toFixed(0)}%`, x, V.Y(0) - h - 12, { align: 'center', size: mob ? 10.5 : 13, font: 'mono', color: k ? C.ice : C.rose }); });
      g.line(ctx, V.X(S.x), V.y - 10, V.X(S.x), V.Y(0) + 10, '#fff', 1.4, [4, 3]); T(`看到 x_t = ${S.x.toFixed(2)}`, V.X(S.x), V.Y(0) + 24, { align: 'center', size: mob ? 10.5 : 12, font: 'mono', color: C.fg });
      g.circle(ctx, V.X(E), V.Y(0), 8, C.gold, '#fff', 1.5); T(`猜测 E[x₀|x_t] = ${E.toFixed(2)}`, V.X(E), V.Y(0) + 44, { align: 'center', size: mob ? 12 : 15, font: 'mono', color: C.gold });
      // the whole denoiser curve E(x) at this t
      const V2 = L.view({ x: A.x + 40, y: A.y + A.h * .62, w: A.w - 60, h: A.h * .3 }, -2.5, 2.5, -1.2, 1.2);
      g.axes(ctx, V2, { xt: [-2, 0, 2], yt: [-1, 0, 1], xl: mob ? '' : 'x_t', yl: 'E[x₀|x_t]' });
      ctx.beginPath(); for (let i = 0; i <= 100; i++) { const x = -2.5 + i / 20, y = V2.Y(post1(x, S.t1).E); i ? ctx.lineTo(V2.X(x), y) : ctx.moveTo(V2.X(x), y); } ctx.strokeStyle = C.gold; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
      g.circle(ctx, V2.X(S.x), V2.Y(E), 4, '#fff');
      void a;
    }

    function d1(A, t, mob) {
      const lo = -2, hi = 2, bins = 60, cnt = new Array(bins).fill(0); S.samp.forEach(v => { const b = Math.floor((v - lo) / (hi - lo) * bins); if (b >= 0 && b < bins) cnt[b]++; });
      const mx = Math.max(...cnt), V = L.view({ x: A.x + 10, y: A.y + 40, w: A.w - 20, h: A.h - 120 }, lo, hi, 0, mx * 1.1);
      cnt.forEach((c, i) => box(V.X(lo + i / bins * (hi - lo)) + .5, V.Y(c), V.w / bins - 1, V.Y(0) - V.Y(c), 1.5, L.rgba(api.A, .7)));
      g.line(ctx, V.x, V.Y(0), V.x + V.w, V.Y(0), 'rgba(255,255,255,.2)', 1);
      MU.forEach(m => { g.line(ctx, V.X(m), V.y, V.X(m), V.Y(0), L.rgba(C.gold, .5), 1.2, [4, 4]); T('真实数据', V.X(m), V.y - 8, { align: 'center', size: 11, color: C.gold }); });
      const inPeaks = S.samp.filter(v => Math.abs(Math.abs(v) - 1) < .4).length / S.samp.length;
      T(`${S.K} 步：${(inPeaks * 100).toFixed(0)}% 的样本落在真实数据附近`, A.x + 10, A.y + A.h - 40, { size: mob ? 12 : 15, color: inPeaks > .8 ? C.mint : C.amber });
      T(S.K === 1 ? '一步：全部挤在中间——两堆数据的“平均”' : '', A.x + 10, A.y + A.h - 16, { size: mob ? 11 : 13, color: C.fg3 });
    }

    function d2(A, t, mob) {
      const P = plane(A, mob); box(P.x, P.y, P.s, P.s, 10, 'rgba(255,255,255,.015)', 'rgba(255,255,255,.08)'); drawData(P);
      const A1 = ab(S.t3), a = Math.sqrt(A1), b = Math.sqrt(1 - A1), n = 16;
      if (S.fieldT !== S.t3) { S.field = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = -2.2 + (i + .5) / n * 4.4, y = -2.2 + (j + .5) / n * 4.4, [ex, ey] = E2(x, y, a, b); S.field.push([x, y, (a * ex - x) / (1 - A1), (a * ey - y) / (1 - A1)]); } S.fieldT = S.t3; }
      S.field.forEach(([x, y, sx, sy]) => { const l = Math.hypot(sx, sy) || 1, s = Math.min(1, l / 6) * P.s / n * .8 + 3; g.arrow(ctx, P.X(x), P.Y(y), P.X(x) + sx / l * s, P.Y(y) - sy / l * s, L.rgba(C.gold, .4 + .5 * Math.min(1, l / 8)), 1.2, 5); });
      if (!mob) T(S.t3 > .7 ? '噪声大：箭头大致指向中心' : S.t3 < .25 ? '噪声小：箭头精确指向每条臂' : '中间：开始分出两条臂', P.x + P.s + 20, A.y + A.h * .4, { size: 14, color: C.fg2 });
    }

    function d3(A, t, mob) { drawPaths(A, t, mob, S.paths, S.t4, S.mode === 'sde' ? C.rose : C.ice); }
    function d4(A, t, mob) {
      // conditional (training-time) paths between paired data points and noise samples
      const P = plane(A, mob); box(P.x, P.y, P.s, P.s, 10, 'rgba(255,255,255,.015)', 'rgba(255,255,255,.08)'); drawData(P);
      const fm = S.mode5 === 'fm', col = fm ? C.mint : C.ice, u = Math.min(1, (S.t5 % 4) / 3);
      const at = (x0, e, tt) => { if (fm) return [(1 - tt) * x0[0] + tt * e[0], (1 - tt) * x0[1] + tt * e[1]]; const A1 = ab(tt), a = Math.sqrt(A1), b = Math.sqrt(1 - A1); return [a * x0[0] + b * e[0], a * x0[1] + b * e[1]]; };
      ctx.save(); g.rrect(ctx, P.x, P.y, P.s, P.s, 10); ctx.clip();
      START.forEach((e, i) => {
        const x0 = D2[(i * 7) % D2.length];
        ctx.beginPath(); for (let k = 0; k <= 40; k++) { const [x, y] = at(x0, e, k / 40); k ? ctx.lineTo(P.X(x), P.Y(y)) : ctx.moveTo(P.X(x), P.Y(y)); } ctx.strokeStyle = L.rgba(col, .35); ctx.lineWidth = 1.2; ctx.stroke(); ctx.lineWidth = 1;
        const [cx, cy] = at(x0, e, 1 - u); g.circle(ctx, P.X(cx), P.Y(cy), 3, col);
        g.circle(ctx, P.X(e[0]), P.Y(e[1]), 1.8, 'rgba(255,255,255,.35)');
      });
      ctx.restore();
      if (!mob) { T(fm ? '直线：x_t = (1−t)·x₀ + t·ε' : '弧线：x_t = √ᾱ·x₀ + √(1−ᾱ)·ε', P.x + P.s + 20, A.y + A.h * .4, { size: 14, font: 'mono', color: col }); T(fm ? '速度恒定：v = ε − x₀' : '两个系数的平方和为 1，所以是弧线', P.x + P.s + 20, A.y + A.h * .4 + 26, { size: 12.5, color: C.fg3 }); }
    }
    function drawPaths(A, t, mob, ps, tt, col) {
      const P = plane(A, mob); box(P.x, P.y, P.s, P.s, 10, 'rgba(255,255,255,.015)', 'rgba(255,255,255,.08)'); drawData(P);
      ctx.save(); g.rrect(ctx, P.x, P.y, P.s, P.s, 10); ctx.clip();
      const K = ps[0].length - 1, prog = Math.min(K, (tt % 5) / 3.5 * K), k = Math.floor(prog), f = prog - k;
      ps.forEach(p => {
        ctx.beginPath(); for (let i = 0; i <= k; i++) { const [x, y] = p[i]; i ? ctx.lineTo(P.X(x), P.Y(y)) : ctx.moveTo(P.X(x), P.Y(y)); }
        const cur = k < K ? [L.lerp(p[k][0], p[k + 1][0], f), L.lerp(p[k][1], p[k + 1][1], f)] : p[K]; ctx.lineTo(P.X(cur[0]), P.Y(cur[1]));
        ctx.strokeStyle = L.rgba(col, .45); ctx.lineWidth = 1.2; ctx.stroke(); ctx.lineWidth = 1;
        g.circle(ctx, P.X(p[0][0]), P.Y(p[0][1]), 2, 'rgba(255,255,255,.35)'); g.circle(ctx, P.X(cur[0]), P.Y(cur[1]), 3, col);
      });
      ctx.restore();
    }

    return S;
  },
});
})();
