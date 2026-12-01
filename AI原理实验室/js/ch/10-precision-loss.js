/* 编程 · 精度的代价 — seven ways low precision breaks things, each computed live with Lab.fp.round */
(() => {
const L = window.Lab, C = L.C, g = L.g;
const R = (x, f) => L.fp.round(x, f);

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  nan:       { name: 'NaN', def: 'Not a Number，“不是一个数”。比如 inf − inf、inf ÷ inf 的结果。一旦出现，后面所有计算都会被它传染，训练 loss 变成 NaN 就是崩了。', ch: 'precision-loss' },
  underflow: { name: '下溢', def: '数太小，小到格式能表示的最小正数以下，直接变成 0。', ch: 'precision-loss' },
  lossscale: { name: '损失放大', def: 'FP16 训练的技巧：先把 loss 乘一个大数（比如 1024），梯度跟着变大，就不会下溢；更新权重前再除回去。', ch: 'precision-loss' },
  outlier:   { name: '离群值', def: '少数比其他大得多的数。量化时它会把刻度撑大，让其他小数都挤到 0 附近，损失精度。', ch: 'precision-loss' },
});

const FMT3 = [{ value: 'bf16', label: 'BF16' }, { value: 'fp16', label: 'FP16' }, { value: 'e4m3', label: 'FP8 E4M3' }];
// seeded data
const rng = L.rng(5);
const GRADS = Array.from({ length: 4000 }, () => -6.6 + L.gauss(rng) * 1.5);            // log10 |grad|
const ADDS = Array.from({ length: 2000 }, () => .01 * (.5 + rng()));
const W32 = Array.from({ length: 32 }, () => L.gauss(rng) * .02);
const SUMVALS = [1000, ...Array(20).fill(.3), -1000];

