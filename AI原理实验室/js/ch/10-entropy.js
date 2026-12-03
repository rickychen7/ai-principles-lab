/* 进阶 · 似然、熵与 KL 散度 — coin likelihood (computed), log-likelihood = cross-entropy, entropy of a distribution, cross-entropy = entropy + KL, where AI uses KL */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  likelihood: { name: '似然', def: '在某组参数下，“看到手上这批数据”的概率。最大似然：找让这个概率最大的参数。', ch: 'entropy' },
  entropyterm:{ name: '熵', def: '一个分布的“不确定性”，单位是比特：平均要问几个是非题才能猜中结果。越均匀熵越大，越确定熵越小。', ch: 'entropy' },
  kl:         { name: 'KL 散度', def: '衡量两个分布差多远：用分布 Q 去描述真实分布 P，平均多浪费多少比特。永远 ≥ 0，两个分布相同时为 0，而且 P→Q 和 Q→P 不一样。', ch: 'entropy' },
});

const H = p => -p.reduce((s, x) => s + (x > 0 ? x * Math.log2(x) : 0), 0);
const XE = (p, q) => -p.reduce((s, x, i) => s + (x > 0 ? x * Math.log2(Math.max(q[i], 1e-9)) : 0), 0);
const OUT = ['晴', '云', '雨', '雪'];

