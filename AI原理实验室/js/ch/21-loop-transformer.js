/* 原理 · 循环 Transformer — reuse the same block many times: depth without parameters, multi-hop reasoning (computed), thinking longer at test time, adaptive halting, vs chain-of-thought */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  looped:  { name: '循环 Transformer', def: '把同一组 Transformer 层反复使用很多次：参数不变，计算的“深度”却可以随意加。Universal Transformer（2018）是早期代表，近年的“循环深度”模型能在推理时自己决定循环多少次。', ch: 'loop-transformer' },
  act:     { name: '自适应停止', def: '每个 token 自己决定还要不要再循环一次：简单的早点停，难的多想几轮。省下的计算可以留给真正难的地方。', ch: 'loop-transformer' },
  latent:  { name: '隐空间推理', def: '不把思考过程写成文字，而是在向量里反复运算。和“思维链”相比，不多生成 token，但人看不到它在想什么。', ch: 'loop-transformer' },
});

// a small graph for the multi-hop demo: a chain with a few side branches
const NODES = [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [2, 1], [3, 1.6], [5, -1], [6, -1.6], [1, -1.2], [4, 1.3]];
const EDGES = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [2, 8], [8, 9], [5, 10], [10, 11], [1, 12], [4, 13]];
const hops = (() => { const d = NODES.map(() => Infinity); d[0] = 0; const q = [0]; while (q.length) { const u = q.shift(); EDGES.forEach(([a, b]) => { const v = a === u ? b : b === u ? a : -1; if (v >= 0 && d[v] === Infinity) { d[v] = d[u] + 1; q.push(v); } }); } return d; })();
const TARGET = 7;   // 7 hops away
const WORDS = [['小', 1], ['明', 2], ['有', 1], ['3', 2], ['个', 1], ['苹', 1], ['果', 1], ['，', 1], ['吃', 2], ['了', 1], ['2', 2], ['个', 1], ['，', 1], ['又', 2], ['买', 3], ['了', 1], ['5', 3], ['个', 1], ['，', 1], ['现', 3], ['在', 3], ['有', 5], ['几', 7], ['个', 8]];