L.chapter('precision-loss', {
  learn: ['舍入', '上溢 → inf / NaN', '下溢 → 0', '大数吃小数', '累加误差', '量化与离群值', '顺序不同，结果不同'],
  takeaway: '精度不够时，错误不会报错，而是悄悄发生：数被取整、变成 inf、变成 0、更新被吞掉。混合精度训练的每一条规矩，都在对付其中一种。',
  steps: [
    {
      title: '① 舍入：只能停在最近的格子上',
      body: `<p>每种格式在数轴上只有固定的格子。一个数存进去，会被挪到<b>最近的格子</b>上。</p>
             <p>在 1.0 附近，BF16 的格子间距是 0.0078，FP16 是 0.001，FP8 E4M3 是 0.125。拖动滑块，看 1.003 会变成多少。</p>`,
      key: '这是最常见、也最温和的误差。神经网络本身就很“抗噪”，所以训练能容忍 BF16 这么粗的格子。',
      ui(el, S) {
        Lab.ui.seg(el, { options: FMT3, value: S.f0, onChange: v => { S.f0 = v; } });
        Lab.ui.slider(el, { label: '原来的数', min: 0, max: 1, step: .001, value: S.u0, fmt: v => S.x0(v).toPrecision(6), onInput: v => { S.u0 = v; } });
      },
    },
    {
      title: '② 上溢：超过最大值，变成 inf，再变成 NaN',
      body: `<p>注意力里要算 e 的分数次方。FP16 最大只有 65504，而 e¹² ≈ 162755——直接变成 <b>inf</b>（无穷大）。</p>
             <p>接着 softmax 要做 inf ÷ inf，结果是 ${Lab.term('nan')}。一个 NaN 会传染整个网络，loss 变成 NaN，训练就崩了。</p>`,
      key: '解决办法：算 softmax 前先减去最大的那个分数（结果完全不变，但 e 的指数 ≤ 0，永远不会溢出）；或者干脆用范围更大的 BF16。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '最大的注意力分数', min: 0, max: 16, step: .1, value: S.s1, fmt: v => v.toFixed(1), onInput: v => { S.s1 = v; } });
        Lab.ui.seg(el, { options: [{ value: 'fp16', label: 'FP16' }, { value: 'bf16', label: 'BF16' }], value: S.f1, onChange: v => { S.f1 = v; } });
        S.chSub = Lab.ui.chips(el, { options: [{ value: 0, label: '直接算' }, { value: 1, label: '先减去最大值' }], value: S.sub, onChange: v => { S.sub = v; } });
      },
    },
    {
      title: '③ 下溢：太小的梯度，直接变成 0',
      body: `<p>训练后期，很多梯度小到 10⁻⁸ 以下。FP16 能表示的最小正数约 6×10⁻⁸，再小就${Lab.term('underflow', '下溢')}成 0——这些参数就学不动了。</p>
             <p>右边是一次反向传播里所有梯度的大小分布。红色是变成 0 的。试试${Lab.term('lossscale')}：先把 loss 乘大，梯度整体右移。</p>`,
      key: 'FP16 训练必须做损失放大。BF16 的范围和 FP32 一样，几乎不会下溢——这是大家改用 BF16 的主要原因。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 'fp16', label: 'FP16' }, { value: 'bf16', label: 'BF16' }], value: S.f2, onChange: v => { S.f2 = v; S.sync2(); } });
        Lab.ui.slider(el, { label: '损失放大倍数', min: 0, max: 16, step: 1, value: S.k2, fmt: v => `× ${(2 ** v).toLocaleString()}`, onInput: v => { S.k2 = v; S.sync2(); } });
        S.ro2 = Lab.ui.readouts(el, [['lost', '变成 0 的梯度']]);
        S.sync2();
      },
    },
    {
      title: '④ 大数吃小数：更新被吞掉',
      body: `<p>权重是 1.0，这一步要加上 0.0001。可在 BF16 里，1.0 旁边最近的格子是 1.0078——加完一取整，<b>还是 1.0</b>。这一步白做了。</p>
             <p>右边重复 1000 步：FP32 的权重在慢慢涨，BF16 和 FP16 纹丝不动。</p>`,
      key: '所以混合精度训练要另存一份 FP32 的“主权重”：更新先加在 FP32 上，再复制一份 BF16 去算前向。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '每一步的更新量', min: -5, max: -2, step: .05, value: S.lu, fmt: v => (10 ** v).toExponential(1), onInput: v => { S.lu = v; S.calc3(); } });
        S.ro3 = Lab.ui.readouts(el, [['f32', 'FP32 · 1000 步后'], ['b16', 'BF16 · 1000 步后']]);
        S.calc3();
      },
    },
    {
      title: '⑤ 累加误差：加的数越多，偏得越远',
      body: `<p>矩阵乘法的本质是一长串乘加。把 2000 个约 0.01 的数加起来，正确答案约 20。</p>
             <p>如果用 BF16 当“累加器”，加到 4 就加不动了——后面每个 0.01 都比格子间距的一半还小，全被吞掉。FP16 好一些，但也偏到了 21。</p>`,
      key: 'GPU 的 Tensor Core 用 16 位或 8 位做乘法，但一律用 FP32 做累加。这一条规矩省不得。',
      ui(el, S) { S.ro4 = Lab.ui.readouts(el, [['f32', 'FP32 累加'], ['f16', 'FP16 累加'], ['b16', 'BF16 累加']]); },
    },
    {
      title: '⑥ 量化误差：一个离群值，毁掉一整组',
      body: `<p>把权重压成 4 位整数：先找出最大的那个数，按它定一把“尺子”（缩放系数），再把每个数取整到 16 个刻度之一。</p>
             <p>只要有一个${Lab.term('outlier')}，尺子就被撑得很粗，其余的小权重全部变成 0。解决办法：<b>分组</b>，每 8~128 个数各用一把尺子。</p>`,
      key: '这就是 4-bit 量化模型略微变笨的原因，也是 GPTQ、AWQ、FP8 分块缩放这些方法在做的事：处理好离群值。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 0, label: '整组一把尺子' }, { value: 1, label: '每 8 个一把尺子' }], value: S.grp, onChange: v => { S.grp = v; S.sync5(); } });
        Lab.ui.chips(el, { options: [{ value: 1, label: '有离群值' }, { value: 0, label: '没有离群值' }], value: S.out, onChange: v => { S.out = v; S.sync5(); } });
        S.ro5 = Lab.ui.readouts(el, [['zero', '被压成 0 的权重'], ['err', '平均误差']]);
        S.sync5();
      },
    },
    {
      title: '⑦ 顺序不同，结果不同',
      body: `<p>数学里 a + b + c 怎么加都一样。浮点数不行：每加一次就舍入一次，<b>先加谁</b>会影响结果。</p>
             <p>右边是 22 个数（1000、20 个 0.3、−1000），在 FP16 里按不同顺序相加。正确答案是 6。</p>`,
      key: 'GPU 并行求和时，加法顺序每次可能不同。这也是同一个提示词、温度设成 0，输出偶尔还会不一样的原因之一。',
      ui(el, S) {
        const r = Lab.ui.row(el);
        Lab.ui.button(r, { label: '先加大数', onClick: () => S.order('big') });
        Lab.ui.button(r, { label: '先加小数', onClick: () => S.order('small') });
        Lab.ui.button(r, { label: '随机打乱', primary: true, onClick: () => S.order('rand') });
      },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { f0: 'bf16', u0: .38, s1: 12, f1: 'fp16', sub: 0, f2: 'fp16', k2: 0, lu: -4, grp: 0, out: 1, seq: SUMVALS.slice(), vis: [1, 0, 0, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 8) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));
    const fmtv = L.fp.fmt;
    const q0 = () => 2 ** -L.fp.byId[S.f0].M;
    S.x0 = u => 1 + u * 8 * q0() * (S.f0 === 'e4m3' ? .25 : 1);

    // ③
    const lostFrac = () => { const f = L.fp.byId[S.f2], lim = Math.log10(f.minSub / 2); const sh = S.k2 * Math.LOG10E * Math.LN2; return GRADS.filter(v => v + sh < lim).length / GRADS.length; };
    S.sync2 = () => { if (S.ro2) { const p = lostFrac(); S.ro2.set('lost', `${(p * 100).toFixed(1)}%`, p > .01 ? 'bad' : ''); } };
    // ④
    S.calc3 = () => {
      const u = 10 ** S.lu; const ser = { fp32: [1], bf16: [1], fp16: [1] };
      for (let i = 1; i <= 1000; i++) Object.keys(ser).forEach(f => ser[f].push(R(ser[f][i - 1] + u, f)));
      S.ser3 = ser;
      if (S.ro3) { S.ro3.set('f32', ser.fp32[1000].toFixed(5)); S.ro3.set('b16', ser.bf16[1000].toFixed(5), ser.bf16[1000] === 1 ? 'bad' : ''); }
    };
    // ⑤
    const acc = {}; ['fp32', 'fp16', 'bf16'].forEach(f => { let s = 0; acc[f] = ADDS.map(v => (s = R(s + v, f))); });
    const truth = ADDS.reduce((a, b) => a + b, 0);
    // ⑥
    S.sync5 = () => {
      const w = W32.slice(); if (S.out) w[13] = .6;
      const gs = S.grp ? 8 : 32, qd = [];
      for (let g0 = 0; g0 < 32; g0 += gs) { const grp = w.slice(g0, g0 + gs), sc = Math.max(...grp.map(Math.abs)) / 7 || 1; grp.forEach(v => qd.push(L.clamp(Math.round(v / sc), -8, 7) * sc)); }
      S.w5 = w; S.q5 = qd;
      if (S.ro5) { const z = qd.filter((v, i) => v === 0 && w[i] !== 0).length; const e = qd.reduce((s, v, i) => s + Math.abs(v - w[i]), 0) / 32; S.ro5.set('zero', `${z} / 32`, z > 8 ? 'bad' : ''); S.ro5.set('err', e.toFixed(4)); }
    };
    // ⑦
    S.order = m => {
      const big = [1000], small = Array(20).fill(.3), neg = [-1000];
      if (m === 'big') S.seq = [...big, ...small, ...neg];
      else if (m === 'small') S.seq = [...small, ...big, ...neg];
      else { const a = SUMVALS.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } S.seq = a; }
      S.t7 = 0;
    };
    S.t7 = 0;

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3, d4, d5, d6].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['就近舍入', 'softmax 里的 e 的分数次方', '梯度大小分布（示意）', 'w ← w + 更新量，重复 1000 步', '累加 2000 个约 0.01 的数', 'INT4 对称量化 · 32 个权重', 'FP16 · 22 个数求和'][api.step] || '';
    };

    function d0(A, t, mob) {
      const f = L.fp.byId[S.f0], q = q0(), x = S.x0(S.u0), r = R(x, f);
      const lo = 1 - 2 * q * (S.f0 === 'e4m3' ? .25 : 1), hi = S.x0(1) + q * (S.f0 === 'e4m3' ? .25 : 1);
      const lx0 = A.x + 10, lx1 = A.x + A.w - 10, X = v => L.lerp(lx0, lx1, (v - lo) / (hi - lo)), y = A.y + A.h * .45;
      g.line(ctx, lx0, y, lx1, y, 'rgba(255,255,255,.2)', 1);
      // representable ticks
      const below = 2 ** -(f.M + 1);
      for (let v = 1 - Math.ceil((1 - lo) / below) * below; v <= hi; v += v < 1 ? below : q) {
        if (v < lo) continue; const xv = X(v);
        g.line(ctx, xv, y - 18, xv, y + 18, L.rgba(api.A, .6), 1.2);
        if ((hi - lo) / q < 14 && !mob && v >= 1 - 1e-12) T(String(+v.toPrecision(6)), xv, y + 32, { align: 'center', size: 10.5, font: 'mono', color: C.fg3 });
      }
      const xx = X(x), xr = X(r);
      g.circle(ctx, xx, y - 46, 6, C.amber); T(`原来 ${x.toPrecision(6)}`, xx, y - 66, { align: 'center', size: mob ? 11 : 13, font: 'mono', color: C.amber });
      g.arrow(ctx, xx, y - 38, xr, y - 6, C.fg2, 1.4, 8);
      g.glow(ctx, xr, y, 18, api.A, .6); g.circle(ctx, xr, y, 6, C.fg);
      T(`存成 ${r}`, xr, y + (mob ? 40 : 56), { align: 'center', size: mob ? 13 : 16, font: 'mono', color: C.fg });
      T(`误差 ${Math.abs(r - x).toExponential(2)}（${(Math.abs(r - x) / x * 100).toFixed(3)}%）`, A.x + A.w / 2, A.y + A.h - 20, { align: 'center', size: mob ? 11 : 13, color: C.fg3 });
      T(`${f.name} 在 1.0 附近：每格 ${q}`, A.x, A.y + 12, { size: mob ? 12 : 15, color: C.fg });
    }

    function d1(A, t, mob) {
      const f = L.fp.byId[S.f1], s = S.sub ? 0 : S.s1, others = S.sub ? [2 - S.s1, 1 - S.s1] : [2, 1];
      const e1 = R(Math.exp(s), f), e2 = R(Math.exp(others[0]), f), e3 = R(Math.exp(others[1]), f);
      const sum = R(e1 + e2 + e3, f), p = e1 / sum;
      const lo = -1, hi = 8, X = v => A.x + 20 + (L.clamp(v, lo, hi) - lo) / (hi - lo) * (A.w - 40);
      const y = A.y + (mob ? 50 : 80);
      T(`e^${s.toFixed(1)}  在 ${f.name} 里`, A.x, A.y + 12, { size: mob ? 12 : 15, color: C.fg });
      g.line(ctx, X(lo), y, X(hi), y, 'rgba(255,255,255,.15)', 1);
      for (let k = 0; k <= 8; k += 2) T(`10^${k}`, X(k), y + 18, { align: 'center', size: 10.5, font: 'mono', color: C.fg3 });
      const lm = Math.log10(f.max);
      if (lm < hi) { g.line(ctx, X(lm), y - 30, X(lm), y + 8, C.red, 1.5, [4, 3]); T(`最大 ${fmtv(f.max)}`, X(lm), y - 38, { align: 'center', size: 11, font: 'mono', color: C.red }); }
      const lv = Math.log10(Math.exp(s)), bad = !isFinite(e1);
      box(X(lo), y - 10, Math.max(4, X(lv) - X(lo)), 20, 6, L.rgba(bad ? C.red : api.A, .7));
      // chain
      const cy = y + (mob ? 60 : 90), rows = [
        ['e^最大分数', isFinite(e1) ? fmtv(e1) : 'inf', !isFinite(e1)],
        ['全部加起来', isFinite(sum) ? fmtv(sum) : 'inf', !isFinite(sum)],
        ['softmax 概率 = 相除', Number.isNaN(p) ? 'NaN' : p.toFixed(4), Number.isNaN(p)],
        ['loss', Number.isNaN(p) ? 'NaN —— 训练崩了' : (-Math.log(p)).toFixed(4), Number.isNaN(p)],
      ];
      rows.forEach(([a, b, err], i) => {
        const yy = cy + i * (mob ? 30 : 44);
        T(a, A.x, yy, { size: mob ? 11 : 14, color: C.fg3 });
        T(b, A.x + (mob ? 150 : 220), yy, { size: mob ? 13 : 18, font: 'mono', color: err ? C.red : C.fg });
        if (i < rows.length - 1 && !mob) g.arrow(ctx, A.x + 230, yy + 12, A.x + 230, yy + 30, C.fg4, 1, 6);
      });
      if (S.sub && !mob) T('减去最大值后，最大的指数是 e⁰ = 1，永远不会溢出', A.x, cy + 4 * 44 + 6, { size: 12, color: C.mint });
    }

    function d2(A, t, mob, dt) {
      const f = L.fp.byId[S.f2], sh = dmp('sh', S.k2 * Math.LOG10E * Math.LN2, dt);
      const lo = -13, hi = 6, nb = 76, X = v => A.x + 10 + (v - lo) / (hi - lo) * (A.w - 20);
      const bins = new Array(nb).fill(0); GRADS.forEach(v => { const b = Math.floor((v + sh - lo) / (hi - lo) * nb); if (b >= 0 && b < nb) bins[b]++; });
      const mx = Math.max(...bins), base = A.y + A.h * .7, H = A.h * .55;
      const lim = Math.log10(f.minSub), limN = Math.log10(f.minNormal), lmax = Math.log10(f.max);
      bins.forEach((c, i) => {
        const v0 = lo + i / nb * (hi - lo), x = X(v0), w = (A.w - 20) / nb - 1, h = c / mx * H;
        const col = v0 < lim ? C.red : v0 < limN ? C.amber : v0 > lmax ? C.red : api.A;
        box(x, base - h, w, h, 1.5, L.rgba(col, .75));
      });
      g.line(ctx, X(lo), base, X(hi), base, 'rgba(255,255,255,.2)', 1);
      for (let e = -12; e <= 6; e += 3) T(`10^${e}`, X(e), base + 16, { align: 'center', size: 10.5, font: 'mono', color: C.fg3 });
      if (lim > lo) { g.line(ctx, X(lim), A.y + 30, X(lim), base, C.red, 1.5, [4, 3]); T(mob ? '最小正数' : `${f.name} 最小正数 ${fmtv(f.minSub)}`, X(lim) + 6, A.y + 34, { size: 11, color: C.red }); }
      else T('BF16 的最小正数约 10⁻⁴¹，远在左边：几乎不会下溢', A.x, A.y + 34, { size: mob ? 11 : 13, color: C.mint });
      if (lmax < hi) { g.line(ctx, X(lmax), A.y + 30, X(lmax), base, C.red, 1.5, [4, 3]); T('最大 65504', X(lmax) - 6, A.y + 34, { align: 'right', size: 11, color: C.red }); }
      if (!mob && limN > lo) { g.line(ctx, X(limN), A.y + 52, X(limN), base, L.rgba(C.amber, .6), 1, [2, 4]); T('琥珀色：还在，但有效数字越来越少', X(limN) + 6, A.y + 56, { size: 11, color: C.amber }); }
      const p = lostFrac();
      T(`${(p * 100).toFixed(1)}% 的梯度变成了 0`, A.x, base + (mob ? 40 : 52), { size: mob ? 13 : 16, color: p > .01 ? C.red : C.mint });
    }

    function d3(A, t, mob) {
      if (!S.ser3) return;
      const V = L.view({ x: A.x + (mob ? 40 : 60), y: A.y + 30, w: A.w - (mob ? 50 : 150), h: A.h - (mob ? 90 : 110) }, 0, 1000, 1, Math.max(1.002, S.ser3.fp32[1000] * 1.02 - .02 * 1));
      g.axes(ctx, V, { xt: [0, 500, 1000], yt: [1, +((1 + V.iy(V.y)) / 2).toFixed(4), +V.iy(V.y).toFixed(4)], grid: true, xl: '步数', yl: '权重' });
      const k = Math.min(1000, Math.floor((t * 300) % 1400));
      [['fp32', C.mint, 'FP32'], ['bf16', C.red, 'BF16'], ['fp16', C.amber, 'FP16']].forEach(([f, col, nm], i) => {
        const s = S.ser3[f]; ctx.beginPath();
        for (let j = 0; j <= k; j += 5) { const x = V.X(j), y = V.Y(s[j]); j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
        if (!mob) T(`${nm} ${s[1000].toFixed(4)}`, V.x + V.w + 16, V.Y(s[1000]) + (i - 1) * 16 - 6, { size: 11.5, font: 'mono', color: col });
      });
      T(`每步 + ${(10 ** S.lu).toExponential(1)}`, V.x + V.w, A.y + 6, { align: 'right', size: mob ? 11 : 13, color: C.fg2 });
    }

    function d4(A, t, mob) {
      const n = Math.min(ADDS.length, Math.floor((t * 600) % 2600));
      const V = L.view({ x: A.x + (mob ? 34 : 50), y: A.y + 30, w: A.w - (mob ? 44 : 150), h: A.h - (mob ? 90 : 110) }, 0, 2000, 0, 22);
      g.axes(ctx, V, { xt: [0, 1000, 2000], yt: [0, 10, 20], grid: true, xl: '已经加了几个数', yl: '累加结果' });
      g.line(ctx, V.X(0), V.Y(truth), V.X(2000), V.Y(truth), 'rgba(255,255,255,.25)', 1, [4, 4]);
      if (!mob) T(`正确答案 ${truth.toFixed(2)}`, V.x + 6, V.Y(truth) - 10, { size: 11, color: C.fg3 });
      [['fp32', C.mint, 'FP32'], ['fp16', C.amber, 'FP16'], ['bf16', C.red, 'BF16']].forEach(([f, col, nm]) => {
        const s = acc[f]; ctx.beginPath();
        for (let j = 0; j < n; j += 4) { const x = V.X(j), y = V.Y(s[j]); j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
        if (!mob && n > 10) T(`${nm} ${s[n - 1].toFixed(2)}`, V.x + V.w + 10, V.Y(s[n - 1]), { size: 11.5, font: 'mono', color: col });
      });
      if (S.ro4) { S.ro4.set('f32', acc.fp32[1999].toFixed(2)); S.ro4.set('f16', acc.fp16[1999].toFixed(2), 'bad'); S.ro4.set('b16', acc.bf16[1999].toFixed(2), 'bad'); }
    }

    function d5(A, t, mob, dt) {
      if (!S.w5) return;
      const n = 32, cw = (A.w - 20) / n, mid = A.y + A.h * .45, sc = A.h * .5 / .62;
      g.line(ctx, A.x, mid, A.x + A.w, mid, 'rgba(255,255,255,.15)', 1);
      if (S.grp) for (let k = 0; k <= 4; k++) g.line(ctx, A.x + 10 + k * 8 * cw, A.y + 30, A.x + 10 + k * 8 * cw, A.y + A.h - 40, 'rgba(255,255,255,.08)', 1, [3, 4]);
      for (let i = 0; i < n; i++) {
        const x = A.x + 10 + i * cw + cw / 2, w = S.w5[i], q = dmp(`q${i}`, S.q5[i], dt);
        const amp = v => L.clamp(v * sc * (Math.abs(w) > .1 ? 1 : 8), -A.h * .4, A.h * .4);   // small ones magnified ×8
        g.line(ctx, x, mid, x, mid - amp(w), L.rgba(C.fg, .35), cw * .5);
        g.circle(ctx, x, mid - amp(q), Math.max(2.5, cw * .18), S.q5[i] === 0 && w !== 0 ? C.red : api.A);
      }
      T(S.out ? '第 14 个是离群值 0.6（其余放大 8 倍画）' : '全是 ±0.05 以内的小权重（放大 8 倍画）', A.x, A.y + 12, { size: mob ? 11 : 13.5, color: C.fg2 });
      const by = A.y + A.h - 18;
      g.line(ctx, A.x, by, A.x + 14, by, L.rgba(C.fg, .35), 4); T('原来的权重', A.x + 20, by, { size: 11, color: C.fg3 });
      g.circle(ctx, A.x + 120, by, 4, api.A); T('量化后', A.x + 130, by, { size: 11, color: C.fg3 });
      g.circle(ctx, A.x + 200, by, 4, C.red); T('被压成 0', A.x + 210, by, { size: 11, color: C.fg3 });
    }

    function d6(A, t, mob, dt) {
      S.t7 += dt;
      const seq = S.seq, n = seq.length, shown = Math.min(n, Math.floor(S.t7 * 8));
      let s = 0; const run = seq.map(v => (s = R(s + v, 'fp16')));
      const cs = Math.min(mob ? 15 : 34, (A.w - 10) / n);
      seq.forEach((v, i) => {
        const x = A.x + i * cs, on = i < shown, big = Math.abs(v) > 1;
        box(x + 1, A.y + 10, cs - 2, mob ? 22 : 30, 5, on ? L.rgba(big ? C.amber : api.A, .3) : 'rgba(255,255,255,.03)', L.rgba(big ? C.amber : api.A, on ? .8 : .2));
        T(big ? (v > 0 ? '+1k' : '−1k') : '.3', x + cs / 2, A.y + 10 + (mob ? 11 : 15), { align: 'center', size: mob ? 8 : 11, font: 'mono', color: on ? C.fg : C.fg4 });
      });
      let big = 0; const eff = seq.map((v, i) => { if (Math.abs(v) > 1) big += v; return run[i] - big; });
      const V = L.view({ x: A.x + (mob ? 30 : 50), y: A.y + (mob ? 56 : 80), w: A.w - (mob ? 40 : 70), h: A.h * .45 }, 0, n - 1, 0, 12);
      g.axes(ctx, V, { yt: [0, 6, 12], grid: true, yl: '20 个 0.3 实际加进去了多少' });
      g.line(ctx, V.x, V.Y(6), V.x + V.w, V.Y(6), L.rgba(C.mint, .6), 1, [4, 4]);
      if (!mob) T('应该是 6', V.x + V.w, V.Y(6) - 10, { align: 'right', size: 11, color: C.mint });
      ctx.beginPath(); for (let i = 0; i < shown; i++) { const x = V.X(i), y = V.Y(L.clamp(eff[i], 0, 12)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.strokeStyle = api.A; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
      const fy = V.y + V.h + (mob ? 34 : 50);
      if (shown >= n) {
        const r = run[n - 1], ok = Math.abs(r - 6) < .01;
        T(`FP16 算出来：${r}`, A.x, fy, { size: mob ? 16 : 24, font: 'serif', color: ok ? C.mint : C.red });
        T(ok ? '小数先加，没有被大数吞掉 ✓' : '0.3 加到 1000 上时，每次都被舍入成 +0.5', A.x, fy + (mob ? 24 : 34), { size: mob ? 11 : 13, color: C.fg3 });
      } else T('加法进行中…', A.x, fy, { size: mob ? 13 : 16, color: C.fg3 });
    }

    S.calc3(); S.sync5();
    return S;
  },
});
})();
