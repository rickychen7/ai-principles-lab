/* 原理 · Transformer 全解剖 — one sentence through Llama 3 8B with real shapes: pipeline, RoPE, QKV & GQA, heads, SwiGLU MLP, residual stream (logit lens), output head, parallel training, parameter budget */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  rope:     { name: 'RoPE 旋转位置编码', def: '把向量里的每两个数看成一根指针，按 token 的位置转一个角度。两个 token 的点积只和它们的“相对距离”有关。Llama、Qwen、DeepSeek 都用它。', ch: 'transformer' },
  gqa:      { name: 'GQA 分组查询注意力', def: '让几个 Q 头共用一组 K、V。Llama 3 8B 有 32 个 Q 头，只有 8 组 K、V，KV cache 小 4 倍。', ch: 'transformer' },
  swiglu:   { name: 'SwiGLU', def: '现在主流的前馈网络写法：两路同时放大，一路过激活函数当“开关”，乘到另一路上，再压回原尺寸。', ch: 'transformer' },
  resstream:{ name: '残差流', def: '每个 token 的那条向量从第 1 层一路流到最后一层，每一层的注意力和前馈网络都只是往里“加一点”。', ch: 'transformer' },
  rmsnorm:  { name: 'RMSNorm', def: '归一化：把向量整体缩放到差不多的大小，再乘一组可学的系数。放在每个注意力和前馈网络前面，让深层网络训练稳定。', ch: 'transformer' },
  teacherforcing: { name: '并行训练（Teacher Forcing）', def: '训练时整句话一次输入，靠因果遮罩让每个位置只看前文，所有位置同时预测各自的下一个字，一次前向就得到全部损失。', ch: 'transformer' },
});

const SENT = [...'小猫坐在垫子上，它'];
const M8 = { name: 'Llama 3 8B', V: 128256, d: 4096, Lyr: 32, H: 32, KV: 8, hd: 128, F: 14336 };
const M70 = { name: 'Llama 3 70B', V: 128256, d: 8192, Lyr: 80, H: 64, KV: 8, hd: 128, F: 28672 };
const params = m => {
  const emb = m.V * m.d, head = m.V * m.d, attn = m.d * m.H * m.hd + 2 * m.d * m.KV * m.hd + m.H * m.hd * m.d, mlp = 3 * m.d * m.F, norm = 2 * m.d;
  return { emb, head, attn: attn * m.Lyr, mlp: mlp * m.Lyr, norm: norm * m.Lyr + m.d, perLayer: attn + mlp + norm, total: emb + head + (attn + mlp + norm) * m.Lyr + m.d };
};
const fmtB = n => n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : `${(n / 1e3).toFixed(0)}K`;
const HEADS = [
  { name: '看前一个字', f: (i, j) => j === i - 1 ? 1 : j === i ? .15 : .02 },
  { name: '看句首', f: (i, j) => j === 0 ? 1 : j === i ? .2 : .03 },
  { name: '找指代：“它”→“小猫”', f: (i, j) => (i === 8 && (j === 0 || j === 1)) ? 1 : (j === i ? .4 : .04) },
  { name: '看同一类：名词↔名词', f: (i, j) => ([0, 1, 4, 5].includes(i) && [0, 1, 4, 5].includes(j)) ? .8 : j === i ? .3 : .03 },
];
// logit lens: what the residual stream "would predict" after each layer (illustrative)
const LENS = [
  [['，', .08], ['的', .07], ['了', .06], ['是', .05], ['很', .01]],
  [['的', .1], ['在', .08], ['是', .07], ['也', .05], ['很', .03]],
  [['是', .14], ['也', .1], ['在', .09], ['很', .08], ['睡', .05]],
  [['很', .22], ['在', .14], ['睡', .1], ['看', .08], ['是', .07]],
  [['很', .42], ['睡', .16], ['在', .1], ['舒', .07], ['喵', .05]],
];