L.chapter('loop-transformer', {
  learn: ['每层只用一次', '同一组层反复用', '多跳推理', '想得越久越准', '自适应停止', '和思维链比'],
  takeaway: '循环 Transformer 把“深度”和“参数量”拆开：同一组层反复运行，参数不变、想得更深。它让模型能在推理时按题目难度多想几轮——在向量里思考，而不是把思考写成文字。',
  steps: [
    {
      title: '普通 Transformer：每一层只走一遍',
      body: `<p>第 ${Lab.byId.transformer.n} 章的 Transformer 有 32 层，每层的权重都不一样。一个 token 从下往上，<b>每层恰好走一遍</b>。</p>
             <p>这意味着两件事：模型“想”的步数是固定的（32 步），而且想得更深就必须加层、加参数。</p>`,
      key: '不管问题是“1+1”还是一道奥数题，普通 Transformer 花在每个 token 上的计算量完全一样。',
    },
    {
      title: '循环：同一组层，反复用',
      body: `<p>${Lab.term('looped')} 的想法：只做一小组层（比如 4 层），然后让 token <b>在这组层里转很多圈</b>。转 8 圈，就相当于 32 层深——但参数只有 4 层那么多。</p>
             <p>拖动循环次数：参数量一动不动，计算量和“有效深度”跟着涨。</p>`,
      key: '这把两个原本绑在一起的东西拆开了：参数量决定“知道多少”，循环次数决定“想多深”。',
      ui(el, S) { Lab.ui.slider(el, { label: '循环次数', min: 1, max: 12, step: 1, value: S.loops, fmt: v => `${v} 圈`, onInput: v => { S.loops = v; } }); },
    },
    {
      title: '为什么有用：多转一圈，多推一步',
      body: `<p>很多问题需要“一步接一步”地推：A 连着 B，B 连着 C……从起点出发，能不能走到终点？</p>
             <p>每过一层注意力，信息最多往外传一跳。一个只有 3 层的普通模型，最多看到 3 跳以内；而循环模型可以<b>多转几圈</b>，直到传到终点。拖动滑块，网页一跳一跳地算出信息传到了哪里。</p>`,
      key: '研究发现，循环 Transformer 学会的“算法”能推广到比训练时更长的问题上——因为推理时可以多循环几次。',
      ui(el, S) { Lab.ui.slider(el, { label: '循环 / 层数', min: 1, max: 9, step: 1, value: S.hop, fmt: v => `${v}`, onInput: v => { S.hop = v; } }); },
    },
    {
      title: '想得越久，答得越准',
      body: `<p>既然循环次数可以变，推理时就能<b>按需加循环</b>：简单题少转几圈，难题多转几圈。这是一种“测试时计算”——不加参数，靠多算来换准确率。</p>
             <p>2025 年有研究训练了约 35 亿参数的循环深度模型，推理时把循环从几次加到几十次，难题上的表现持续提升。右边是这种趋势的示意。</p>`,
      key: '同样是“想得更久”，思维链靠多写字，循环模型靠在内部多算几遍（最后一步会比较）。',
      ui(el, S) { Lab.ui.chips(el, { options: [{ value: 0, label: '简单题' }, { value: 1, label: '中等题' }, { value: 2, label: '难题' }], value: S.diff, onChange: v => { S.diff = v; } }); },
    },
    {
      title: '自适应停止：难的多想，简单的少想',
      body: `<p>同一句话里，每个 token 的难度不一样。“个”“了”这种字一眼就知道，“现在有几个”需要把前面的数字都算一遍。</p>
             <p>${Lab.term('act')}：每个 token 每转完一圈，就判断一下“我想清楚了吗”，清楚了就停。右边每根柱子是一个 token 转的圈数。</p>`,
      key: '这让计算花在刀刃上：总的计算量可能比固定深度还少，难的地方却想得更深。',
    },
    {
      title: '和“思维链”比一比',
      body: `<p>让模型多想，现在最常见的办法是<b>思维链</b>：先写出一长串推理过程，再给答案。它看得见、好调试，但每多想一步就要多生成一批 token，KV cache 也跟着变大。</p>
             <p>循环模型是${Lab.term('latent')}：思考发生在向量里，不多生成 token；代价是人看不到它在想什么，训练也更难（要把很多圈展开来反向传播，容易不稳定）。</p>`,
      key: '这是一个很新的研究方向。未来的模型很可能两者结合：在向量里多想几圈，必要时再用文字把关键步骤写出来。',
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { loops: 8, hop: 3, diff: 2, vis: [1, 0, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 6) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));
    const HUES = [C.ice, api.A, C.gold, C.violet, C.mint, C.rose, C.coral, C.cyan];

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3, d4, d5].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['32 层，各不相同，各走一遍', `4 层 × ${S.loops} 圈 = 有效深度 ${4 * S.loops}`, `信息传了 ${S.hop} 跳（实时计算）`, '准确率 vs 循环次数（示意）', '每个 token 的循环次数（示意）', '两种“多想一会儿”的方式'][api.step] || '';
    };

    function d0(A, t, mob) {
      const n = 16, lh = Math.min(mob ? 18 : 30, (A.h - 60) / n), w = Math.min(A.w * .4, 220), x = A.x + (A.w - w) / 2, top = A.y + 20;
      const pos = (t * 3) % (n + 4);
      for (let i = 0; i < n; i++) { const y = top + (n - 1 - i) * lh, on = Math.floor(pos) === i; box(x, y + 2, w, lh - 4, 5, L.rgba(HUES[i % 8], on ? .5 : .14), L.rgba(HUES[i % 8], .5)); if (lh > 20) T(`第 ${i * 2 + 1}–${i * 2 + 2} 层 · 权重各不相同`, x + w / 2, y + lh / 2, { align: 'center', size: 11, color: C.fg2 }); }
      const ty = top + (n - 1 - Math.min(n - 1, Math.floor(pos))) * lh + lh / 2;
      g.glow(ctx, x - 20, ty, 14, C.fg, .6); g.circle(ctx, x - 20, ty, 5, C.fg);
      T('token 从下往上，每层走一遍', x + w + 16, top + n * lh / 2, { size: mob ? 10.5 : 13, color: C.fg3 });
    }

    function d1(A, t, mob, dt) {
      const k = S.loops, cx = A.x + A.w * (mob ? .5 : .32), cy = A.y + A.h * .45, w = Math.min(A.w * .3, 180), lh = mob ? 26 : 38;
      for (let i = 0; i < 4; i++) { const y = cy - 2 * lh + (3 - i) * lh; box(cx - w / 2, y + 2, w, lh - 4, 6, L.rgba(HUES[i], .2), L.rgba(HUES[i], .7)); T(`共享层 ${i + 1}`, cx, y + lh / 2, { align: 'center', size: mob ? 10.5 : 12.5, color: C.fg }); }
      // loop arrow
      const R = 2 * lh + 16; ctx.beginPath(); ctx.arc(cx + w / 2 + 6, cy, R, -Math.PI / 2, Math.PI / 2); ctx.strokeStyle = L.rgba(C.gold, .7); ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
      const a = -Math.PI / 2 + ((t * .8) % 1) * Math.PI; g.circle(ctx, cx + w / 2 + 6 + Math.cos(a) * R, cy + Math.sin(a) * R, 5, C.gold);
      T(`× ${k} 圈`, cx + w / 2 + R + 18, cy, { size: mob ? 16 : 22, font: 'serif', color: C.gold });
      if (mob) return;
      const bx = A.x + A.w * .62, by = A.y + A.h * .25, bw = A.w * .32;
      [['参数量', 4 / 48, C.ice, '和 4 层一样，不变'], ['计算量 / 有效深度', 4 * k / 48, C.gold, `${4 * k} 层的计算`]].forEach(([nm, v, col, sub], i) => {
        const y = by + i * 80, vv = dmp(`b${i}`, v, dt);
        T(nm, bx, y, { size: 13, color: C.fg2 }); box(bx, y + 14, bw, 16, 6, 'rgba(255,255,255,.04)'); box(bx, y + 14, Math.max(4, bw * vv), 16, 6, L.rgba(col, .8)); T(sub, bx, y + 46, { size: 11.5, color: col });
      });
    }

    function d2(A, t, mob) {
      const sx = (A.w - 60) / 7, sy = Math.min(A.h * .16, 60), ox = A.x + 30, oy = A.y + A.h * .42, P = i => [ox + NODES[i][0] * sx, oy - NODES[i][1] * sy];
      EDGES.forEach(([a, b]) => { const [x1, y1] = P(a), [x2, y2] = P(b), lit = hops[a] < S.hop + 1 && hops[b] <= S.hop; g.line(ctx, x1, y1, x2, y2, lit ? L.rgba(C.gold, .8) : 'rgba(255,255,255,.15)', lit ? 2.2 : 1.2); });
      NODES.forEach((_, i) => { const [x, y] = P(i), on = hops[i] <= S.hop, tgt = i === TARGET, r = mob ? 9 : 13; if (on) g.glow(ctx, x, y, r * 2.4, C.gold, .35); g.circle(ctx, x, y, r, on ? L.rgba(C.gold, .85) : 'rgba(12,15,26,.95)', tgt ? C.mint : L.rgba(C.fg, .4), tgt ? 2.5 : 1); T(i === 0 ? '起' : tgt ? '终' : String(hops[i]), x, y, { align: 'center', size: mob ? 9 : 11, color: on ? '#0b0d14' : C.fg3 }); });
      const ok = hops[TARGET] <= S.hop;
      T(`问：从“起”能走到“终”吗？（终点在 ${hops[TARGET]} 跳之外）`, A.x, A.y + 14, { size: mob ? 12 : 15, color: C.fg });
      T(ok ? `${S.hop} 次之后信息传到了终点：能答对` : `${S.hop} 次之后信息还没传到：答不出来`, A.x, A.y + A.h - 40, { size: mob ? 12 : 15, color: ok ? C.mint : C.red });
      T('普通 3 层模型：最多 3 跳，固定不变 · 循环模型：可以继续转圈', A.x, A.y + A.h - 16, { size: mob ? 10.5 : 12.5, color: C.fg3 });
    }

    function d3(A, t, mob, dt) {
      const V = L.view({ x: A.x + (mob ? 40 : 60), y: A.y + 30, w: A.w - (mob ? 50 : 160), h: A.h - (mob ? 90 : 110) }, 1, 32, 0, 100);
      g.axes(ctx, V, { xt: [1, 8, 16, 32], yt: [0, 50, 100], fmty: v => `${v}%`, grid: true, xl: '推理时的循环次数', yl: '准确率' });
      const curves = [[2, 95, C.mint, '简单题'], [7, 85, C.gold, '中等题'], [14, 72, C.rose, '难题']];
      curves.forEach(([k, top, col, nm], i) => {
        const on = i === S.diff; ctx.beginPath(); for (let x = 1; x <= 32; x += .5) { const y = V.Y(top * (1 - Math.exp(-x / k)) + 4); x > 1 ? ctx.lineTo(V.X(x), y) : ctx.moveTo(V.X(x), y); }
        ctx.strokeStyle = L.rgba(col, on ? 1 : .3); ctx.lineWidth = on ? 2.6 : 1.4; ctx.stroke(); ctx.lineWidth = 1;
        if (!mob) T(nm, V.X(32) + 8, V.Y(top * (1 - Math.exp(-32 / k)) + 4), { size: 12, color: L.rgba(col, on ? 1 : .5) });
      });
      const [k, top, col] = curves[S.diff], x8 = top * (1 - Math.exp(-4 / k)) + 4, x32 = top * (1 - Math.exp(-32 / k)) + 4;
      T(`循环 4 次：${x8.toFixed(0)}% → 循环 32 次：${x32.toFixed(0)}%`, A.x, A.y + 8, { size: mob ? 12 : 15, font: 'mono', color: col });
    }

    function d4(A, t, mob, dt) {
      const n = WORDS.length, bw = (A.w - 10) / n, base = A.y + A.h * .7, H = A.h * .5, mx = 8;
      const prog = (t * 2.5) % (mx + 4);
      WORDS.forEach(([w, k], i) => {
        const x = A.x + 5 + i * bw, done = Math.min(k, prog), h = done / mx * H, finished = prog >= k;
        box(x + 2, base - h, bw - 4, h, 3, L.rgba(k >= 5 ? C.rose : k >= 3 ? C.gold : api.A, finished ? .8 : .45));
        if (finished && h > 0) T('■', x + bw / 2, base - h - 8, { align: 'center', size: 7, color: C.fg3 });
        T(w, x + bw / 2, base + 14, { align: 'center', size: mob ? 9.5 : 13, font: 'sc', color: k >= 5 ? C.rose : C.fg2 });
      });
      for (let k = 2; k <= mx; k += 2) { const y = base - k / mx * H; g.line(ctx, A.x, y, A.x + A.w, y, 'rgba(255,255,255,.05)', 1); T(`${k} 圈`, A.x + A.w, y - 7, { align: 'right', size: 10, font: 'mono', color: C.fg4 }); }
      const tot = WORDS.reduce((s, w) => s + w[1], 0);
      T(`平均每个 token ${(tot / n).toFixed(1)} 圈，最难的 8 圈 · 固定深度的话每个都要 8 圈`, A.x, base + (mob ? 40 : 52), { size: mob ? 10.5 : 13, color: C.fg2 });
    }

    function d5(A, t, mob) {
      const cols = [['思维链（文字里想）', C.gold, ['看得见、能检查', '多想一步 = 多生成很多 token', 'KV cache 跟着变长', '已广泛使用（推理模型）']], ['循环（向量里想）', api.A, ['看不见在想什么', '不多生成 token', '参数不变，按需多算', '训练更难，仍在研究中']]];
      const cw = (A.w - 20) / 2;
      cols.forEach(([nm, col, items], i) => {
        const x = A.x + i * (cw + 20), y = A.y + 20, h = Math.min(A.h - 40, mob ? 220 : 300);
        box(x, y, cw, h, 14, L.rgba(col, .07), L.rgba(col, .55));
        T(nm, x + cw / 2, y + 30, { align: 'center', size: mob ? 13 : 17, font: 'serif', color: col });
        items.forEach((s, j) => T(`· ${s}`, x + 18, y + 72 + j * (mob ? 30 : 44), { size: mob ? 11 : 14, color: C.fg2 }));
        // tiny animation: tokens appearing vs a loop
        const ay = y + h - (mob ? 30 : 44);
        if (i === 0) { const k = Math.floor(t * 4) % 14; for (let j = 0; j < k; j++) box(x + 18 + j * (mob ? 11 : 18), ay - 7, mob ? 9 : 14, 14, 3, L.rgba(col, .6)); }
        else { const a = t * 3; ctx.beginPath(); ctx.arc(x + cw / 2, ay, 14, 0, 6.283); ctx.strokeStyle = L.rgba(col, .4); ctx.stroke(); g.circle(ctx, x + cw / 2 + Math.cos(a) * 14, ay + Math.sin(a) * 14, 4, col); }
      });
    }

    return S;
  },
});
})();
