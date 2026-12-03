/* 编程 · 混合精度训练 — one training step with each tensor tagged by its format; FP32 accumulate; loss scaling; FP8 block scaling */
(() => {
const L = window.Lab, C = L.C, g = L.g;
const R = (x, f) => L.fp.round(x, f);

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  mixedprec: { name: '混合精度', def: '一次训练里不同的数据用不同精度：量大的用 BF16/FP8 算得快、省显存，需要准的（主权重、优化器、累加）留 FP32。', ch: 'mixed-precision' },
  masterw:   { name: 'FP32 主权重', def: '混合精度训练里另存的一份高精度权重。每一步的小更新加在它上面，避免被 BF16 的粗格子吞掉。', ch: 'mixed-precision' },
});

const FLOW = [
  { k: 'mw',  label: 'FP32 主权重', f: 'fp32', x: .08, y: .2 },
  { k: 'w16', label: 'BF16 权重副本', f: 'bf16', x: .38, y: .2 },
  { k: 'fwd', label: '前向：激活值', f: 'bf16', x: .68, y: .2 },
  { k: 'loss', label: 'loss', f: 'fp32', x: .92, y: .5 },
  { k: 'bwd', label: '反向：梯度', f: 'bf16', x: .68, y: .8 },
  { k: 'opt', label: 'Adam m、v', f: 'fp32', x: .38, y: .8 },
];
const EDGES = [['mw', 'w16', '复制一份'], ['w16', 'fwd', '矩阵乘法'], ['fwd', 'loss', ''], ['loss', 'bwd', '反向传播'], ['bwd', 'opt', '转成 FP32'], ['opt', 'mw', '更新']];

// ② dot product
const rng = L.rng(21);
const DA = Array.from({ length: 4096 }, () => R(L.gauss(rng), 'bf16')), DB = Array.from({ length: 4096 }, () => R(L.gauss(rng) * .5 + .3, 'bf16'));
const EXACT = DA.reduce((s, a, i) => s + a * DB[i], 0);
const acc = f => { let s = 0; const tr = []; DA.forEach((a, i) => { s = R(s + a * DB[i], f); if (i % 16 === 15) tr.push(s); }); return { s, tr }; };
const ACC = { fp32: acc('fp32'), bf16: acc('bf16') };
// ③ dynamic loss scale trace
const SC = (() => { const r = L.rng(3), out = []; let lg = 16, good = 0; for (let i = 0; i < 400; i++) { const peak = -.6 + r() * .9 + (r() < .006 ? 1.5 : 0); const of = lg * .30103 + peak > 4.816; out.push({ lg, of }); if (of) { lg -= 1; good = 0; } else if (++good >= 30) { lg += 1; good = 0; } } return out; })();
// ④ FP8 blocks: 16×16 matrix with two outlier blocks
const MB = (() => { const r = L.rng(9), m = []; for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { let v = L.gauss(r) * .02; if (i < 4 && j >= 12) v *= 8000; m.push(v); } return m; })();