L.chapter('transformer', {
  learn: ['全景', 'RoPE 位置编码', 'Q、K、V 从哪来', '多头各看什么', '前馈网络', '残差流', '输出头', '训练时一次算完', '参数都在哪'],
  takeaway: 'Transformer = 查表得到向量 → 几十层“注意力 + 前馈网络”往残差流里一点点加信息 → 最后一个向量去和词表比对，选出下一个字。参数的大头在前馈网络，计算的瓶颈在注意力。',
  steps: [
    {
      title: '全景：一句话穿过整个模型',
      body: `<p>以 Llama 3 8B 为例，跟着一句“小猫坐在垫子上，它”走一遍：</p>
             <p>① 切成 9 个 token；② 每个 token 查表，变成一条 <b>4096 维</b>的向量；③ 穿过 <b>32 层</b>完全相同结构的块；④ 取最后一个位置的向量，和词表里 <b>128,256</b> 个词逐一打分；⑤ softmax 后抽出下一个字。</p>`,
      key: `分词和查表在第 ${Lab.byId.tokens.n} 章，注意力的计算在第 ${Lab.byId.attention.n} 章。这一章把其余部分拆开看。`,
    },
    {
      title: '位置：用“旋转”记住谁在第几个',
      body: `<p>注意力本身不知道顺序：把“狗咬人”打乱成“人咬狗”，每个字和其他字的点积完全一样。所以要把位置信息加进去。</p>
             <p>今天主流的做法是 ${Lab.term('rope')}：把向量里每两个数看成一根指针，第 n 个 token 就转 n 个角度。不同的维度转速不同，有的快、有的慢——像钟表的秒针、分针、时针。</p>`,
      key: '妙处：两个 token 转完以后再做点积，结果只和它们“隔了几个位置”有关，和绝对位置无关。这让模型更容易处理比训练时更长的文本。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: '不加位置' }, { value: 1, label: '加上 RoPE' }], value: S.rope, onChange: v => { S.rope = v; } }); },
    },
    {
      title: 'Q、K、V：同一个向量，乘三个矩阵',
      body: `<p>每一层里，每个 token 的 4096 维向量分别乘三个可学的矩阵，得到 Q（我想找什么）、K（我能提供什么）、V（我的内容）。</p>
             <p>Q 被切成 <b>32 个头</b>，每头 128 维。K、V 只有 <b>8 组</b>，每 4 个 Q 头共用一组——这叫 ${Lab.term('gqa')}，让第 ${Lab.byId['kv-cache'].n} 章的 KV cache 小了 4 倍。</p>
             ${Lab.formula('Q = xW_Q,\\quad K = xW_K,\\quad V = xW_V')}`,
      key: '这三个矩阵就是“注意力的权重”。训练调的，就是它们（和后面的前馈网络）里的数。',
    },
    {
      title: '多头：每个头学会看一种关系',
      body: `<p>32 个头各自独立做一遍注意力，<b>各看各的</b>。研究者打开训练好的模型，发现不同的头学会了不同的“习惯”：有的专看前一个字，有的总看句首，有的负责找代词指的是谁。</p>
             <p>点下面几种头，看它们的注意力图（第 i 行 = 第 i 个字在看谁）。32 个头的结果拼回 4096 维，再乘一个输出矩阵 W<sub>O</sub>。</p>`,
      key: '没人教它们分工，这些“习惯”全是训练中自己长出来的。',
      ui(el, S) { Lab.ui.chips(el, { options: HEADS.map((h, i) => ({ value: i, label: `头 ${i + 1}` })), value: S.head, onChange: v => { S.head = v; } }); },
    },
    {
      title: '前馈网络：先放大，再压回去',
      body: `<p>注意力负责“字与字交流”，前馈网络（MLP）负责“每个字自己想一想”：把 4096 维<b>放大到 14336 维</b>，经过一个非线性的“开关”，再<b>压回 4096 维</b>。</p>
             <p>现在常用 ${Lab.term('swiglu')}：两路同时放大，一路当开关、一路当内容，相乘后再压回。很多研究认为，模型记住的“知识”（巴黎是法国首都……）大多存在这里。</p>`,
      key: `前馈网络占了整个模型约 70% 的参数，事实性知识大多存在这里。为什么、怎么存、怎么改，第 ${Lab.byId.ffn.n} 章专门讲；MoE（第 ${Lab.byId['seq-models'].n} 章）替换的正是这一部分。`,
      ui(el) { Lab.ui.code(el, 'def mlp(x):            # x: 4096 维\n    a = x @ W_gate     # → 14336\n    b = x @ W_up       # → 14336\n    h = silu(a) * b    # 开关 × 内容\n    return h @ W_down  # → 4096'); },
    },
    {
      title: '残差流：每一层只“加一点”',
      body: `<p>每个 token 的向量像一条河，从第 1 层一直流到第 32 层，这叫 ${Lab.term('resstream')}。每一层的注意力和前馈网络都<b>不替换</b>它，只是往里加一点东西。每次读取前，先用 ${Lab.term('rmsnorm')} 把它的大小调整到合适的范围。</p>
             <p>拖动滑块：如果在第 n 层就把向量拿去和词表比对（研究里叫“logit lens”），会发现越往深层，模型对下一个字越有把握。</p>`,
      key: `浅层的猜测很泛（“的”“了”），深层才确定成“很”。理解是一层一层“加”出来的。残差为什么这么重要，见第 ${Lab.byId.residual.n} 章。`,
      ui(el, S) { Lab.ui.slider(el, { label: '在第几层偷看一眼', min: 0, max: 32, step: 1, value: S.layer, fmt: v => `第 ${v} 层`, onInput: v => { S.layer = v; } }); },
    },
    {
      title: '输出头：和 12.8 万个词逐一比对',
      body: `<p>32 层之后，只取<b>最后一个位置</b>的向量，再做一次归一化，然后乘一个 4096 × 128256 的大矩阵——相当于和词表里每个词的向量各做一次点积，得到 12.8 万个分数（logits）。</p>
             <p>softmax 把分数变成概率，按第 ${Lab.byId.softmax.n} 章的温度抽一个，接到句子后面，然后整个过程再来一遍。</p>`,
      key: '每生成一个字，都要把全部 32 层再走一遍——但前面字的 K、V 可以缓存起来，不必重算。',
    },
    {
      title: '训练时：一句话一次算完',
      body: `<p>生成时只能一个字一个字来。训练时却不用：整句话一次输入，因果遮罩保证第 i 个位置只看得见前 i 个字，于是<b>每个位置同时预测它自己的下一个字</b>。</p>
             <p>一句 9 个字的话，一次前向就得到 8 道“猜下一个字”的题和 8 个损失。这叫 ${Lab.term('teacherforcing')}——Transformer 训练能吃满 GPU 的关键。</p>`,
      key: 'RNN 训练也得一步一步算；Transformer 一次算完整段。这是它能用上万亿 token 训练的根本原因。',
    },
    {
      title: '80 亿个参数，都在哪？',
      body: `<p>把 Llama 3 8B 的参数一笔一笔加起来：词表嵌入 5 亿、输出头 5 亿；每层注意力约 4200 万、前馈网络约 1.76 亿，乘 32 层。</p>
             <p>切到 70B 看看：结构完全一样，只是向量更宽（8192）、层数更多（80）、前馈网络更大。</p>`,
      key: '参数的大头在前馈网络；注意力参数不多，但它的计算量随上下文长度平方增长——长文本时它才是瓶颈。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: 'Llama 3 8B' }, { value: 1, label: 'Llama 3 70B' }], value: S.mdl, onChange: v => { S.mdl = v; } }); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { rope: 1, head: 2, layer: 32, mdl: 0, vis: new Array(9).fill(0), d: {} };
    S.vis[0] = 1;
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 7) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));
    const NEU = '#8a90a6';

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3, d4, d5, d6, d7, d8].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['Llama 3 8B · 真实尺寸', 'RoPE · 每两维一根指针（示意）', 'Llama 3 8B 的一层 · 矩阵按比例画', `头 ${S.head + 1}：${HEADS[S.head].name}（示意）`, 'SwiGLU 前馈网络 · 4096 → 14336 → 4096', 'logit lens（示意）', '输出头 · 4096 × 128256', '训练：9 个字，一次得到 8 个损失', `${[M8, M70][S.mdl].name} · 按公开结构计算`][api.step] || '';
    };

    function d0(A, t, mob) {
      const stages = [
        ['文字', '小猫坐在垫子上，它', '#ffd36e'], ['分词', '9 个 token', C.gold], ['查表', '9 × 4096', api.A],
        ['32 层 Transformer 块', '注意力 + 前馈网络', C.coral], ['取最后一个向量', '1 × 4096', api.A], ['和词表打分', '128,256 个分数', C.violet], ['softmax · 抽一个', '“很” 42%', C.mint],
      ];
      const n = stages.length, rh = Math.min(mob ? 40 : 62, (A.h - 20) / n), w = Math.min(A.w * (mob ? .9 : .62), 440), x = A.x + (A.w - w) / 2;
      const hot = Math.floor(t * 1.1) % n;
      stages.forEach(([a, b, col], i) => {
        const y = A.y + 6 + i * rh, on = i === hot, big = i === 3;
        const ww = big ? w : w * .82, xx = x + (w - ww) / 2;
        if (on) g.glow(ctx, xx + ww / 2, y + rh / 2, ww * .5, col, .18);
        box(xx, y + 4, ww, rh - 12, 10, L.rgba(col, on ? .22 : .08), L.rgba(col, on ? .9 : .4), on ? 1.5 : 1);
        T(a, xx + 16, y + (rh - 4) / 2, { size: mob ? 12 : 15, color: C.fg, weight: 500 });
        T(b, xx + ww - 16, y + (rh - 4) / 2, { align: 'right', size: mob ? 10.5 : 13, font: i === 0 ? 'sc' : 'mono', color: col });
        if (i < n - 1) g.arrow(ctx, x + w / 2, y + rh - 8, x + w / 2, y + rh + 4, L.rgba(C.fg, .3), 1, 5);
        if (big && !mob) for (let k = 0; k < 5; k++) box(xx + ww + 8 + k * 5, y + 8 + k * 2, 3, rh - 20 - k * 4, 1, L.rgba(col, .4 - k * .06));
      });
      if (!mob) T('↻ 抽出的字接到句子后面，再来一遍', x + w + 30, A.y + 6 + (n - .5) * rh, { size: 12, color: C.fg3 });
    }

    function d1(A, t, mob, dt) {
      const k = dmp('rope', S.rope, dt, 5);
      const rows = [[...'狗咬人'], [...'人咬狗']], cw = Math.min(mob ? 70 : 120, A.w / 4);
      rows.forEach((w, r) => {
        const y = A.y + (mob ? 20 : 30) + r * (mob ? 130 : 200), x0 = A.x + (A.w - cw * 3) / 2;
        w.forEach((ch, i) => {
          const cx = x0 + i * cw + cw / 2, cy = y + (mob ? 50 : 80);
          box(cx - 22, y, 44, 34, 8, L.rgba(api.A, .12), L.rgba(api.A, .55)); T(ch, cx, y + 17, { align: 'center', size: mob ? 15 : 19, font: 'sc', color: C.fg });
          T(`位置 ${i}`, cx, y - 12, { align: 'center', size: 10.5, font: 'mono', color: C.fg3 });
          // three clock hands with different speeds; base direction depends on the word only
          const base = { 狗: .6, 咬: 2.2, 人: 4.1 }[ch];
          [[1, C.gold, mob ? 24 : 38], [.35, C.cyan, mob ? 18 : 30], [.1, C.violet, mob ? 12 : 22]].forEach(([sp, col, len]) => {
            const a = base + k * i * sp * 1.6 - Math.PI / 2;
            g.line(ctx, cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, L.rgba(col, .9), 2);
          });
          ctx.beginPath(); ctx.arc(cx, cy, mob ? 26 : 40, 0, 6.283); ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.stroke();
        });
      });
      const y3 = A.y + A.h - (mob ? 24 : 34);
      T(S.rope ? '同一个字放在不同位置，指针转的角度不同 → 模型分得清“谁咬谁”' : '没有位置信息：两句话里每个字的向量一模一样，注意力分不出谁在前', A.x + A.w / 2, y3, { align: 'center', size: mob ? 11 : 13.5, color: S.rope ? C.mint : C.amber });
      if (!mob) { [[C.gold, '快针：分辨相邻'], [C.cyan, '中针'], [C.violet, '慢针：分辨远距离']].forEach(([c, s], i) => { g.line(ctx, A.x + i * 150, y3 - 32, A.x + i * 150 + 16, y3 - 32, c, 2); T(s, A.x + i * 150 + 22, y3 - 32, { size: 11, color: C.fg3 }); }); }
    }

    function d2(A, t, mob) {
      // matrices drawn to scale: x (1×4096), W_Q (4096×4096), W_K/W_V (4096×1024)
      const sc = Math.min((A.h - 140) / 4096, (A.w - 60) / (4096 + 1024 * 2 + 300) );
      const top = A.y + 60, Hh = 4096 * sc;
      const xs = A.x + 10;
      box(xs, top + Hh / 2 - 6, 26, 12, 3, L.rgba(api.A, .7)); T('x', xs + 13, top + Hh / 2 - 18, { align: 'center', size: 13, font: 'serif', color: C.fg }); T('1 × 4096', xs + 13, top + Hh / 2 + 20, { align: 'center', size: 9.5, font: 'mono', color: C.fg3 });
      let x = xs + 50;
      const mats = [['W_Q', 4096, C.gold, 'Q：32 个头 × 128'], ['W_K', 1024, C.cyan, 'K：8 组 × 128'], ['W_V', 1024, C.violet, 'V：8 组 × 128']];
      mats.forEach(([nm, w, col, lab], i) => {
        const ww = w * sc;
        box(x, top, ww, Hh, 4, L.rgba(col, .12), L.rgba(col, .7));
        const heads = w / 128;
        for (let h = 1; h < heads; h++) g.line(ctx, x + h * 128 * sc, top, x + h * 128 * sc, top + Hh, L.rgba(col, h % 4 === 0 ? .35 : .1), 1);
        T(nm, x + ww / 2, top - 30, { align: 'center', size: mob ? 12 : 15, font: 'mono', color: col });
        T(`4096 × ${w}`, x + ww / 2, top - 12, { align: 'center', size: mob ? 9 : 11, font: 'mono', color: C.fg3 });
        T(lab, x + ww / 2, top + Hh + 18, { align: 'center', size: mob ? 9.5 : 12, color: col });
        T(fmtB(4096 * w), x + ww / 2, top + Hh + 36, { align: 'center', size: mob ? 9 : 11, font: 'mono', color: C.fg3 });
        x += ww + (mob ? 14 : 30);
      });
      // GQA grouping illustration
      const gy = top + Hh + (mob ? 58 : 70); if (gy > A.y + A.h - 10) return;
      const qw = Math.min(10, (A.w - 40) / 40);
      for (let h = 0; h < 32; h++) { const grp = Math.floor(h / 4); box(A.x + 10 + h * (qw + 2), gy, qw, 14, 2, L.rgba(C.gold, .4 + .1 * (grp % 2))); }
      for (let k = 0; k < 8; k++) { const cx = A.x + 10 + (k * 4 + 1.5) * (qw + 2) + qw / 2; box(cx - qw * 1.5, gy + 26, qw * 3, 14, 2, L.rgba(C.cyan, .6)); g.line(ctx, cx, gy + 15, cx, gy + 25, L.rgba(C.fg, .3), 1); }
      if (!mob) T('32 个 Q 头 → 每 4 个共用 1 组 K、V（GQA）', A.x + 10 + 32 * (qw + 2) + 16, gy + 20, { size: 12, color: C.fg2 });
    }

    function d3(A, t, mob) {
      const n = SENT.length, h = HEADS[S.head], cs = Math.min((A.w - 60) / n, (A.h - 70) / n, 46);
      const gx = A.x + 30 + (A.w - 30 - cs * n) / 2, gy = A.y + 40;
      SENT.forEach((c, j) => T(c, gx + j * cs + cs / 2, gy - 14, { align: 'center', size: mob ? 11 : 14, font: 'sc', color: C.fg2 }));
      for (let i = 0; i < n; i++) {
        T(SENT[i], gx - 16, gy + i * cs + cs / 2, { align: 'center', size: mob ? 11 : 14, font: 'sc', color: C.fg2 });
        const row = []; for (let j = 0; j <= i; j++) row.push(h.f(i, j));
        const s = row.reduce((a, b) => a + b, 0);
        for (let j = 0; j < n; j++) {
          const x = gx + j * cs, y = gy + i * cs;
          if (j > i) { box(x + 1.5, y + 1.5, cs - 3, cs - 3, 4, 'rgba(255,255,255,.015)'); continue; }
          const w = row[j] / s;
          box(x + 1.5, y + 1.5, cs - 3, cs - 3, 4, L.rgba(C.gold, .06 + .85 * w));
          if (cs > 34 && w > .25) T(`${Math.round(w * 100)}`, x + cs / 2, y + cs / 2, { align: 'center', size: 10, font: 'mono', color: C.fg });
        }
      }
      T(`头 ${S.head + 1}：${h.name}`, A.x, A.y + A.h - 14, { size: mob ? 12 : 15, color: C.gold });
    }

    function d4(A, t, mob) {
      const cy = A.y + A.h * .45, H1 = A.h * .18, H2 = A.h * .55;
      const xs = [A.x + A.w * .06, A.x + A.w * .34, A.x + A.w * .66, A.x + A.w * .94];
      const col = C.coral;
      // 4096 → two 14336 branches → gated → 4096
      const bar = (x, h, c, label, sub) => { box(x - 10, cy - h / 2, 20, h, 5, L.rgba(c, .25), L.rgba(c, .8)); T(label, x, cy - h / 2 - 22, { align: 'center', size: mob ? 10.5 : 13, color: C.fg }); T(sub, x, cy + h / 2 + 18, { align: 'center', size: mob ? 9 : 11, font: 'mono', color: C.fg3 }); };
      bar(xs[0], H1, api.A, '输入', '4096');
      // two branches
      [[-1, 'W_gate', C.gold], [1, 'W_up', col]].forEach(([s, nm, c]) => {
        const x = xs[1], yy = cy + s * H2 * .28;
        box(x - 9, yy - H2 * .24, 18, H2 * .48, 5, L.rgba(c, .22), L.rgba(c, .8));
        T(nm, x + 18, yy - H2 * .24 + 10, { size: mob ? 9.5 : 12, font: 'mono', color: c });
        ctx.beginPath(); ctx.moveTo(xs[0] + 10, cy); ctx.bezierCurveTo(xs[0] + 60, cy, x - 60, yy, x - 10, yy); ctx.strokeStyle = L.rgba(c, .4); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + 10, yy); ctx.bezierCurveTo(x + 60, yy, xs[2] - 60, cy, xs[2] - 22, cy); ctx.strokeStyle = L.rgba(c, .4); ctx.stroke();
      });
      T('14336', xs[1], cy + H2 * .58, { align: 'center', size: mob ? 9 : 11, font: 'mono', color: C.fg3 });
      g.circle(ctx, xs[2] - 12, cy, 12, 'rgba(12,15,26,.95)', C.fg2); T('×', xs[2] - 12, cy, { align: 'center', size: 14, color: C.fg });
      if (!mob) T('silu(gate) × up：开关 × 内容', xs[2] - 12, cy + 34, { align: 'center', size: 11.5, color: C.fg2 });
      // neurons in the wide layer lighting up
      for (let k = 0; k < 28; k++) { const on = Math.sin(k * 3.7 + Math.floor(t * 1.5) * 1.3) > .55; g.circle(ctx, xs[2] + 26 + (k % 4) * 9, cy - 60 + Math.floor(k / 4) * 17, 3, on ? C.gold : 'rgba(255,255,255,.1)'); }
      if (!mob) T('只有少数“神经元”被点亮', xs[2] + 40, cy + 80, { align: 'center', size: 11, color: C.fg3 });
      g.arrow(ctx, xs[2] + 70, cy, xs[3] - 14, cy, L.rgba(col, .5), 1.2, 6); T('W_down', (xs[2] + xs[3]) / 2 + 30, cy - 12, { align: 'center', size: mob ? 9.5 : 12, font: 'mono', color: col });
      bar(xs[3], H1, api.A, '输出', '4096');
      T(`每层前馈网络 ${fmtB(3 * 4096 * 14336)} 个参数 · 注意力只有 ${fmtB(4096 * 4096 * 2 + 4096 * 1024 * 2)}`, A.x + A.w / 2, A.y + A.h - 14, { align: 'center', size: mob ? 10.5 : 13, color: C.fg2 });
    }

    function d5(A, t, mob, dt) {
      const Lr = S.layer, bandY = A.y + (mob ? 20 : 40), bandH = mob ? 30 : 44, x0 = A.x, w = A.w;
      // the stream: 32 layer ticks along a river
      box(x0, bandY, w, bandH, bandH / 2, L.rgba(api.A, .08), L.rgba(api.A, .3));
      for (let l = 0; l <= 32; l++) {
        const x = x0 + 12 + l / 32 * (w - 24), past = l <= Lr;
        if (l > 0 && l % 1 === 0) { g.circle(ctx, x, bandY + bandH * .3, 2.2, past ? C.gold : 'rgba(255,255,255,.12)'); g.circle(ctx, x, bandY + bandH * .7, 2.2, past ? C.coral : 'rgba(255,255,255,.12)'); }
      }
      const px = x0 + 12 + Lr / 32 * (w - 24);
      g.line(ctx, px, bandY - 6, px, bandY + bandH + 6, C.fg, 1.5);
      T(`第 ${Lr} 层`, px, bandY + bandH + 18, { align: 'center', size: 11.5, font: 'mono', color: C.fg });
      if (!mob) { T('金点：注意力加进来的', x0, bandY + bandH + 36, { size: 11, color: C.gold }); T('橙点：前馈网络加进来的', x0 + 150, bandY + bandH + 36, { size: 11, color: C.coral }); }
      // vector bars evolving
      const vy = bandY + bandH + (mob ? 50 : 84), cells = 24, vw = Math.min(w, 520), vx = A.x + (A.w - vw) / 2;
      T('“它”这个位置的向量（4096 维，只画 24 维）', vx, vy - 8, { size: mob ? 10 : 11.5, color: C.fg3 });
      for (let k = 0; k < cells; k++) {
        let v = Math.sin(k * 2.1) * .3; for (let l = 1; l <= Lr; l++) v += Math.sin(k * 1.3 + l * .9) * .06;
        const vv = dmp(`v${k}`, L.clamp(v, -1, 1), dt, 8);
        box(vx + k * vw / cells + 1, vy, vw / cells - 2, mob ? 18 : 24, 3, vv >= 0 ? L.rgba(api.A, .15 + .7 * vv) : L.rgba(C.rose, .15 + .7 * -vv));
      }
      // logit lens
      const stage = Math.min(4, Math.floor(Lr / 8)), f = L.clamp(Lr / 8 - stage, 0, 1), a = LENS[stage], b = LENS[Math.min(4, stage + 1)];
      const ly = vy + (mob ? 40 : 60), bw = Math.min(w * .7, 420), lx = A.x + (A.w - bw) / 2;
      T('如果现在就拿去和词表比对，下一个字会猜：', lx, ly - 4, { size: mob ? 10.5 : 12.5, color: C.fg2 });
      const merged = {}; a.forEach(([c, p]) => merged[c] = (merged[c] || 0) + p * (1 - f)); b.forEach(([c, p]) => merged[c] = (merged[c] || 0) + p * f);
      const top = Object.entries(merged).sort((x, y) => y[1] - x[1]).slice(0, 5);
      top.forEach(([c, p], i) => {
        const y = ly + 14 + i * (mob ? 22 : 30), pp = dmp(`p${c}`, p, dt, 8);
        T(c, lx, y + 8, { size: mob ? 13 : 16, font: 'sc', color: c === '很' ? C.mint : C.fg });
        box(lx + 30, y, bw - 80, mob ? 14 : 18, 4, 'rgba(255,255,255,.04)');
        box(lx + 30, y, Math.max(3, (bw - 80) * pp / .45), mob ? 14 : 18, 4, L.rgba(c === '很' ? C.mint : api.A, .7));
        T(`${(p * 100).toFixed(0)}%`, lx + bw - 40, y + 8, { size: 11, font: 'mono', color: C.fg3 });
      });
    }

    function d6(A, t, mob) {
      const cy = A.y + A.h * .4;
      const vx = A.x + (mob ? 4 : 20); box(vx, cy - 70, 14, 140, 4, L.rgba(api.A, .6)); T('最后一个向量', vx + 7, cy + 86, { align: 'center', size: mob ? 9.5 : 11.5, color: C.fg2 }); T('4096', vx + 7, cy - 82, { align: 'center', size: 10, font: 'mono', color: C.fg3 });
      const mx = vx + (mob ? 30 : 60), mw = A.w * (mob ? .42 : .45);
      box(mx, cy - 70, mw, 140, 6, L.rgba(C.violet, .1), L.rgba(C.violet, .6));
      for (let k = 1; k < 40; k++) g.line(ctx, mx + k * mw / 40, cy - 70, mx + k * mw / 40, cy + 70, L.rgba(C.violet, .1), 1);
      const scan = (t * .5) % 1; g.line(ctx, mx + scan * mw, cy - 70, mx + scan * mw, cy + 70, L.rgba(C.fg, .5), 1.5);
      T('输出矩阵 4096 × 128,256', mx + mw / 2, cy - 82, { align: 'center', size: mob ? 10 : 12, font: 'mono', color: C.violet });
      T('每一列 = 一个词的向量，做一次点积', mx + mw / 2, cy + 86, { align: 'center', size: mob ? 9.5 : 11.5, color: C.fg3 });
      const cands = [['很', .42], ['睡', .16], ['在', .1], ['舒', .07], ['喵', .05], ['也', .04]];
      const bx = mx + mw + (mob ? 16 : 40), bw = A.x + A.w - bx - 40;
      T('softmax 之后', bx, cy - 82, { size: mob ? 10.5 : 12, color: C.fg3 });
      cands.forEach(([c, p], i) => {
        const y = cy - 60 + i * (mob ? 22 : 26);
        T(c, bx, y + 8, { size: mob ? 13 : 16, font: 'sc', color: C.fg });
        box(bx + 24, y, bw * p / .42, mob ? 14 : 18, 4, L.rgba(i === 0 ? C.mint : api.A, .7));
        T(`${Math.round(p * 100)}%`, bx + 30 + bw * p / .42, y + 8, { size: 10.5, font: 'mono', color: C.fg3 });
      });
      T('小猫坐在垫子上，它 → 很', A.x + A.w / 2, A.y + A.h - 18, { align: 'center', size: mob ? 14 : 18, font: 'sc', color: C.mint });
    }

    function d7(A, t, mob) {
      const n = SENT.length, cw = Math.min(mob ? 30 : 52, (A.w - 20) / n), x0 = A.x + (A.w - cw * n) / 2, y = A.y + A.h * .22;
      const tgt = [...'猫坐在垫子上，它很'];
      const k = (t * .7) % 1;
      SENT.forEach((c, i) => {
        box(x0 + i * cw + 2, y, cw - 4, cw - 4, 7, L.rgba(api.A, .15), L.rgba(api.A, .6)); T(c, x0 + i * cw + cw / 2, y + (cw - 4) / 2, { align: 'center', size: mob ? 13 : 18, font: 'sc', color: C.fg });
        const ty = y + (mob ? 90 : 150);
        g.arrow(ctx, x0 + i * cw + cw / 2, y + cw, x0 + i * cw + cw / 2, ty - 6, L.rgba(C.fg, .25 + .5 * (Math.abs(k * n - i) < 1 ? 1 : 0)), 1.2, 6);
        if (i < n - 1) { box(x0 + i * cw + 2, ty, cw - 4, cw - 4, 7, L.rgba(C.mint, .15), L.rgba(C.mint, .6)); T(tgt[i], x0 + i * cw + cw / 2, ty + (cw - 4) / 2, { align: 'center', size: mob ? 13 : 18, font: 'sc', color: C.fg }); }
        else T('（生成时才猜）', x0 + i * cw + cw / 2, ty + (cw - 4) / 2, { align: 'center', size: 9.5, color: C.fg4 });
      });
      T('输入：整句一次送进去', x0, y - 16, { size: mob ? 10.5 : 13, color: api.A });
      T('每个位置同时预测“自己的下一个字”', x0, y + (mob ? 90 : 150) + cw + 16, { size: mob ? 10.5 : 13, color: C.mint });
      if (!mob) T('第 3 个位置只看得见“小猫坐”，要猜出“在”——因果遮罩保证它没法偷看答案', A.x + A.w / 2, A.y + A.h - 20, { align: 'center', size: 12.5, color: C.fg2 });
    }

    function d8(A, t, mob, dt) {
      const m = [M8, M70][S.mdl], p = params(m);
      const parts = [['词表嵌入', p.emb, C.ice], ['注意力 × ' + m.Lyr + ' 层', p.attn, C.gold], ['前馈网络 × ' + m.Lyr + ' 层', p.mlp, C.coral], ['输出头', p.head, C.violet], ['归一化', p.norm, NEU]];
      T(`${m.name}：合计 ${fmtB(p.total)}`, A.x, A.y + 14, { size: mob ? 15 : 20, font: 'serif', color: C.fg });
      T(`宽 ${m.d} · ${m.Lyr} 层 · ${m.H} 个 Q 头 / ${m.KV} 组 KV · 前馈 ${m.F}`, A.x, A.y + (mob ? 36 : 44), { size: mob ? 10 : 12, font: 'mono', color: C.fg3 });
      const by = A.y + (mob ? 64 : 86), bh = mob ? 30 : 44, bw = A.w;
      let x = A.x;
      parts.forEach(([nm, v, col], i) => {
        const w = dmp(`w${i}`, v / p.total, dt, 6) * bw;
        box(x, by, Math.max(1, w - 2), bh, 4, L.rgba(col, .7));
        x += w;
      });
      parts.forEach(([nm, v, col], i) => {
        const y = by + bh + (mob ? 24 : 36) + i * (mob ? 24 : 32);
        box(A.x, y - 6, 12, 12, 3, col);
        T(nm, A.x + 20, y, { size: mob ? 11.5 : 14, color: C.fg });
        T(fmtB(v), A.x + (mob ? 170 : 260), y, { size: mob ? 11.5 : 14, font: 'mono', color: col });
        T(`${(v / p.total * 100).toFixed(1)}%`, A.x + (mob ? 240 : 360), y, { size: mob ? 11 : 13, font: 'mono', color: C.fg3 });
      });
      const ly = by + bh + (mob ? 24 : 36) + 5 * (mob ? 24 : 32) + 10;
      if (ly < A.y + A.h) T(`每一层 ${fmtB(p.perLayer)}：注意力 ${fmtB(p.attn / m.Lyr)} + 前馈网络 ${fmtB(p.mlp / m.Lyr)}`, A.x, ly, { size: mob ? 10.5 : 13, color: C.fg2 });
    }

    return S;
  },
});
})();
