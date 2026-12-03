/* 进阶 · 概率与分布 — dice histogram (real sampling), mean & variance, the normal curve, central limit theorem (real sampling), weight initialisation (real forward pass) */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  randvar:  { name: '随机变量', def: '一个“结果不确定”的数：掷骰子的点数、一个像素加的噪声。它的分布描述了每个值出现的可能性有多大。', ch: 'probability' },
  expect:   { name: '期望', def: '按概率加权的平均值，记作 E[X]。大量重复后，平均结果会接近它。', ch: 'probability' },
  variance: { name: '方差', def: '离期望有多远的平方的平均值，衡量“有多分散”。开根号就是标准差 σ。', ch: 'probability' },
  normal:   { name: '正态分布', def: '钟形曲线，由均值 μ 和标准差 σ 决定。约 68% 的值落在 μ±σ 内，95% 落在 μ±2σ 内。AI 里的噪声和权重初始化几乎都用它。', ch: 'probability' },
  clt:      { name: '中心极限定理', def: '很多个独立随机量加起来，不管每个原本是什么分布，总和都会越来越像正态分布。', ch: 'probability' },
});

const gaussPdf = (x, m, s) => Math.exp(-((x - m) ** 2) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI));

L.chapter('probability', {
  learn: ['随机变量与分布', '期望与方差', '正态分布', '中心极限定理', '权重初始化'],
  takeaway: '分布描述“每个结果有多可能”，期望说“平均在哪”，方差说“有多分散”。正态分布无处不在，因为很多小随机量一叠加就会变成它——这也是 AI 里噪声、初始化、归一化的共同语言。',
  steps: [
    {
      title: '随机变量：结果不确定的数',
      body: `<p>掷一个骰子，点数是 1 到 6 中的一个，事先不知道是几——这就是一个${Lab.term('randvar')}。每个点数出现的可能性都是 1/6，这张“可能性表”叫它的<b>分布</b>。</p>
             <p>点“掷 1000 次”，网页真的掷骰子，把每个点数出现的次数画成柱子。掷得越多，柱子越接近一样高。</p>`,
      key: '分布描述的是“长期来看”的规律：单次结果不可预测，大量重复却很稳定。',
      ui(el, S) { const r = Lab.ui.row(el); Lab.ui.button(r, { label: '掷 1000 次', primary: true, onClick: () => S.roll(1000) }); Lab.ui.button(r, { label: '清零', onClick: () => { S.dice = [0, 0, 0, 0, 0, 0]; } }); },
    },
    {
      title: '期望与方差：平均在哪，有多分散',
      body: `<p>${Lab.term('expect')} E[X] 是按概率加权的平均：骰子是 3.5。${Lab.term('variance')} Var[X] 是“离平均有多远”的平方的平均，开根号得到标准差 σ。</p>
             ${Lab.formula('E[X]=\\sum_x p(x)\\,x,\\qquad \\mathrm{Var}[X]=E\\big[(X-E[X])^2\\big]')}
             <p>拖动滑块：把所有值平移，期望跟着动、方差不变；把所有值放大 a 倍，标准差也放大 a 倍，方差放大 a² 倍。</p>`,
      key: '这两条性质在扩散模型里天天用：加噪 = 把数据缩小一点、再加上一份噪声，方差会怎么变，全靠它们算。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '整体平移 + c', min: -3, max: 3, step: .1, value: S.sh, fmt: v => v.toFixed(1), onInput: v => { S.sh = v; } });
        Lab.ui.slider(el, { label: '整体放大 × a', min: .3, max: 2, step: .05, value: S.sc, fmt: v => v.toFixed(2), onInput: v => { S.sc = v; } });
      },
    },
    {
      title: '正态分布：那条钟形曲线',
      body: `<p>${Lab.term('normal')} 由两个数决定：中心 μ 和宽度 σ。不管 μ、σ 是多少，落在 μ±σ 里的永远约 68%，μ±2σ 里约 95%，μ±3σ 里约 99.7%。</p>
             ${Lab.formula('p(x)=\\frac{1}{\\sigma\\sqrt{2\\pi}}\\,e^{-\\frac{(x-\\mu)^2}{2\\sigma^2}}')}
             <p>扩散模型加的“噪声”，就是从标准正态分布 N(0, 1) 里抽的随机数。</p>`,
      key: '把任何正态分布的值减去 μ、除以 σ，就变成了标准正态 N(0,1)——这就是“标准化”，也是 LayerNorm 在做的事。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '中心 μ', min: -2, max: 2, step: .05, value: S.mu, fmt: v => v.toFixed(2), onInput: v => { S.mu = v; } });
        Lab.ui.slider(el, { label: '宽度 σ', min: .3, max: 2, step: .05, value: S.sg, fmt: v => v.toFixed(2), onInput: v => { S.sg = v; } });
      },
    },
    {
      title: '中心极限定理：为什么到处都是正态分布',
      body: `<p>一个 0~1 之间的均匀随机数，分布是平的。两个加起来，变成三角形。加 5 个、10 个、30 个……<b>越来越像钟形曲线</b>。这就是${Lab.term('clt')}。</p>
             <p>拖动滑块，网页每次真的抽 5000 组随机数加起来，画出总和的分布。</p>`,
      key: '神经元的输出是很多个“输入 × 权重”的和——所以即使每一项不是正态的，加起来也接近正态。',
      ui(el, S) { Lab.ui.slider(el, { label: '加几个随机数', min: 1, max: 30, step: 1, value: S.nsum, fmt: v => `${v} 个`, onInput: v => { S.nsum = v; S.resample(); } }); },
    },
    {
      title: 'AI 里的用处：权重该怎么初始化',
      body: `<p>训练开始前，权重要随机初始化成小的正态随机数。可“小”是多小？太小，信号每过一层就缩一点，几十层后变成 0；太大，就一层层放大到爆炸。</p>
             <p>用方差算一算：一层有 n 个输入时，把权重的标准差设成 <b>1/√n</b>，每层输出的方差就能保持不变。右边是网页真的跑了一个 20 层网络，每层输出的标准差。</p>`,
      key: '这就是 Xavier / He 初始化的原理：用方差的性质，让信号在深层网络里不衰减也不爆炸。',
      ui(el, S) { Lab.ui.slider(el, { label: '初始化尺度（1 = 1/√n）', min: .5, max: 1.5, step: .01, value: S.init, fmt: v => `× ${v.toFixed(2)}`, onInput: v => { S.init = v; S.runInit(); } }); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { dice: [0, 0, 0, 0, 0, 0], sh: 0, sc: 1, mu: 0, sg: 1, nsum: 1, sums: [], init: 1, depthStd: [], vis: [1, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 7) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));
    S.roll = n => { for (let i = 0; i < n; i++) S.dice[Math.floor(Math.random() * 6)]++; };
    S.roll(60);
    S.resample = () => { const out = []; for (let i = 0; i < 5000; i++) { let s = 0; for (let k = 0; k < S.nsum; k++) s += Math.random(); out.push(s); } S.sums = out; };
    S.resample();
    S.runInit = () => { const n = 64, r = L.rng(4); let x = Array.from({ length: n }, () => L.gauss(r)); const stds = []; for (let l = 0; l < 20; l++) { const y = new Array(n).fill(0); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) y[i] += x[j] * L.gauss(r) * S.init / Math.sqrt(n); x = y; stds.push(Math.sqrt(x.reduce((s, v) => s + v * v, 0) / n)); } S.depthStd = stds; };
    S.runInit();
    const SAMPLE = (() => { const r = L.rng(2), a = []; for (let i = 0; i < 4000; i++) a.push(1 + (r() + r() + r() - 1.5) * 1.1); return a; })();

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3, d4].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['真实掷骰子', '平移与缩放', 'N(μ, σ²)', '5000 组真实抽样', '64 宽 × 20 层，真实前向计算'][api.step] || '';
    };

    function d0(A, t, mob, dt) {
      const tot = S.dice.reduce((a, b) => a + b, 0) || 1, mx = Math.max(...S.dice) / tot, bw = A.w / 7, base = A.y + A.h * .75, H = A.h * .55;
      S.dice.forEach((c, i) => { const h = dmp(`d${i}`, (c / tot) / Math.max(mx, .25) * H, dt); const x = A.x + bw * (i + .5); box(x, base - h, bw * .7, h, 6, L.rgba(api.A, .7)); T(String(i + 1), x + bw * .35, base + 18, { align: 'center', size: mob ? 14 : 18, font: 'mono', color: C.fg }); T(`${(c / tot * 100).toFixed(1)}%`, x + bw * .35, base - h - 12, { align: 'center', size: mob ? 10 : 12, font: 'mono', color: C.fg2 }); });
      const y16 = base - (1 / 6) / Math.max(mx, .25) * H; g.line(ctx, A.x + bw * .4, y16, A.x + bw * 6.7, y16, L.rgba(C.gold, .7), 1.4, [5, 4]); if (!mob) T('理论值 1/6 ≈ 16.7%', A.x + bw * 6.7, y16 - 10, { align: 'right', size: 11.5, color: C.gold });
      T(`一共掷了 ${tot} 次`, A.x, A.y + 10, { size: mob ? 12 : 15, color: C.fg });
    }

    function d1(A, t, mob) {
      const V = L.view({ x: A.x + 10, y: A.y + 40, w: A.w - 20, h: A.h - 110 }, -4, 6, 0, 1);
      const bins = 60, cnt = new Array(bins).fill(0); let m = 0, v = 0;
      const xs = SAMPLE.map(x => (x - 1) * S.sc + 1 + S.sh); xs.forEach(x => { m += x; }); m /= xs.length; xs.forEach(x => { v += (x - m) ** 2; }); v /= xs.length;
      xs.forEach(x => { const b = Math.floor((x + 4) / 10 * bins); if (b >= 0 && b < bins) cnt[b]++; });
      const mx = Math.max(...cnt);
      cnt.forEach((c, i) => box(V.X(-4 + i / bins * 10) + 1, V.Y(c / mx * .9), V.w / bins - 2, V.Y(0) - V.Y(c / mx * .9), 2, L.rgba(api.A, .55)));
      g.line(ctx, V.X(m), V.y, V.X(m), V.Y(0), C.gold, 2); T(`E = ${m.toFixed(2)}`, V.X(m), V.y - 8, { align: 'center', size: mob ? 11 : 13, font: 'mono', color: C.gold });
      const sd = Math.sqrt(v); ctx.fillStyle = L.rgba(C.gold, .08); ctx.fillRect(V.X(m - sd), V.y, V.X(m + sd) - V.X(m - sd), V.h);
      g.line(ctx, V.x, V.Y(0), V.x + V.w, V.Y(0), 'rgba(255,255,255,.2)', 1);
      T(`σ = ${sd.toFixed(2)}　Var = ${v.toFixed(2)}`, A.x + 10, A.y + A.h - 34, { size: mob ? 12 : 15, font: 'mono', color: C.fg });
      if (!mob) T('金色带子：均值 ± 一个标准差', A.x + A.w - 10, A.y + A.h - 34, { align: 'right', size: 12, color: C.fg3 });
    }

    function d2(A, t, mob) {
      const V = L.view({ x: A.x + 10, y: A.y + 30, w: A.w - 20, h: A.h - 100 }, -6, 6, 0, gaussPdf(0, 0, .3) * 1.05);
      [[3, .08], [2, .14], [1, .24]].forEach(([k, a]) => { ctx.beginPath(); ctx.moveTo(V.X(S.mu - k * S.sg), V.Y(0)); for (let x = S.mu - k * S.sg; x <= S.mu + k * S.sg; x += .02) ctx.lineTo(V.X(x), V.Y(gaussPdf(x, S.mu, S.sg))); ctx.lineTo(V.X(S.mu + k * S.sg), V.Y(0)); ctx.closePath(); ctx.fillStyle = L.rgba(api.A, a); ctx.fill(); });
      ctx.beginPath(); for (let x = -6; x <= 6; x += .02) { const y = V.Y(gaussPdf(x, S.mu, S.sg)); x > -6 ? ctx.lineTo(V.X(x), y) : ctx.moveTo(V.X(x), y); } ctx.strokeStyle = C.fg; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
      g.line(ctx, V.x, V.Y(0), V.x + V.w, V.Y(0), 'rgba(255,255,255,.2)', 1);
      [[1, '68%'], [2, '95%'], [3, '99.7%']].forEach(([k, s], i) => { const x = V.X(S.mu + k * S.sg); if (x < V.x + V.w - 20) T(s, x, V.Y(0) + 16 + i * 0, { align: 'center', size: 10.5, font: 'mono', color: C.fg3 }); });
      T(`μ = ${S.mu.toFixed(2)}　σ = ${S.sg.toFixed(2)}`, A.x + 10, A.y + A.h - 30, { size: mob ? 12 : 15, font: 'mono', color: C.fg });
    }

    function d3(A, t, mob) {
      const n = S.nsum, lo = 0, hi = n, bins = 50, cnt = new Array(bins).fill(0);
      S.sums.forEach(s => { const b = Math.min(bins - 1, Math.floor((s - lo) / (hi - lo) * bins)); cnt[b]++; });
      const mx = Math.max(...cnt), V = L.view({ x: A.x + 10, y: A.y + 30, w: A.w - 20, h: A.h - 100 }, lo, hi, 0, mx * 1.1);
      cnt.forEach((c, i) => box(V.X(lo + i / bins * (hi - lo)) + 1, V.Y(c), V.w / bins - 2, V.Y(0) - V.Y(c), 2, L.rgba(api.A, .6)));
      if (n > 1) { const m = n / 2, sd = Math.sqrt(n / 12), scale = 5000 * (hi - lo) / bins; ctx.beginPath(); for (let k = 0; k <= 120; k++) { const x = lo + k / 120 * (hi - lo), y = V.Y(gaussPdf(x, m, sd) * scale); k ? ctx.lineTo(V.X(x), y) : ctx.moveTo(V.X(x), y); } ctx.strokeStyle = C.gold; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1; }
      g.line(ctx, V.x, V.Y(0), V.x + V.w, V.Y(0), 'rgba(255,255,255,.2)', 1);
      T(n === 1 ? '一个均匀随机数：平的' : n === 2 ? '两个相加：三角形' : `${n} 个相加：几乎就是钟形（金线是正态曲线）`, A.x + 10, A.y + A.h - 30, { size: mob ? 12 : 15, color: n >= 5 ? C.gold : C.fg });
    }

    function d4(A, t, mob) {
      const V = L.view({ x: A.x + (mob ? 40 : 60), y: A.y + 30, w: A.w - (mob ? 50 : 80), h: A.h - (mob ? 100 : 120) }, 1, 20, -3, 3);
      g.axes(ctx, V, { xt: [1, 10, 20], yt: [-3, 0, 3], fmty: v => `10^${v}`, grid: true, xl: '第几层', yl: '输出的标准差' });
      g.line(ctx, V.x, V.Y(0), V.x + V.w, V.Y(0), L.rgba(C.mint, .5), 1.2, [5, 4]);
      ctx.beginPath(); S.depthStd.forEach((s, i) => { const y = V.Y(L.clamp(Math.log10(Math.max(s, 1e-9)), -3, 3)); i ? ctx.lineTo(V.X(i + 1), y) : ctx.moveTo(V.X(i + 1), y); });
      const last = S.depthStd[19], col = last < .1 ? C.red : last > 10 ? C.red : C.mint;
      ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.stroke(); ctx.lineWidth = 1;
      S.depthStd.forEach((s, i) => g.circle(ctx, V.X(i + 1), V.Y(L.clamp(Math.log10(Math.max(s, 1e-9)), -3, 3)), 3, col));
      T(last < .1 ? `第 20 层只剩 ${last.toExponential(1)}：信号消失` : last > 10 ? `第 20 层变成 ${last.toExponential(1)}：信号爆炸` : `第 20 层还是 ${last.toFixed(2)}：保持住了`, A.x, A.y + 8, { size: mob ? 12 : 15, color: col });
    }

    return S;
  },
});
})();