L.chapter('mixed-precision', {
  learn: ['一步训练里的五种精度', 'BF16 乘、FP32 加', 'FP16 的损失放大', 'FP8 分块缩放'],
  takeaway: '混合精度的规矩只有一句：大量的计算用低精度，任何需要“攒”的东西——权重、动量、累加和——都用 FP32。',
  steps: [
    {
      title: '一步训练，数据各用什么精度',
      body: `<p>现代大模型几乎都用 ${Lab.term('mixedprec')} 训练。一步里，数据这样流动：</p>
             <p>${Lab.term('masterw')} 复制一份 BF16 去做前向；loss 用 FP32 算；反向传播得到 BF16 梯度，转成 FP32 交给 Adam；最后更新 FP32 主权重。</p>`,
      key: '这就是上一章“大数吃小数”的解药：更新永远加在 FP32 上。算力和显存的大头（激活值、矩阵乘法）都在 BF16。',
      ui(el) { Lab.ui.code(el, 'with torch.autocast("cuda", dtype=torch.bfloat16):\n    loss = model(x, y)      # 前向自动用 BF16\nloss.backward()             # 梯度\noptimizer.step()            # 主权重仍是 FP32'); },
    },
    {
      title: '矩阵乘法：BF16 乘，FP32 加',
      body: `<p>一个点积是 4096 对数两两相乘再加起来。乘法用 BF16 没问题；可如果加法也用 BF16，加到后面，结果越来越偏。</p>
             <p>GPU 的 Tensor Core 正是这样设计的：<b>输入 BF16，累加 FP32</b>，最后再存回 BF16。</p>`,
      key: '这一条规矩藏在硬件里，你写 PyTorch 时看不到，但它决定了低精度训练能不能成立。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 'fp32', label: 'FP32 累加' }, { value: 'bf16', label: 'BF16 累加' }], value: S.acc, onChange: v => { S.acc = v; } }); },
    },
    {
      title: 'FP16 训练：自动调节的损失放大',
      body: `<p>如果用 FP16（比如老一点的显卡不支持 BF16），就必须做损失放大，而且倍数要<b>自动调</b>：</p>
             <p>从一个很大的倍数开始；某一步梯度溢出成 inf，就跳过这一步、倍数减半；连续很多步都正常，再翻倍。右边是倍数随训练的变化，红点是被跳过的步。</p>`,
      key: '这就是 PyTorch 的 GradScaler。用 BF16 训练就不需要它——又一个大家改用 BF16 的理由。',
      ui(el) { Lab.ui.code(el, 'scaler = torch.amp.GradScaler()\nscaler.scale(loss).backward()  # loss × 倍数\nscaler.step(optimizer)          # 溢出就跳过\nscaler.update()                 # 自动调倍数'); },
    },
    {
      title: 'FP8 训练：每一小块配一把尺子',
      body: `<p>FP8 E4M3 只有 448 这么大、两位有效数字。整个矩阵共用一个缩放系数时，几个特别大的块会把尺子撑粗，其余的数全挤成 0 或很粗的值。</p>
             <p>DeepSeek-V3 的做法：权重每 128×128 一块、激活值每 1×128 一段，<b>各配一个缩放系数</b>，累加再提升到高精度。</p>`,
      key: 'FP8 比 BF16 再快一倍、再省一半。代价是必须精细地管理缩放——这正是上一章“量化与离群值”的问题。',
      real: 'DeepSeek-V3 是第一个公开报告在 6710 亿参数规模上用 FP8 训练成功的模型。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: '整个矩阵一个系数' }, { value: 1, label: '每块一个系数' }], value: S.blk, onChange: v => { S.blk = v; } }); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { acc: 'fp32', blk: 0, vis: [1, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const fcol = f => f === 'fp32' ? C.ice : f === 'bf16' ? api.A : C.violet;

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['BF16 混合精度 · 一步训练', '4096 维点积 · BF16 输入', '动态损失放大（示意）', '16×16 矩阵 · FP8 E4M3 · 每块 4×4（真实是 128×128）'][api.step] || '';
    };

    function d0(A, t, mob) {
      const P = k => { const n = FLOW.find(f => f.k === k); return [A.x + n.x * A.w, A.y + 30 + n.y * (A.h - 80)]; };
      const bw = mob ? 82 : 140, bh = mob ? 40 : 54, ph = (t * .35) % 1, seg = Math.floor(ph * EDGES.length), u = ph * EDGES.length - seg;
      EDGES.forEach(([a, b, lab], i) => {
        const [x1, y1] = P(a), [x2, y2] = P(b);
        g.line(ctx, x1, y1, x2, y2, L.rgba(C.fg, i === seg ? .4 : .12), i === seg ? 2 : 1);
        if (lab && !mob) T(lab, (x1 + x2) / 2, (y1 + y2) / 2 - 12, { align: 'center', size: 11, color: C.fg3 });
        if (i === seg) { const x = L.lerp(x1, x2, u), y = L.lerp(y1, y2, u); g.glow(ctx, x, y, 16, C.fg, .5); g.circle(ctx, x, y, 4, C.fg); }
      });
      FLOW.forEach(n => {
        const [x, y] = P(n.k), col = fcol(n.f);
        g.glow(ctx, x, y, bw * .6, col, .15);
        box(x - bw / 2, y - bh / 2, bw, bh, 10, 'rgba(12,15,26,.95)', L.rgba(col, .7), 1.3);
        T(n.label, x, y - (mob ? 6 : 8), { align: 'center', size: mob ? 10 : 13, color: C.fg });
        T(L.fp.byId[n.f].name, x, y + (mob ? 10 : 12), { align: 'center', size: mob ? 9.5 : 11.5, font: 'mono', color: col });
      });
      if (!mob) { box(A.x, A.y + A.h - 22, 10, 10, 2, C.ice); T('FP32：要“攒”的', A.x + 16, A.y + A.h - 17, { size: 11.5, color: C.fg2 }); box(A.x + 150, A.y + A.h - 22, 10, 10, 2, api.A); T('BF16：量大的', A.x + 166, A.y + A.h - 17, { size: 11.5, color: C.fg2 }); }
    }

    function d1(A, t, mob) {
      const a = ACC[S.acc], n = a.tr.length, k = Math.min(n, Math.floor((t * 60) % (n + 60)));
      const lo = Math.min(...ACC.bf16.tr, ...ACC.fp32.tr, EXACT) - 2, hi = Math.max(...ACC.bf16.tr, ...ACC.fp32.tr, EXACT) + 2;
      const V = L.view({ x: A.x + (mob ? 40 : 60), y: A.y + 64, w: A.w - (mob ? 50 : 170), h: A.h - (mob ? 130 : 150) }, 0, n, lo, hi);
      g.axes(ctx, V, { xt: [0, n / 2, n], fmtx: v => String(v * 16), yt: [Math.round(lo), Math.round((lo + hi) / 2), Math.round(hi)], grid: true, xl: '已经累加了几项' });
      // exact running sum
      let s = 0; ctx.beginPath(); DA.forEach((x, i) => { s += x * DB[i]; if (i % 16 === 15) { const j = (i + 1) / 16 - 1, X = V.X(j), Y = V.Y(s); j ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); } });
      ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.setLineDash([4, 4]); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); for (let j = 0; j < k; j++) { const X = V.X(j), Y = V.Y(a.tr[j]); j ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }
      const col = S.acc === 'fp32' ? C.mint : C.red; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
      const err = Math.abs(a.s - EXACT);
      T(`准确值 ${EXACT.toFixed(3)}`, A.x, A.y + 10, { size: mob ? 11 : 13, font: 'mono', color: C.fg3 });
      T(`${S.acc === 'fp32' ? 'FP32' : 'BF16'} 累加 → ${a.s.toFixed(3)}（差 ${err.toFixed(3)}）`, A.x, A.y + (mob ? 28 : 32), { size: mob ? 12 : 15, font: 'mono', color: col });
      if (!mob) T('虚线 = 准确值', V.x + V.w + 10, V.Y(EXACT), { size: 11, color: C.fg3 });
    }

    function d2(A, t, mob) {
      const n = SC.length, k = Math.min(n, Math.floor((t * 80) % (n + 80)));
      const V = L.view({ x: A.x + (mob ? 44 : 64), y: A.y + 60, w: A.w - (mob ? 54 : 80), h: A.h - (mob ? 110 : 130) }, 0, n, 10, 18);
      g.axes(ctx, V, { xt: [0, 200, 400], yt: [10, 14, 18], fmty: v => `2^${v}`, grid: true, xl: '训练步数', yl: '放大倍数' });
      ctx.beginPath(); for (let i = 0; i < k; i++) { const X = V.X(i), Y = V.Y(SC[i].lg); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }
      ctx.strokeStyle = api.A; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
      let skipped = 0;
      for (let i = 0; i < k; i++) if (SC[i].of) { skipped++; g.glow(ctx, V.X(i), V.Y(SC[i].lg), 10, C.red, .5); g.circle(ctx, V.X(i), V.Y(SC[i].lg), 3.5, C.red); }
      T(`跳过了 ${skipped} 步（梯度溢出）`, A.x, A.y + 12, { size: mob ? 12 : 14, color: skipped ? C.red : C.fg2 });
    }

    function d3(A, t, mob) {
      const N = 16, B = 4, cs = Math.min((A.w - (mob ? 10 : 200)) / N, (A.h - 70) / N);
      const gx = A.x + (mob ? (A.w - cs * N) / 2 : 0), gy = A.y + 40;
      const scaleOf = (i, j) => { if (!S.blk) return Math.max(...MB.map(Math.abs)) / 448; const bi = Math.floor(i / B) * B, bj = Math.floor(j / B) * B; let m = 0; for (let a = 0; a < B; a++) for (let b = 0; b < B; b++) m = Math.max(m, Math.abs(MB[(bi + a) * N + bj + b])); return m / 448; };
      let errSum = 0, zeros = 0;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const v = MB[i * N + j], sc = scaleOf(i, j), q = R(v / sc, 'e4m3') * sc, rel = Math.abs(q - v) / (Math.abs(v) + 1e-9);
        errSum += Math.abs(q - v) / (Math.abs(v) + 1e-9); if (q === 0) zeros++;
        const col = q === 0 ? C.red : rel > .05 ? C.amber : C.mint;
        box(gx + j * cs + 1, gy + i * cs + 1, cs - 2, cs - 2, 3, L.rgba(col, .25 + .5 * Math.min(1, rel * 8 + (q === 0 ? 1 : 0))));
      }
      if (S.blk) for (let k2 = 0; k2 <= N; k2 += B) { g.line(ctx, gx + k2 * cs, gy, gx + k2 * cs, gy + N * cs, 'rgba(255,255,255,.35)', 1); g.line(ctx, gx, gy + k2 * cs, gx + N * cs, gy + k2 * cs, 'rgba(255,255,255,.35)', 1); }
      box(gx + 12 * cs, gy, 4 * cs, 4 * cs, 4, null, L.rgba(C.gold, .9), 1.5);
      if (!mob) T('右上角这块特别大', gx + N * cs + 12, gy + 2 * cs, { size: 12, color: C.gold });
      T(`被压成 0：${zeros} / 256 · 平均相对误差 ${(errSum / 256 * 100).toFixed(1)}%`, A.x, A.y + 12, { size: mob ? 11 : 14, color: zeros ? C.red : C.mint });
      if (!mob) { const lx = gx + N * cs + 12, ly = gy + N * cs - 60; [[C.mint, '很准'], [C.amber, '误差 > 5%'], [C.red, '变成 0']].forEach(([c, s], i) => { box(lx, ly + i * 20 - 5, 10, 10, 2, c); T(s, lx + 16, ly + i * 20, { size: 11.5, color: C.fg2 }); }); }
    }

    return S;
  },
});
})();
