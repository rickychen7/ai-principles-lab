/* 原理 · 从 RNN 到 Transformer — one sentence read two ways; the Transformer block; the family of variants */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  rnn:         { name: 'RNN 循环神经网络', def: '一个字一个字地读，用一个“记忆向量”把前文带到下一步。必须按顺序算，长句子前面的内容容易忘。LSTM 是加了“门”的改进版。', ch: 'seq-models' },
  transformer: { name: 'Transformer', def: '2017 年提出的网络结构：用注意力让所有 token 同时互相看，再接一个前馈网络，层层堆叠。今天几乎所有大模型的骨架。', ch: 'seq-models' },
  vit:         { name: 'ViT', def: 'Vision Transformer：把图片切成 16×16 的小方块，每块当成一个 token，直接用 Transformer 处理图片。', ch: 'seq-models' },
  moe:         { name: 'MoE 混合专家', def: '把前馈层换成很多个“专家”小网络，每个 token 只由路由器挑出的少数几个专家处理。总参数很大，每次只算一小部分。', ch: 'seq-models' },
});

const SENT = [...'今天下雨所以我带了伞'];
const VARIANTS = [
  { v: 'enc', label: 'Encoder · BERT', note: '所有字双向互相看，擅长“理解”：分类、搜索、打分。' },
  { v: 'dec', label: 'Decoder · GPT', note: '每个字只看前面的字，一次预测一个字。Claude、GPT、DeepSeek、Qwen 都是它。' },
  { v: 'encdec', label: '编码-解码 · T5', note: '左边读原文，右边边写边回头看原文。翻译、语音识别（Whisper）常用。' },
  { v: 'vit', label: 'ViT · 看图', note: '图片切成小方块，每块一个 token。多模态模型的“眼睛”大多是它。' },
  { v: 'dit', label: 'DiT · 画图', note: '扩散模型的去噪网络换成 Transformer：Stable Diffusion 3、Sora 类视频模型都用它。' },
  { v: 'moe', label: 'MoE · 专家', note: '前馈层换成很多专家，每个 token 只走 2 个。DeepSeek-V3 有 256 个专家、每次激活 8 个。' },
];