L.chapter('entropy', {
  learn: ['似然', '最大似然 = 最小交叉熵', '熵：不确定性', '交叉熵 = 熵 + KL', 'AI 里的 KL'],
  takeaway: '训练语言模型 = 最大似然 = 最小化交叉熵 = 最小化 KL 散度——四种说法，同一件事：让模型的分布尽量贴近真实数据的分布。',
  steps: [
    {
      title: '似然：这组参数有多“解释得通”数据',
      body: `<p>抛一枚可能不均匀的硬币 10 次，7 次正面。它正面的概率 p 是多少？</p>
             <p>对每个候选的 p，算“在这个 p 下，正好看到这 10 次结果”的概率——这叫${Lab.term('likelihood')}。右边的曲线在 p = 0.7 最高：最能解释数据的参数，就是最大似然估计。</p>
             ${Lab.formula('L(p)=p^{\\,7}(1-p)^{3}')}`,
      key: '训练模型就是在做最大似然：调参数，让训练数据出现的概率最大。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '候选的 p', min: .01, max: .99, step: .01, value: S.p, fmt: v => v.toFixed(2), onInput: v => { S.p = v; } });
        Lab.ui.slider(el, { label: '10 次里正面几次', min: 0, max: 10, step: 1, value: S.h, fmt: v => `${v} 次`, onInput: v => { S.h = v; } });
      },
    },
    {
      title: '取对数：最大似然 = 最小交叉熵',
      body: `<p>很多个概率相乘会小到电脑存不下，所以取对数变成相加；再加个负号、除以样本数，“越大越好”就变成了“越小越好”：</p>
             ${Lab.formula('-\\frac{1}{N}\\log L = -\\frac{1}{N}\\sum_i \\log q(x_i)')}
             <p>这正是第 ${Lab.byId.softmax.n} 章的<b>交叉熵</b>：每个样本上，模型给正确答案的概率取 −log，再平均。右边每根柱子是一个样本的 −log q。</p>`,
      key: '大模型训练时屏幕上滚动的 loss，就是这个数：平均每个 token 的 −log（正确的下一个字的概率）。',
    },
    {
      title: '熵：一个分布有多“不确定”',
      body: `<p>天气有晴、云、雨、雪四种。如果四种一样可能，要猜中今天的天气最“难”；如果几乎总是晴天，就很容易猜。${Lab.term('entropyterm')}把这种不确定性变成一个数：</p>
             ${Lab.formula('H(P)=-\\sum_x p(x)\\log_2 p(x)')}
             <p>单位是比特：平均要问几个是非题才能猜中。拖动四个概率试试（会自动归一化）。</p>`,
      key: '四种均匀时熵最大（2 比特）；完全确定时熵为 0。语言模型输出分布的熵越低，说明它对下一个字越有把握。',
      ui(el, S) { OUT.forEach((o, i) => Lab.ui.slider(el, { label: o, min: 0, max: 1, step: .01, value: S.w[i], fmt: v => v.toFixed(2), onInput: v => { S.w[i] = v; } })); },
    },
    {
      title: '交叉熵 = 熵 + KL 散度',
      body: `<p>真实分布是 P（蓝），模型以为是 Q（金）。用 Q 去编码 P 的结果，平均要花的比特数叫交叉熵 H(P, Q)。它永远 ≥ H(P)，多出来的部分就是 ${Lab.term('kl')}：</p>
             ${Lab.formula('H(P,Q)=H(P)+D_{\\mathrm{KL}}(P\\,\\|\\,Q)')}
             <p>拖动滑块让 Q 靠近 P：KL 降到 0，交叉熵降到熵本身——这就是训练能达到的极限。</p>`,
      key: 'H(P) 由数据决定、改变不了；所以“最小化交叉熵”和“最小化 KL”是一回事。',
      ui(el, S) { Lab.ui.slider(el, { label: 'Q 有多接近 P', min: 0, max: 1, step: .01, value: S.qk, fmt: v => `${Math.round(v * 100)}%`, onInput: v => { S.qk = v; } }); },
    },
    {
      title: 'AI 里的 KL：一根“别跑太远”的绳子',
      body: `<p>KL 散度在 AI 里经常当作“约束”出现：</p>
             <p><b>RLHF 微调</b>：奖励模型说好就往那边改，但要加一项 KL，让新模型别离原来的模型太远，否则会钻奖励的空子、胡言乱语。<b>VAE</b>：KL 项把潜空间拉向标准正态，所以第 ${Lab.byId.autoencoder.n} 章的地图才没有空洞。<b>知识蒸馏</b>：让小模型的输出分布去贴近大模型的，最小化二者的 KL。</p>`,
      key: '注意 KL 不对称：D(P‖Q) ≠ D(Q‖P)。用哪个方向，会影响模型是“覆盖所有可能”还是“只挑最像的一个”。',
      ui(el, S) { Lab.ui.slider(el, { label: 'KL 约束强度 β', min: 0, max: 1, step: .01, value: S.beta, fmt: v => v.toFixed(2), onInput: v => { S.beta = v; } }); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { p: .5, h: 7, w: [.55, .25, .15, .05], qk: .3, beta: .4, vis: [1, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 7) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));
    const P = [.6, .25, .1, .05], Q0 = [.1, .2, .3, .4];

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3, d4].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = [`${S.h} 次正面 / 10 次 · 曲线由网页计算`, '每个样本的 −log q', '熵由网页实时计算（比特）', 'H(P,Q) = H(P) + KL', 'RLHF：奖励 vs 离原模型的距离（示意）'][api.step] || '';
    };

    function d0(A, t, mob) {
      const h = S.h, n = 10, Lf = p => Math.pow(p, h) * Math.pow(1 - p, n - h), best = h / n, mx = Lf(Math.min(.999, Math.max(.001, best)));
      const V = L.view({ x: A.x + (mob ? 30 : 50), y: A.y + 50, w: A.w - (mob ? 40 : 70), h: A.h - (mob ? 120 : 140) }, 0, 1, 0, 1.1);
      g.axes(ctx, V, { xt: [0, .5, 1], yt: [0, 1], fmty: v => v ? '最大' : '0', xl: 'p', yl: '似然（相对值）' });
      ctx.beginPath(); for (let k = 0; k <= 200; k++) { const p = k / 200, y = V.Y(Lf(p) / mx); k ? ctx.lineTo(V.X(p), y) : ctx.moveTo(V.X(p), y); } ctx.strokeStyle = api.A; ctx.lineWidth = 2.4; ctx.stroke(); ctx.lineWidth = 1;
      g.line(ctx, V.X(best), V.y, V.X(best), V.Y(0), L.rgba(C.gold, .7), 1.4, [5, 4]); T(`最大似然 p = ${best.toFixed(1)}`, V.X(best), V.y - 10, { align: 'center', size: mob ? 11 : 13, color: C.gold });
      g.circle(ctx, V.X(S.p), V.Y(Lf(S.p) / mx), 6, '#fff');
      // coin row
      for (let i = 0; i < n; i++) { const x = A.x + 10 + i * (mob ? 22 : 30), y = A.y + 12; g.circle(ctx, x + 10, y, mob ? 8 : 11, i < h ? L.rgba(C.gold, .85) : 'rgba(255,255,255,.15)'); T(i < h ? '正' : '反', x + 10, y, { align: 'center', size: mob ? 8.5 : 10.5, color: i < h ? '#0b0d14' : C.fg2 }); }
      T(`L(${S.p.toFixed(2)}) = ${Lf(S.p).toExponential(2)}`, A.x + A.w, A.y + 12, { align: 'right', size: mob ? 11 : 13, font: 'mono', color: C.fg });
    }

    function d1(A, t, mob) {
      const n = 20, r = L.rng(9), qs = Array.from({ length: n }, () => .15 + r() * .8);
      const bw = (A.w - 20) / n, base = A.y + A.h * .7, H0 = A.h * .5, mx = -Math.log(.15);
      let s = 0;
      qs.forEach((q, i) => { const v = -Math.log(q); s += v; const h = v / mx * H0; box(A.x + 10 + i * bw + 2, base - h, bw - 4, h, 3, L.rgba(q > .6 ? C.mint : q > .35 ? C.gold : C.red, .75)); if (!mob) T(q.toFixed(2), A.x + 10 + i * bw + bw / 2, base + 14, { align: 'center', size: 9.5, font: 'mono', color: C.fg3 }); });
      g.line(ctx, A.x + 10, base, A.x + A.w - 10, base, 'rgba(255,255,255,.2)', 1);
      const avg = s / n, ya = base - avg / mx * H0; g.line(ctx, A.x + 10, ya, A.x + A.w - 10, ya, C.fg, 1.5, [5, 4]);
      T(`平均 = 交叉熵 loss = ${avg.toFixed(3)}`, A.x + A.w - 10, ya - 12, { align: 'right', size: mob ? 12 : 15, font: 'mono', color: C.fg });
      T('柱子下面的数：模型给正确答案的概率 q。q 越小，−log q 越大（罚得越重）', A.x + 10, A.y + 12, { size: mob ? 10.5 : 13, color: C.fg2 });
    }

    function d2(A, t, mob, dt) {
      const s = S.w.reduce((a, b) => a + b, 0) || 1, p = S.w.map(x => x / s), h = H(p), bw = A.w / 5, base = A.y + A.h * .62, H0 = A.h * .45;
      p.forEach((x, i) => { const hh = dmp(`h${i}`, x * H0, dt), cx = A.x + bw * (i + .75); box(cx - bw * .3, base - hh, bw * .6, hh, 6, L.rgba([C.gold, C.ice, api.A, C.fg][i], .75)); T(OUT[i], cx, base + 18, { align: 'center', size: mob ? 13 : 17, font: 'sc', color: C.fg }); T(`${(x * 100).toFixed(0)}%`, cx, base - hh - 12, { align: 'center', size: mob ? 10.5 : 12, font: 'mono', color: C.fg2 }); });
      const y = base + (mob ? 46 : 64);
      T(`H = ${h.toFixed(2)} 比特`, A.x + A.w / 2, y, { align: 'center', size: mob ? 18 : 26, font: 'serif', color: C.gold });
      const bw2 = Math.min(A.w * .6, 360), bx = A.x + (A.w - bw2) / 2;
      box(bx, y + 22, bw2, 10, 5, 'rgba(255,255,255,.05)'); box(bx, y + 22, bw2 * h / 2, 10, 5, L.rgba(C.gold, .8));
      T('0（完全确定）', bx, y + 46, { size: 10.5, color: C.fg3 }); T('2（四种一样可能）', bx + bw2, y + 46, { align: 'right', size: 10.5, color: C.fg3 });
    }

    function d3(A, t, mob, dt) {
      const q = Q0.map((x, i) => L.lerp(x, P[i], S.qk)), hp = H(P), xe = XE(P, q), kl = xe - hp;
      const bw = A.w / 5, base = A.y + A.h * .5, H0 = A.h * .36;
      P.forEach((x, i) => { const cx = A.x + bw * (i + .75); box(cx - bw * .3, base - x * H0, bw * .28, x * H0, 4, L.rgba(C.ice, .8)); const qq = dmp(`q${i}`, q[i], dt); box(cx + bw * .02, base - qq * H0, bw * .28, qq * H0, 4, L.rgba(C.gold, .8)); T(OUT[i], cx, base + 16, { align: 'center', size: mob ? 12 : 15, font: 'sc', color: C.fg }); });
      if (!mob) { box(A.x, A.y + 6, 10, 10, 2, C.ice); T('P 真实', A.x + 16, A.y + 11, { size: 12, color: C.fg2 }); box(A.x + 90, A.y + 6, 10, 10, 2, C.gold); T('Q 模型', A.x + 106, A.y + 11, { size: 12, color: C.fg2 }); }
      // stacked bar: H(P) + KL
      const sy = base + (mob ? 50 : 70), sw = A.w * .8, sx = A.x + (A.w - sw) / 2, scale = sw / 4;
      box(sx, sy, hp * scale, 24, 4, L.rgba(C.ice, .7)); box(sx + hp * scale, sy, Math.max(0, kl) * scale, 24, 4, L.rgba(C.red, .7));
      T(`H(P) = ${hp.toFixed(2)}`, sx, sy + 40, { size: mob ? 11 : 13, font: 'mono', color: C.ice }); T(`+ KL = ${kl.toFixed(2)}`, sx + hp * scale + 6, sy + 40, { size: mob ? 11 : 13, font: 'mono', color: C.red });
      T(`= 交叉熵 ${xe.toFixed(2)} 比特`, sx + sw, sy + 12, { align: 'right', size: mob ? 12 : 15, font: 'mono', color: C.fg });
    }

    function d4(A, t, mob) {
      const V = L.view({ x: A.x + (mob ? 40 : 60), y: A.y + 40, w: A.w - (mob ? 50 : 80), h: A.h - (mob ? 110 : 130) }, 0, 10, 0, 10);
      g.axes(ctx, V, { xt: [0, 5, 10], yt: [0, 5, 10], xl: '训练步数（相对）', yl: '数值（示意）' });
      const reward = (s, b) => 8 * (1 - Math.exp(-s / 2.5)) + (1 - b) * Math.max(0, s - 4) * .45, quality = (s, b) => 6 + 2.5 * (1 - Math.exp(-s / 2.5)) - (1 - b) ** 2 * Math.max(0, s - 3.5) * .9, klv = (s, b) => (1 - b * .85) * s * .55;
      [[s => reward(s, S.beta), C.gold, '奖励模型给的分'], [s => quality(s, S.beta), C.mint, '人真实觉得的质量'], [s => klv(s, S.beta), C.red, '离原模型的 KL']].forEach(([fn, col, nm], i) => {
        ctx.beginPath(); for (let s = 0; s <= 10; s += .1) { const y = V.Y(L.clamp(fn(s), 0, 10)); s ? ctx.lineTo(V.X(s), y) : ctx.moveTo(V.X(s), y); } ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.stroke(); ctx.lineWidth = 1;
        T(nm, A.x + i * (mob ? 110 : 170), A.y + 12, { size: mob ? 10.5 : 13, color: col });
      });
      T(S.beta < .3 ? 'KL 约束太弱：分数越刷越高，真实质量反而下降（钻空子）' : S.beta > .8 ? '约束太强：几乎学不到新东西' : '适中：分数和真实质量一起涨', A.x + A.w / 2, A.y + A.h - 22, { align: 'center', size: mob ? 11 : 14, color: C.fg2 });
    }

    return S;
  },
});
})();