L.chapter('seq-models', {
  learn: ['RNN：按顺序读', '记性问题', 'Transformer：同时互相看', '一个 Transformer 块', '各种变体'],
  takeaway: 'RNN 按顺序读，又慢又健忘；Transformer 让所有 token 同时互相看，正好适合 GPU 并行。今天的语言、图像、视频大模型，骨架几乎都是 Transformer。',
  steps: [
    {
      title: 'RNN：一个字一个字往下读',
      body: `<p>处理一句话，最直觉的办法是像人一样从左往右读。${Lab.term('rnn')} 就是这样：读一个字，更新一下手里的“记忆向量”，带着它去读下一个字。</p>
             <p>右边的彩色条就是那个记忆向量，每读一个字，它就被改写一次。</p>`,
      key: '问题一：必须一个字一个字按顺序算，没法并行——GPU 的上万个核心大多闲着。',
    },
    {
      title: '记性不好：越早的字，忘得越多',
      body: `<p>记忆向量的大小是固定的，每读一个新字都要覆盖一部分旧内容。读到第 50 个字时，第 1 个字留下的痕迹已经很淡了。</p>
             <p>LSTM 加了几道“门”来决定记什么、忘什么，好了很多，但仍然要按顺序读。Transformer 则根本不靠记：<b>每个字都能直接看见其他所有字</b>。</p>`,
      key: '问题二：长距离依赖。“我小时候在北京长大……（隔了 200 个字）……所以我说一口流利的___”。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: 'RNN' }, { value: 1, label: 'LSTM' }, { value: 2, label: 'Transformer' }], value: S.mem, onChange: v => { S.mem = v; } }); },
    },
    {
      title: 'Transformer：所有字同时互相看',
      body: `<p>2017 年的论文《Attention Is All You Need》提出了 ${Lab.term('transformer')}：不再按顺序读，而是让每个字都向其他所有字“提问”，按相关程度汇总信息（${Lab.term('attention', '注意力')}，第 ${Lab.byId.attention.n} 章细讲）。</p>
             <p>所有字的计算互不等待，可以<b>一次性并行</b>完成——正好发挥 GPU 的长处。</p>`,
      key: '并行 + 不健忘，让 Transformer 可以喂进海量数据、堆到上千亿参数。这是大模型时代的起点。',
    },
    {
      title: '一个 Transformer 块里有什么',
      body: `<p>一个块只有两个主要部件：<b>注意力</b>（字与字之间交换信息）和<b>前馈网络 MLP</b>（每个字自己消化一下）。每个部件前面做一次归一化（LayerNorm），后面用上一章的残差连接加回去。</p>
             <p>这样的块堆几十层：Llama 3 70B 是 80 层，每一层结构完全一样，只是权重不同。</p>`,
      key: `可以把它想成一条“残差流”：每个字的向量从下往上流，每一层往里加一点新理解。下一章（第 ${Lab.byId.transformer.n} 章）把它彻底拆开。`,
      ui(el) { Lab.ui.code(el, 'def block(x):\n    x = x + attention(norm(x))  # 字与字交流\n    x = x + mlp(norm(x))        # 各自消化\n    return x\n\nfor layer in layers:  # 堆 80 层\n    x = block(x)'); },
    },
    {
      title: '同一个骨架，很多变体',
      body: `<p>Transformer 是一种“骨架”，换个用法就是不同的模型：只看前文的 Decoder 用来生成文字；双向看的 Encoder 用来理解；${Lab.term('vit')} 用来看图；DiT 用来画图；把前馈层换成 ${Lab.term('moe')}，就能在不增加计算的情况下把模型做大。</p>
             <p>点下面看每一种的样子。</p>`,
      key: '学会 Transformer，就读懂了今天大部分模型的结构图。',
      ui(el, S) { Lab.ui.chips(el, { options: VARIANTS.map((v, i) => ({ value: i, label: v.label })), value: S.var, onChange: v => { S.var = v; } }); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { mem: 0, var: 1, vis: [1, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 6) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));
    const tokRow = (A, y, mob, hiFn) => { const n = SENT.length, cw = Math.min(mob ? 30 : 52, (A.w - 10) / n), x0 = A.x + (A.w - cw * n) / 2; SENT.forEach((c, i) => { const h = hiFn ? hiFn(i) : .5; box(x0 + i * cw + 2, y, cw - 4, cw - 4, 7, L.rgba(api.A, .06 + .3 * h), L.rgba(api.A, .2 + .6 * h)); T(c, x0 + i * cw + cw / 2, y + (cw - 4) / 2, { align: 'center', size: mob ? 13 : 18, font: 'sc', color: C.fg }); }); return { x0, cw }; };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3, d4].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['RNN 逐字读入（示意）', '第 1 个字对后面的影响还剩多少（示意）', '注意力：每个字同时看所有字', 'Pre-LN Transformer 块', ['Encoder', 'Decoder', 'Encoder-Decoder', 'ViT', 'DiT', 'MoE'][S.var]][api.step] || '';
    };

    function d0(A, t, mob) {
      const n = SENT.length, cur = Math.floor(t * 1.4) % (n + 2);
      const { x0, cw } = tokRow(A, A.y + (mob ? 10 : 30), mob, i => i === cur ? 1 : i < cur ? .25 : .05);
      // RNN cell travelling under the tokens
      const cx = x0 + Math.min(cur, n - 1) * cw + cw / 2, cy = A.y + A.h * .42;
      box(cx - (mob ? 30 : 46), cy - 26, mob ? 60 : 92, 52, 14, 'rgba(12,15,26,.95)', L.rgba(api.A, .8), 1.4);
      T('RNN', cx, cy, { align: 'center', size: mob ? 13 : 16, font: 'mono', color: C.fg });
      if (cur < n) g.arrow(ctx, cx, A.y + (mob ? 10 : 30) + cw, cx, cy - 28, L.rgba(api.A, .6), 1.4, 7);
      // memory vector
      const my = cy + (mob ? 50 : 70), mw = Math.min(A.w * .7, 420), mx = A.x + (A.w - mw) / 2, cells = 16;
      T('记忆向量（大小固定）', mx, my - 12, { size: mob ? 10.5 : 12, color: C.fg3 });
      for (let k = 0; k < cells; k++) {
        const v = Math.sin(k * 1.7 + Math.min(cur, n) * 2.3) * Math.cos(k * .6 + Math.min(cur, n));
        box(mx + k * mw / cells + 1, my, mw / cells - 2, mob ? 22 : 30, 3, v >= 0 ? L.rgba(api.A, .15 + .7 * v) : L.rgba(C.rose, .15 + .7 * -v));
      }
      T(cur >= n ? '读完了：整句话被压进这一条向量' : `第 ${cur + 1} 步：读入“${SENT[cur]}”，改写记忆`, A.x + A.w / 2, my + (mob ? 46 : 64), { align: 'center', size: mob ? 12 : 15, color: C.fg2 });
    }

    function d1(A, t, mob, dt) {
      const k = [.84, .96, 1][S.mem], V = L.view({ x: A.x + (mob ? 34 : 50), y: A.y + 40, w: A.w - (mob ? 44 : 70), h: A.h - (mob ? 110 : 140) }, 1, 60, 0, 1);
      g.axes(ctx, V, { xt: [1, 20, 40, 60], yt: [0, .5, 1], fmty: v => `${v * 100}%`, grid: true, xl: '读到第几个字', yl: '第 1 个字还剩多少影响' });
      const kk = dmp('k', k, dt, 5);
      ctx.beginPath(); for (let i = 1; i <= 60; i++) { const y = V.Y(Math.pow(kk, i - 1)); i > 1 ? ctx.lineTo(V.X(i), y) : ctx.moveTo(V.X(i), y); }
      const col = [C.red, C.amber, C.mint][S.mem]; ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.stroke(); ctx.lineWidth = 1;
      const v50 = Math.pow(k, 49);
      g.circle(ctx, V.X(50), V.Y(v50), 5, col);
      T(`第 50 个字时：${(v50 * 100).toFixed(v50 < .01 ? 2 : 0)}%`, V.X(50) - 8, V.Y(v50) - 16, { align: 'right', size: mob ? 11 : 13, font: 'mono', color: col });
      T(['RNN：很快就忘了', 'LSTM：好一些，但仍在衰减', 'Transformer：直接看，不靠记'][S.mem], A.x, A.y + 10, { size: mob ? 13 : 16, color: col });
    }

    function d2(A, t, mob) {
      const n = SENT.length, y = A.y + A.h * .55;
      const { x0, cw } = tokRow(A, y, mob, () => .45);
      const q = Math.floor(t * .8) % n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const w = .5 + .5 * Math.sin(i * 2.1 + j * 1.3), focus = i === q;
        if (!focus && w < .75) continue;
        const xa = x0 + i * cw + cw / 2, xb = x0 + j * cw + cw / 2, hgt = Math.abs(xb - xa) * .45;
        ctx.beginPath(); ctx.moveTo(xa, y - 4); ctx.quadraticCurveTo((xa + xb) / 2, y - 4 - hgt, xb, y - 4);
        ctx.strokeStyle = L.rgba(focus ? C.gold : api.A, focus ? .25 + .6 * w : .12); ctx.lineWidth = focus ? 1 + 2.5 * w : 1; ctx.stroke(); ctx.lineWidth = 1;
      }
      T(`“${SENT[q]}”同时看所有字`, A.x + A.w / 2, A.y + 14, { align: 'center', size: mob ? 12 : 15, color: C.gold });
      // timing bars
      const by = y + cw + (mob ? 26 : 44), bw = A.w * .7, bx = A.x + (A.w - bw) / 2;
      [['RNN：10 步，一步接一步', 1, C.red], ['Transformer：1 步，全部并行', .1, C.mint]].forEach(([s, f, col], i) => {
        const yy = by + i * (mob ? 30 : 40);
        T(s, bx, yy, { size: mob ? 10.5 : 12.5, color: C.fg2 });
        box(bx, yy + 9, bw, 8, 4, 'rgba(255,255,255,.05)'); box(bx, yy + 9, bw * f, 8, 4, L.rgba(col, .8));
      });
    }

    function d3(A, t, mob) {
      const parts = [['输入：每个字一个向量', '#8a90a6', 0], ['LayerNorm', '#8a90a6', 1], ['多头注意力 · 字与字交流', C.gold, 2], ['＋ 残差', C.mint, 3], ['LayerNorm', '#8a90a6', 1], ['前馈网络 MLP · 各自消化', C.coral, 2], ['＋ 残差', C.mint, 3], ['输出 → 下一层', '#8a90a6', 0]];
      const n = parts.length, rh = Math.min(mob ? 34 : 52, (A.h - 30) / n), bw = Math.min(A.w * (mob ? .8 : .5), 360), cx = A.x + (mob ? A.w / 2 : A.w * .4);
      const flow = (t * .9) % 1, fi = Math.floor(flow * n);
      parts.forEach(([s, col, kind], i) => {
        const y = A.y + A.h - 20 - (i + 1) * rh, on = i === fi;
        const w = kind === 2 ? bw : kind === 3 ? bw * .4 : kind === 1 ? bw * .6 : bw * .8;
        if (kind === 3) { g.circle(ctx, cx, y + rh / 2, rh * .3, L.rgba(col, on ? .3 : .1), L.rgba(col, .8)); T('+', cx, y + rh / 2, { align: 'center', size: 16, color: C.fg }); }
        else { box(cx - w / 2, y + 4, w, rh - 8, 8, L.rgba(col, on ? .28 : .1), L.rgba(col, on ? .9 : .45), on ? 1.5 : 1); T(s, cx, y + rh / 2, { align: 'center', size: mob ? 10.5 : 13, color: C.fg }); }
        if (i < n - 1) g.line(ctx, cx, y + 4, cx, y - rh + rh - 8 + 4, L.rgba(C.fg, .2), 1);
      });
      // residual bypass curves
      [[0, 3], [3, 6]].forEach(([a, b]) => {
        const ya = A.y + A.h - 20 - (a + 1) * rh + rh / 2, yb = A.y + A.h - 20 - (b + 1) * rh + rh / 2, xr = cx + bw / 2 + (mob ? 10 : 24);
        ctx.beginPath(); ctx.moveTo(cx + bw * .4, ya); ctx.bezierCurveTo(xr, ya, xr, yb, cx + rh * .3, yb); ctx.strokeStyle = L.rgba(C.mint, .7); ctx.lineWidth = 1.4; ctx.stroke(); ctx.lineWidth = 1;
      });
      if (!mob) {
        const sx = cx + bw / 2 + 80;
        T('× 80 层', sx, A.y + A.h * .45, { size: 30, font: 'serif', color: api.A });
        T('Llama 3 70B', sx, A.y + A.h * .45 + 30, { size: 12, color: C.fg3 });
        T('每层结构相同，权重不同', sx, A.y + A.h * .45 + 50, { size: 12, color: C.fg3 });
      }
    }

    function d4(A, t, mob) {
      const V = VARIANTS[S.var], cx = A.x + A.w / 2, cy = A.y + A.h * .42;
      T(V.label, A.x, A.y + 12, { size: mob ? 14 : 18, font: 'serif', color: api.A });
      T(V.note, A.x, A.y + A.h - 16, { size: mob ? 11 : 13, color: C.fg2 });
      const n = 6, cw = Math.min(mob ? 36 : 58, A.w / 9);
      const row = (y, labels, col, x0 = cx - cw * n / 2) => labels.forEach((s, i) => { box(x0 + i * cw + 3, y, cw - 6, cw - 6, 7, L.rgba(col, .15), L.rgba(col, .65)); T(s, x0 + i * cw + cw / 2, y + (cw - 6) / 2, { align: 'center', size: mob ? 11 : 14, font: 'sc', color: C.fg }); });
      const arcs = (y, x0, causal, col) => { for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { if (i === j || (causal && j > i)) continue; if ((i + j) % 2) continue; const xa = x0 + i * cw + cw / 2, xb = x0 + j * cw + cw / 2; ctx.beginPath(); ctx.moveTo(xa, y); ctx.quadraticCurveTo((xa + xb) / 2, y - Math.abs(xb - xa) * .4, xb, y); ctx.strokeStyle = L.rgba(col, .35); ctx.stroke(); } };
      const w6 = [...'今天下雨带伞'];
      if (V.v === 'enc' || V.v === 'dec') {
        const x0 = cx - cw * n / 2; row(cy, w6, api.A, x0); arcs(cy - 2, x0, V.v === 'dec', V.v === 'dec' ? C.gold : api.A);
        T(V.v === 'dec' ? '只往左看（不能偷看后面）→ 预测下一个字' : '左右都能看', cx, cy + cw + 20, { align: 'center', size: mob ? 11 : 13, color: C.fg3 });
      } else if (V.v === 'encdec') {
        const x0 = A.x + A.w * .02, x1 = A.x + A.w * .52, cw2 = Math.min(cw, A.w * .46 / n);
        [...'今天下雨了'].forEach((s, i) => { box(x0 + i * cw2 + 2, cy, cw2 - 4, cw2 - 4, 6, L.rgba(api.A, .15), L.rgba(api.A, .6)); T(s, x0 + i * cw2 + cw2 / 2, cy + cw2 / 2 - 2, { align: 'center', size: mob ? 11 : 14, font: 'sc', color: C.fg }); });
        ['It', 'is', 'rain', 'ing'].forEach((s, i) => { box(x1 + i * cw2 + 2, cy, cw2 - 4, cw2 - 4, 6, L.rgba(C.gold, .15), L.rgba(C.gold, .6)); T(s, x1 + i * cw2 + cw2 / 2, cy + cw2 / 2 - 2, { align: 'center', size: mob ? 9 : 12, font: 'mono', color: C.fg }); });
        const k = Math.floor(t * 1.2) % 4; for (let i = 0; i < 5; i++) { ctx.beginPath(); const xa = x1 + k * cw2 + cw2 / 2, xb = x0 + i * cw2 + cw2 / 2; ctx.moveTo(xa, cy - 4); ctx.quadraticCurveTo((xa + xb) / 2, cy - 90, xb, cy - 4); ctx.strokeStyle = L.rgba(C.gold, .45); ctx.stroke(); }
        T('编码器：读中文', x0, cy + cw2 + 16, { size: 11.5, color: api.A }); T('解码器：边写英文边回头看', x1, cy + cw2 + 16, { size: 11.5, color: C.gold });
      } else if (V.v === 'vit' || V.v === 'dit') {
        const gs = Math.min(mob ? 90 : 150, A.h * .4), gx = A.x + A.w * .12, gy = cy - gs / 2, p = gs / 4;
        for (let i = 0; i < 16; i++) { const x = gx + (i % 4) * p, y = gy + Math.floor(i / 4) * p; const sky = Math.floor(i / 4) < 2; const noisy = V.v === 'dit' ? .5 + .5 * Math.sin(t * 6 + i * 7) : 0; box(x + 1, y + 1, p - 2, p - 2, 3, sky ? L.rgba(C.ice, .5 - .3 * noisy) : L.rgba(C.mint, .45 - .25 * noisy), 'rgba(255,255,255,.2)'); }
        T(V.v === 'vit' ? '一张图 → 16 块' : '带噪声的图 + 时间 t', gx + gs / 2, gy - 14, { align: 'center', size: 11.5, color: C.fg3 });
        const tx = gx + gs + (mob ? 20 : 50), tw = A.x + A.w - tx - 10, tc = tw / 16;
        g.arrow(ctx, gx + gs + 6, cy, tx - 6, cy, L.rgba(C.fg, .3), 1.2, 6);
        for (let i = 0; i < 16; i++) box(tx + i * tc + 1, cy - tc / 2, tc - 2, tc, 3, L.rgba(api.A, .3 + .3 * Math.sin(t * 2 + i)));
        T('16 个 token 进 Transformer', tx, cy + tc + 14, { size: 11.5, color: C.fg3 });
        if (V.v === 'dit') T('→ 输出：每一块该去掉的噪声', tx, cy + tc + 32, { size: 11.5, color: C.gold });
      } else {
        const ex = 8, ew = Math.min(mob ? 34 : 56, A.w / 10), ey = cy + 40, x0 = cx - ew * ex / 2;
        box(cx - 50, cy - 60, 100, 30, 15, L.rgba(api.A, .2), L.rgba(api.A, .8)); T('token', cx, cy - 45, { align: 'center', size: 13, color: C.fg });
        box(cx - 60, cy - 14, 120, 28, 8, 'rgba(12,15,26,.95)', L.rgba(C.gold, .8)); T('路由器', cx, cy, { align: 'center', size: 12.5, color: C.gold });
        const pick = [Math.floor(t * .7) % ex, (Math.floor(t * .7) * 3 + 2) % ex];
        for (let i = 0; i < ex; i++) {
          const on = pick.includes(i), x = x0 + i * ew;
          box(x + 3, ey, ew - 6, ew, 8, L.rgba(on ? C.gold : C.fg, on ? .3 : .05), L.rgba(on ? C.gold : C.fg, on ? .9 : .2));
          T(`专家${i + 1}`, x + ew / 2, ey + ew / 2, { align: 'center', size: mob ? 8.5 : 11, color: on ? C.fg : C.fg4 });
          if (on) g.line(ctx, cx, cy + 14, x + ew / 2, ey, L.rgba(C.gold, .7), 1.5);
        }
      }
    }

    return S;
  },
});
})();
