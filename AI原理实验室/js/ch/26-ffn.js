/* 原理 · FFN：模型的记忆在哪里 — attention gathers / FFN thinks, a working key–value memory (computed), wide-then-narrow, knowledge editing (computed), superposition, FFN in 2D/3D, not a database (RAG), FFN vs U-Net, the weight map, one token's read path, MoE */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  ffn:      { name: 'FFN 前馈网络', def: 'Transformer 每层的第二个部件：对每个 token 单独做“放大 → 激活 → 压回”。不看别的 token，权重固定，占了模型大约 70% 的参数。', ch: 'ffn' },
  kvmemory: { name: '键值记忆', def: '把 FFN 看成一张查找表：第一个矩阵的每一行是“键”（检测某种模式），第二个矩阵的每一列是“值”（模式出现时往残差流里写的内容）。', ch: 'ffn' },
  superpos: { name: '叠加', def: '模型要记的概念比神经元多得多，于是一个神经元同时参与好几个概念、一个概念也分散在很多神经元上。这让“读懂”模型变得很难。', ch: 'ffn' },
  rag:      { name: 'RAG 检索增强', def: '回答前先从外部资料库里查出相关内容放进上下文，再让模型基于它回答。“记得准”交给数据库，“理解和表达”交给模型。', ch: 'ffn' },
});

// ---- a tiny, real key–value memory --------------------------------------------------
const FEAT = ['法国', '日本', '意大利', '苹果', '埃菲尔铁塔', '首都', '颜色', '位于'];
const VOCAB = ['巴黎', '东京', '罗马', '红色', '城市', '伦敦'];
const KEYS = [   // each neuron fires only when both of its features are present (bias −1.2)
  { n: '法国·首都', k: { 法国: 1, 首都: 1 }, v: '巴黎' },
  { n: '日本·首都', k: { 日本: 1, 首都: 1 }, v: '东京' },
  { n: '意大利·首都', k: { 意大利: 1, 首都: 1 }, v: '罗马' },
  { n: '苹果·颜色', k: { 苹果: 1, 颜色: 1 }, v: '红色' },
  { n: '铁塔·位于', k: { 埃菲尔铁塔: 1, 位于: 1 }, v: '巴黎' },
  { n: '仅“首都”', k: { 首都: .9 }, v: '城市', bias: -.6 },
];
const QUERIES = [
  { q: '法国的首都是', f: { 法国: 1, 首都: 1 } }, { q: '日本的首都是', f: { 日本: 1, 首都: 1 } },
  { q: '苹果是什么颜色', f: { 苹果: 1, 颜色: 1 } }, { q: '埃菲尔铁塔位于', f: { 埃菲尔铁塔: 1, 位于: 1 } },
];
function runMemory(qi, edited) {
  const x = FEAT.map(f => QUERIES[qi].f[f] || 0);
  const acts = KEYS.map(k => Math.max(0, FEAT.reduce((s, f, i) => s + (k.k[f] || 0) * x[i], 0) + (k.bias != null ? k.bias : -1.2)));
  const logits = VOCAB.map(() => 0);
  KEYS.forEach((k, i) => { const v = edited && i === 4 ? '罗马' : k.v; logits[VOCAB.indexOf(v)] += acts[i] * 4; });
  const p = L.softmax(logits);
  return { x, acts, logits, p };
}
// ---- model sizes ---------------------------------------------------------------------
const MODELS = [
  { n: 'Llama 3 8B', V: 128256, d: 4096, Lyr: 32, H: 32, KV: 8, F: 14336 },
  { n: 'Llama 3 70B', V: 128256, d: 8192, Lyr: 80, H: 64, KV: 8, F: 28672 },
];
const parts = m => { const hd = 128, attn = (m.d * m.H * hd * 2 + m.d * m.KV * hd * 2), ffn = 3 * m.d * m.F; return [
  { k: 'emb', n: '词表嵌入', p: m.V * m.d, col: C.ice, shape: `${m.V.toLocaleString()} × ${m.d}` },
  { k: 'attn', n: `Attention × ${m.Lyr}`, p: attn * m.Lyr, col: C.gold, shape: `每层 ${(attn / 1e6).toFixed(0)}M：Q、K、V、O 四个矩阵` },
  { k: 'ffn', n: `FFN × ${m.Lyr}`, p: ffn * m.Lyr, col: C.coral, shape: `每层 ${(ffn / 1e6).toFixed(0)}M：gate、up、down 三个矩阵` },
  { k: 'head', n: '输出头', p: m.V * m.d, col: C.violet, shape: `${m.d} × ${m.V.toLocaleString()}` },
  { k: 'norm', n: '归一化', p: (2 * m.Lyr + 1) * m.d, col: '#8a90a6', shape: `每层 2 个，长度 ${m.d}` },
]; };
const gb = b => b >= 1e9 ? `${(b / 1e9).toFixed(2)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(0)} MB` : `${(b / 1e3).toFixed(0)} KB`;
const cnP = n => n >= 1e8 ? `${+(n / 1e8).toPrecision(3)} 亿` : n >= 1e4 ? `${+(n / 1e4).toPrecision(3)} 万` : String(n);

L.chapter('ffn', {
  learn: ['先收集，再思考', '一张键值查找表', '先放大再压回', '改一处知识', '叠加', '图片和 3D 里的 FFN', '是知识库吗', 'FFN 不是 U-Net', '权重地图', '生成一个字读多少', 'MoE'],
  takeaway: 'Attention 让字与字交换信息，FFN 让每个字结合收到的信息去“回忆”：它像一张压缩过的键值查找表，存着模型约 70% 的参数和大部分事实性知识。生成每个字，都要把这些权重从头到尾读一遍。',
  steps: [
    {
      title: '先收集，再思考：每层的两步',
      body: `<p>Transformer 的每一层都是两步，而且<b>顺序固定</b>：先 Attention，再 ${Lab.term('ffn')}。</p>
             <p><b>Attention</b> 让每个字去看其他字，把有用的信息搬到自己的向量里（开会听别人发言）。<b>FFN</b> 不看别人，只对自己手上这条向量加工一遍（会后自己回忆：这让我想起了什么）。两步都通过残差加回同一条流，然后进入下一层，重复几十次。</p>`,
      key: 'FFN 看不见别的字，所以必须先让 Attention 把材料送过来。“收集 → 思考 → 再收集 → 再思考”，一层接一层。',
      ui(el) { Lab.ui.code(el, 'for layer in range(32):\n    x = x + attention(norm(x))  # 1 收集：看别的字\n    x = x + ffn(norm(x))        # 2 思考：查自己的记忆'); },
    },
    {
      title: 'FFN 是一张键值查找表',
      body: `<p>把 FFN 的两个矩阵拆开看，它就是一张${Lab.term('kvmemory', '键值查找表')}：第一个矩阵的每一行是一个“<b>键</b>”，检测某种模式；第二个矩阵的每一列是一个“<b>值</b>”，模式一出现，就往残差流里写对应的内容。</p>
             <p>右边是网页里真的在算的一个小 FFN：6 个神经元。选一个问题：输入向量和每个“键”做点积、过激活函数，被点亮的神经元把各自的“值”加起来，最后变成对 6 个词的打分。</p>`,
      key: '真实模型里没有人去写这些键和值，它们全是训练出来的；而且有 14336 × 32 个神经元，模式也远比这复杂。',
      ui(el, S) { Lab.ui.chips(el, { options: QUERIES.map((q, i) => ({ value: i, label: q.q })), value: S.q, onChange: v => { S.q = v; } }); },
    },
    {
      title: '为什么要先放大、再压回',
      body: `<p>FFN 把 4096 维放大到 14336 维（3.5 倍），过一个激活函数，再压回 4096。放大是为了有<b>足够多的“键”</b>：每个中间维度就是一个神经元，一个能匹配的模式。</p>
             <p>激活函数让大多数神经元的输出接近 0，每个字只<b>点亮一小部分</b>（稀疏激活）。现在常用的 SwiGLU 还多一路“门”：一路决定开不开，一路决定写什么，两路相乘。</p>`,
      key: '放大的倍数（3.5~4 倍）是经验值：再宽记得更多，但参数和计算也更多。',
      ui(el, S) { Lab.ui.slider(el, { label: '激活阈值（越高点亮越少）', min: 0, max: 2, step: .05, value: S.th, fmt: v => v.toFixed(2), onInput: v => { S.th = v; } }); },
    },
    {
      title: '改一处知识，别的不受影响',
      body: `<p>如果知识真的存在 FFN 的“值”里，那么只改其中一个“值”，就应该能改掉一条知识，而不影响其他。</p>
             <p>研究者确实这样做过（知识编辑）：在大模型中间几层的 FFN 里找到“埃菲尔铁塔 → 巴黎”的位置，改一小块权重，模型就“相信”铁塔在罗马，而法国的首都仍然是巴黎。在右边的小 FFN 上试一试，结果由网页实时计算。</p>`,
      key: '这是“知识主要存在 FFN 里”最直接的证据之一。但真实模型里一条知识往往分散在多个位置，改起来远没有这么干净。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 0, label: '原来的模型' }, { value: 1, label: '改掉铁塔那个“值”' }], value: S.edit, onChange: v => { S.edit = v; } });
        Lab.ui.chips(el, { options: QUERIES.map((q, i) => ({ value: i, label: q.q })), value: S.q4, onChange: v => { S.q4 = v; } });
      },
    },
    {
      title: '叠加：神经元不够用',
      body: `<p>模型要记的概念（人名、地名、语法、常识……）远多于神经元的数量。解决办法是${Lab.term('superpos')}：让概念在向量空间里各占一个<b>方向</b>，方向比维度多，彼此只是“几乎垂直”。</p>
             <p>右边是 2 个神经元（两个坐标轴）表示 5 个概念。选一个神经元，看它对每个概念的反应：它同时对好几个概念都有反应。</p>`,
      key: '所以“一个神经元 = 一条知识”只是近似的说法。研究者正在用稀疏自编码器等方法，把混在一起的概念拆出来。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: '神经元 1' }, { value: 1, label: '神经元 2' }], value: S.neu, onChange: v => { S.neu = v; } }); },
    },
    {
      title: '图片和 3D 模型里的 FFN',
      body: `<p>只要是 Transformer，不管处理文字、图片（ViT、DiT）还是 3D（潜向量、体素），每层都是同样的 Attention + FFN，FFN 都是对每个 token 单独“放大 → 激活 → 压回”。</p>
             <p>不同的是它学到什么：语言模型记住<b>事实和语言规律</b>；图像模型记住<b>视觉规律</b>（猫耳朵的形状、毛发纹理、阴影的方向）；3D 模型记住<b>形状规律</b>（椅子腿对称、杯子有把手、表面要封闭）。</p>`,
      key: 'CNN 里的 1×1 卷积做的也是同一件事：在每个像素位置单独对通道做变换。FFN 可以看成“对每个 token 做 1×1 卷积”。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: '文字' }, { value: 1, label: '图片' }, { value: 2, label: '3D' }], value: S.mod, onChange: v => { S.mod = v; } }); },
    },
    {
      title: 'FFN 是知识库吗？像，但不是数据库',
      body: `<p>FFN 更像人的<b>长期记忆</b>：压缩、模糊、混在一起。它没有一条条清楚的记录，不能按关键词精确查找，会记混、记错（这是“幻觉”的来源之一），新知识要重新训练才能加进去。</p>
             <p>所以实际产品常配一个真正的外部知识库：${Lab.term('rag')}。先从数据库里查出准确资料放进上下文，再让模型基于它回答。</p>`,
      key: '记得准交给数据库，理解和表达交给模型——这是今天大多数企业 AI 应用的基本结构。',
    },
    {
      title: 'FFN 的升维降维，不是 U-Net',
      body: `<p>两者都是“变一下再变回来”，但变的东西完全不同：</p>
             <p><b>FFN</b> 变的是<b>每个 token 向量的长度</b>（4096 → 14336 → 4096），位置不动，一层里两次矩阵乘法，中间是“宽”的。<b>U-Net</b> 变的是<b>图片的空间尺寸</b>（64×64 → 8×8 → 64×64），跨很多层，相邻像素合并再展开，还有横向近路。</p>
             <p>两者的关系是：U-Net 里面常常嵌着 Transformer 块，块里就有 FFN。</p>`,
      key: 'FFN 更像自编码器的反面：自编码器先压窄再展开（窄瓶颈），FFN 先展宽再压回（倒置瓶颈）。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: 'FFN：每个 token 变宽' }, { value: 1, label: 'U-Net：图片变小再变大' }], value: S.cmp, onChange: v => { S.cmp = v; } }); },
    },
    {
      title: '权重地图：参数都在哪',
      body: `<p>把一个模型的全部权重按大小摆成一张地图（面积 = 参数量）。点下面的部分，看它的形状、参数量和显存（BF16，每个参数 2 字节）。</p>
             <p>FFN 占了约 70%，Attention 约 17%，词表嵌入和输出头各约 6%，归一化几乎可以忽略。</p>`,
      key: '这就是为什么 MoE、量化、剪枝这些“瘦身”方法，几乎都先拿 FFN 开刀。',
      ui(el, S) {
        Lab.ui.seg(el, { options: MODELS.map((m, i) => ({ value: i, label: m.n })), value: S.mdl, onChange: v => { S.mdl = v; S.sync(); } });
        Lab.ui.chips(el, { options: ['词表嵌入', 'Attention', 'FFN', '输出头', '归一化'].map((n, i) => ({ value: i, label: n })), value: S.part, onChange: v => { S.part = v; S.sync(); } });
        S.ro = Lab.ui.readouts(el, [['p', '参数量'], ['m', '显存（BF16）'], ['r', '占比']]);
        S.sync();
      },
    },
    {
      title: '生成一个字，要读多少',
      body: `<p>权重一直放在显存里。每生成<b>一个</b>字，都要从头到尾走一遍：嵌入表只读一行（几 KB），然后每层读一遍 Attention 和 FFN 的全部权重，最后读整个输出头。</p>
             <p>8B 模型每个字要读约 15 GB，再加上 KV cache。所以生成速度几乎完全由<b>内存带宽</b>决定。选一种硬件看看。</p>`,
      key: '把权重压成 4-bit，每个字要读的就从约 15 GB 变成约 4.2 GB——这就是量化能让生成快好几倍的原因。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 0, label: 'BF16' }, { value: 1, label: '4-bit' }], value: S.q4b, onChange: v => { S.q4b = v; } });
        Lab.ui.chips(el, { options: [{ value: 3350, label: 'H100 3.35 TB/s' }, { value: 1008, label: 'RTX 4090 1 TB/s' }, { value: 153, label: 'M5 153 GB/s' }], value: S.bw, onChange: v => { S.bw = v; } });
      },
    },
    {
      title: 'MoE：把 FFN 拆成很多个专家',
      body: `<p>既然 FFN 是记忆，能不能记更多、又不变慢？MoE（混合专家）的做法：把一个大 FFN 换成很多个小 FFN（专家），每个 token 只由路由器挑出的少数几个来处理。</p>
             <p>总参数（能记的东西）大了很多倍，每个 token 实际计算的只是一小部分。DeepSeek-V3 总共 6710 亿参数，每个 token 只激活约 370 亿。</p>`,
      key: '代价是所有专家都得放在显存里（读得少，但存得多），而且要让路由器把工作分得均匀。',
      ui(el, S) { Lab.ui.slider(el, { label: '专家数', min: 1, max: 64, step: 1, value: S.ne, fmt: v => `${v} 个，每次用 2 个`, onInput: v => { S.ne = v; } }); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { q: 0, th: 1.2, edit: 0, q4: 3, neu: 0, mod: 0, cmp: 0, mdl: 0, part: 2, q4b: 0, bw: 3350, ne: 16, vis: new Array(11).fill(0), d: {} };
    S.vis[0] = 1;
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 7) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));
    S.sync = () => { if (!S.ro) return; const ps = parts(MODELS[S.mdl]), tot = ps.reduce((s, p) => s + p.p, 0), p = ps[S.part]; S.ro.set('p', cnP(p.p)); S.ro.set('m', gb(p.p * 2)); S.ro.set('r', `${(p.p / tot * 100).toFixed(1)}%`); };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3, d4, d5, d6, d7, d8, d9, d10].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['每层：先 Attention，再 FFN', '一个 6 神经元的小 FFN · 网页实时计算', '放大 → 激活 → 压回', S.edit ? '只改了一个“值”' : '原来的模型', '2 个神经元，5 个概念（示意）', ['语言模型', '图像模型（ViT / DiT）', '3D 模型'][S.mod], 'FFN 的记忆 vs 外部知识库', S.cmp ? 'U-Net：空间尺寸变化' : 'FFN：向量长度变化', `${MODELS[S.mdl].n} · 面积 = 参数量`, '生成一个字的读取路径', 'MoE：总参数 vs 每次激活'][api.step] || '';
    };

    function d0(A, t, mob) {
      const n = 4, w = Math.min(A.w * .5, 280), x = A.x + (A.w - w) / 2, rh = Math.min(mob ? 30 : 46, (A.h - 40) / (n * 2)), top = A.y + 20, k = (t * 1.2) % (n * 2);
      for (let i = 0; i < n * 2; i++) {
        const y = top + (n * 2 - 1 - i) * rh, attn = i % 2 === 0, on = Math.floor(k) === i, col = attn ? C.gold : C.coral;
        box(x, y + 3, w, rh - 6, 7, L.rgba(col, on ? .35 : .1), L.rgba(col, on ? .9 : .4), on ? 1.5 : 1);
        T(`第 ${Math.floor(i / 2) + 1} 层 · ${attn ? 'Attention：收集' : 'FFN：思考'}`, x + w / 2, y + rh / 2, { align: 'center', size: mob ? 10.5 : 13, color: C.fg });
      }
      if (!mob) {
        const lx = x - 120, ly = A.y + A.h * .35;
        ['小', '猫', '坐', '它'].forEach((c, i) => { box(lx, ly + i * 34, 30, 28, 6, L.rgba(api.A, .15), L.rgba(api.A, .5)); T(c, lx + 15, ly + i * 34 + 14, { align: 'center', size: 13, font: 'sc', color: C.fg }); });
        const on = Math.floor(k) % 2 === 0, ty = ly + 3 * 34 + 14;
        if (on) [0, 1, 2].forEach(i => g.line(ctx, lx + 30, ly + i * 34 + 14, x - 6, ty, L.rgba(C.gold, .5), 1));
        else { g.glow(ctx, x - 20, ty, 20, C.coral, .6); }
        T(on ? 'Attention：从“小猫”取信息' : 'FFN：只加工“它”自己', x + w + 16, ty, { size: 12, color: on ? C.gold : C.coral });
      }
    }

    function memoryView(A, t, mob, qi, edited) {
      const r = runMemory(qi, edited), nK = KEYS.length;
      const colX = [A.x + (mob ? 0 : 10), A.x + A.w * (mob ? .3 : .3), A.x + A.w * (mob ? .64 : .66)], top = A.y + 34, rhF = Math.min(mob ? 22 : 30, (A.h - 70) / FEAT.length), rhK = Math.min(mob ? 30 : 44, (A.h - 70) / nK), rhV = Math.min(mob ? 30 : 44, (A.h - 70) / VOCAB.length);
      T('输入向量（特征）', colX[0], top - 16, { size: mob ? 10 : 12, color: C.fg3 }); T('键 → 激活', colX[1], top - 16, { size: mob ? 10 : 12, color: C.gold }); T('值 → 下一个词的概率', colX[2], top - 16, { size: mob ? 10 : 12, color: C.coral });
      FEAT.forEach((f, i) => { const y = top + i * rhF, on = r.x[i] > 0; box(colX[0], y + 2, mob ? 70 : 100, rhF - 4, 5, on ? L.rgba(api.A, .4) : 'rgba(255,255,255,.04)', on ? L.rgba(api.A, .8) : null); T(f, colX[0] + 8, y + rhF / 2, { size: mob ? 10 : 12.5, font: 'sc', color: on ? C.fg : C.fg4 }); });
      KEYS.forEach((k, i) => {
        const y = top + i * rhK, a = r.acts[i], on = a > .01, bw = A.w * .26;
        FEAT.forEach((f, j) => { if (k.k[f] && r.x[j]) g.line(ctx, colX[0] + (mob ? 70 : 100), top + j * rhF + rhF / 2, colX[1], y + rhK / 2, L.rgba(C.gold, on ? .6 : .12), on ? 1.6 : 1); });
        box(colX[1], y + 3, bw, rhK - 6, 6, on ? L.rgba(C.gold, .15 + .5 * Math.min(1, a)) : 'rgba(255,255,255,.03)', L.rgba(C.gold, on ? .9 : .25));
        T(k.n, colX[1] + 8, y + rhK / 2, { size: mob ? 9.5 : 12, font: 'sc', color: on ? C.fg : C.fg3 });
        T(a.toFixed(2), colX[1] + bw - 8, y + rhK / 2, { align: 'right', size: mob ? 9.5 : 11.5, font: 'mono', color: on ? C.gold : C.fg4 });
        if (on) { const v = edited && i === 4 ? '罗马' : k.v, vi = VOCAB.indexOf(v); g.line(ctx, colX[1] + bw, y + rhK / 2, colX[2], top + vi * rhV + rhV / 2, L.rgba(C.coral, .7), 1.8); }
      });
      VOCAB.forEach((w, i) => { const y = top + i * rhV, p = dmp(`p${i}`, r.p[i], 1 / 60, 10), bw = A.x + A.w - colX[2] - (mob ? 40 : 70); T(w, colX[2], y + rhV / 2, { size: mob ? 11 : 14, font: 'sc', color: p > .5 ? C.coral : C.fg2 }); box(colX[2] + (mob ? 30 : 46), y + rhV * .3, bw, rhV * .4, 4, 'rgba(255,255,255,.04)'); box(colX[2] + (mob ? 30 : 46), y + rhV * .3, Math.max(2, bw * p), rhV * .4, 4, L.rgba(C.coral, .8)); T(`${(r.p[i] * 100).toFixed(0)}%`, colX[2] + (mob ? 30 : 46) + bw + 6, y + rhV / 2, { size: mob ? 9 : 11, font: 'mono', color: C.fg3 }); });
      return r;
    }
    function d1(A, t, mob) { memoryView(A, t, mob, S.q, false); T(`问：${QUERIES[S.q].q}…`, A.x, A.y + A.h - 14, { size: mob ? 12 : 15, font: 'sc', color: C.fg }); }
    function d3(A, t, mob) { const r = memoryView(A, t, mob, S.q4, !!S.edit), best = VOCAB[r.p.indexOf(Math.max(...r.p))]; T(`问：${QUERIES[S.q4].q}… → ${best}`, A.x, A.y + A.h - 14, { size: mob ? 12 : 15, font: 'sc', color: S.edit && S.q4 === 3 ? C.red : C.fg }); }

    function d2(A, t, mob) {
      const n1 = 12, n2 = 42, cy = A.y + A.h * .45, x1 = A.x + A.w * .12, x2 = A.x + A.w * .5, x3 = A.x + A.w * .88, h1 = A.h * .35, h2 = A.h * .7;
      const r = L.rng(Math.floor(t * .7) + 3), pre = Array.from({ length: n2 }, () => L.gauss(r) * .9 + .2);
      for (let i = 0; i < n1; i++) { g.circle(ctx, x1, cy - h1 / 2 + i * h1 / (n1 - 1), mob ? 4 : 6, L.rgba(api.A, .8)); g.circle(ctx, x3, cy - h1 / 2 + i * h1 / (n1 - 1), mob ? 4 : 6, L.rgba(api.A, .8)); }
      let on = 0;
      pre.forEach((v, j) => {
        const y = cy - h2 / 2 + j * h2 / (n2 - 1), a = v > S.th; if (a) on++;
        for (let i = 0; i < n1; i += 3) { g.line(ctx, x1, cy - h1 / 2 + i * h1 / (n1 - 1), x2, y, L.rgba(C.gold, a ? .12 : .03), 1); if (a) g.line(ctx, x2, y, x3, cy - h1 / 2 + i * h1 / (n1 - 1), L.rgba(C.coral, .12), 1); }
        g.circle(ctx, x2, y, mob ? 3 : 4.5, a ? C.gold : 'rgba(255,255,255,.12)');
      });
      T('4096', x1, cy + h1 / 2 + 22, { align: 'center', size: mob ? 10 : 12, font: 'mono', color: C.fg3 }); T('14336（放大 3.5 倍）', x2, cy + h2 / 2 + 22, { align: 'center', size: mob ? 10 : 12, font: 'mono', color: C.gold }); T('4096', x3, cy + h1 / 2 + 22, { align: 'center', size: mob ? 10 : 12, font: 'mono', color: C.fg3 });
      T(`点亮了 ${on} / ${n2} 个神经元（${Math.round(on / n2 * 100)}%）`, A.x + A.w / 2, A.y + 12, { align: 'center', size: mob ? 12 : 15, color: C.gold });
    }

    function d4(A, t, mob) {
      const cx = A.x + A.w * (mob ? .5 : .28), cy = A.y + A.h * .46, R = Math.min(A.w * (mob ? .3 : .2), A.h * .34);
      const names = ['猫', '法国', '红色', '代码', '音乐'], cols = [C.gold, C.ice, C.rose, C.mint, C.violet];
      g.line(ctx, cx - R * 1.2, cy, cx + R * 1.2, cy, S.neu === 0 ? C.fg : 'rgba(255,255,255,.2)', S.neu === 0 ? 2 : 1); g.line(ctx, cx, cy + R * 1.2, cx, cy - R * 1.2, S.neu === 1 ? C.fg : 'rgba(255,255,255,.2)', S.neu === 1 ? 2 : 1);
      T('神经元 1', cx + R * 1.2, cy + 16, { align: 'right', size: 11, color: C.fg3 }); T('神经元 2', cx + 8, cy - R * 1.2, { size: 11, color: C.fg3 });
      const dirs = names.map((_, i) => { const a = i / 5 * Math.PI * 2 + .3; return [Math.cos(a), Math.sin(a)]; });
      dirs.forEach(([dx, dy], i) => { g.arrow(ctx, cx, cy, cx + dx * R, cy - dy * R, cols[i], 2, 9); T(names[i], cx + dx * R * 1.15, cy - dy * R * 1.15, { align: 'center', size: mob ? 11 : 14, font: 'sc', color: cols[i] }); });
      if (mob) return;
      const bx = A.x + A.w * .6, by = A.y + A.h * .3, bw = A.w * .3;
      T(`神经元 ${S.neu + 1} 的反应`, bx, by - 14, { size: 13, color: C.fg2 });
      dirs.forEach(([dx, dy], i) => { const v = S.neu === 0 ? dx : dy, y = by + i * 34; T(names[i], bx, y + 9, { size: 13, font: 'sc', color: cols[i] }); box(bx + 44 + (v < 0 ? bw / 2 * (1 + v) : bw / 2), y + 2, Math.abs(v) * bw / 2, 14, 3, L.rgba(cols[i], .75)); g.line(ctx, bx + 44 + bw / 2, y, bx + 44 + bw / 2, y + 18, 'rgba(255,255,255,.3)', 1); });
      T('同一个神经元对好几个概念都有反应', bx, by + 5 * 34 + 14, { size: 12, color: C.fg3 });
    }

    function d5(A, t, mob) {
      const m = S.mod, cy = A.y + A.h * .45, n = 6, cw = Math.min(A.w / (n + 1), 70), x0 = A.x + (A.w - cw * n) / 2;
      const labels = [['法', '国', '的', '首', '都', '是'], null, null][m];
      for (let i = 0; i < n; i++) {
        const x = x0 + i * cw, y = cy - cw / 2;
        if (m === 0) { box(x + 3, y, cw - 6, cw - 6, 8, L.rgba(api.A, .15), L.rgba(api.A, .6)); T(labels[i], x + cw / 2, y + cw / 2 - 3, { align: 'center', size: mob ? 13 : 17, font: 'sc', color: C.fg }); }
        if (m === 1) { for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { ctx.fillStyle = Lab.mix('#9fbaff', '#8ff0b8', ((i + a + b) % 5) / 5); ctx.fillRect(x + 3 + a * (cw - 6) / 4, y + b * (cw - 6) / 4, (cw - 6) / 4 - .5, (cw - 6) / 4 - .5); } }
        if (m === 2) { L.m3.render(ctx, L.m3.box(), { cx: x + cw / 2, cy: y + cw / 2 - 3, s: cw * .28, ax: .4, ay: .6 + i * .4 + t * .3, mode: 'flat', col: (k, sh) => L.rgba(C.gold, .2 + .7 * sh), edges: 'rgba(5,6,11,.5)' }); }
        g.arrow(ctx, x + cw / 2, y + cw + 2, x + cw / 2, y + cw + 26, L.rgba(C.coral, .6), 1.2, 6);
        box(x + cw * .2, y + cw + 28, cw * .6, 18, 5, L.rgba(C.coral, .3), C.coral); T('FFN', x + cw / 2, y + cw + 37, { align: 'center', size: mob ? 8.5 : 10.5, font: 'mono', color: C.fg });
      }
      const what = ['事实和语言规律：法国 → 巴黎', '视觉规律：猫耳朵的形状、毛发纹理、阴影方向', '形状规律：椅子腿对称、杯子有把手、表面封闭'][m];
      T(['每个字', '每个图片小块', '每个 3D 潜向量 / 体素'][m] + '：各自过一遍同样的 FFN', A.x + A.w / 2, cy - cw / 2 - 26, { align: 'center', size: mob ? 11 : 14, color: C.fg2 });
      T(`记住的是 → ${what}`, A.x + A.w / 2, cy + cw + 80, { align: 'center', size: mob ? 11.5 : 15, color: C.coral });
    }

    function d6(A, t, mob) {
      const rows = [['怎么存', '压缩、分散、混在一起', '一条一条清楚的记录'], ['怎么查', '输入“像”某个模式就激活（模糊）', '按关键词精确查'], ['准不准', '可能记混、记错（幻觉）', '查到就是对的'], ['加新知识', '要重新训练或微调', '随时加一条'], ['擅长', '理解、联想、表达', '准确、可追溯']];
      const cw = (A.w - 10) / 3, rh = Math.min(mob ? 44 : 58, (A.h - 90) / (rows.length + 1));
      [['', C.fg3], ['FFN 的“记忆”', C.coral], ['外部知识库', C.ice]].forEach(([s, col], i) => T(s, A.x + i * cw + (i ? 12 : 0), A.y + 16, { size: mob ? 12 : 15, color: col }));
      rows.forEach((r, i) => { const y = A.y + 34 + i * rh; box(A.x, y, A.w, rh - 6, 8, 'rgba(255,255,255,.025)'); r.forEach((s, j) => T(s, A.x + j * cw + (j ? 12 : 10), y + (rh - 6) / 2, { size: mob ? 10 : 13, color: j ? C.fg : C.fg3 })); });
      const fy = A.y + 34 + rows.length * rh + 14;
      if (fy < A.y + A.h) T('RAG：问题 → 查知识库 → 把资料放进上下文 → 模型回答', A.x + A.w / 2, fy, { align: 'center', size: mob ? 11 : 14, color: C.mint });
    }

    function d7(A, t, mob, dt) {
      const k = dmp('cmp', S.cmp, dt, 4), cy = A.y + A.h * .45;
      if (k < .99) { ctx.save(); ctx.globalAlpha *= 1 - k;
        const n = 5, cw = A.w / (n + 1);
        for (let i = 0; i < n; i++) { const x = A.x + cw * (i + .7), w = (mob ? 12 : 18); const ph = .5 + .5 * Math.sin(t * 1.5 - i * .5); box(x - w / 2, cy - 30, w, 60, 4, L.rgba(api.A, .5)); box(x - w / 2, cy - 30 - 50 * ph, w, 60 + 100 * ph, 4, null, L.rgba(C.coral, .7)); T(`token ${i + 1}`, x, cy + 60 + 30, { align: 'center', size: mob ? 9 : 11, color: C.fg3 }); }
        T('每个 token 的向量：4096 → 14336 → 4096（位置不动，各算各的）', A.x + A.w / 2, A.y + 14, { align: 'center', size: mob ? 11 : 14, color: C.coral });
        ctx.restore(); }
      if (k > .01) { ctx.save(); ctx.globalAlpha *= k;
        const lv = [64, 32, 16, 8, 16, 32, 64], n = lv.length, cw = A.w / (n + .5);
        lv.forEach((s, i) => { const sz = s / 64 * Math.min(A.h * .5, cw * 1.6), x = A.x + cw * (i + .75); box(x - sz / 2, cy - sz / 2, sz, sz, 4, L.rgba(i < 3 ? api.A : i === 3 ? C.gold : C.violet, .3), L.rgba(i < 3 ? api.A : i === 3 ? C.gold : C.violet, .8)); T(`${s}×${s}`, x, cy + Math.min(A.h * .5, cw * 1.6) / 2 + 18, { align: 'center', size: mob ? 9 : 11, font: 'mono', color: C.fg3 }); });
        for (let i = 0; i < 3; i++) { const xa = A.x + cw * (i + .75), xb = A.x + cw * (n - 1 - i + .75), yy = cy - Math.min(A.h * .5, cw * 1.6) / 2 - 16 - i * 8; ctx.beginPath(); ctx.moveTo(xa, yy + 10); ctx.quadraticCurveTo((xa + xb) / 2, yy - 20, xb, yy + 10); ctx.strokeStyle = L.rgba(C.mint, .7); ctx.stroke(); }
        T('整张图的空间尺寸：64×64 → 8×8 → 64×64（跨很多层，带横向近路）', A.x + A.w / 2, A.y + 14, { align: 'center', size: mob ? 11 : 14, color: C.violet });
        ctx.restore(); }
    }

    function d8(A, t, mob, dt) {
      const ps = parts(MODELS[S.mdl]), tot = ps.reduce((s, p) => s + p.p, 0);
      // simple treemap: one row, widths ∝ params (norm gets a hairline)
      const H = Math.min(A.h * .5, 260), y = A.y + 30; let x = A.x;
      ps.forEach((p, i) => { const w = dmp(`w${i}`, Math.max(2, p.p / tot * A.w), dt, 6), on = i === S.part; box(x + 1, y, w - 2, H, 6, L.rgba(p.col, on ? .75 : .35), on ? '#fff' : null, on ? 2 : 1); if (w > 70) T(p.n, x + w / 2, y + H / 2 - 9, { align: 'center', size: mob ? 10 : 13, color: '#0b0d14', weight: 500 }); if (w > 70) T(`${(p.p / tot * 100).toFixed(1)}%`, x + w / 2, y + H / 2 + 11, { align: 'center', size: mob ? 9.5 : 12, font: 'mono', color: '#0b0d14' }); x += w; });
      const p = ps[S.part];
      T(`${p.n}：${p.shape}`, A.x, y + H + 26, { size: mob ? 11.5 : 15, color: p.col });
      T(`${cnP(p.p)} 个参数 · ${gb(p.p * 2)}（BF16）· 全模型 ${gb(tot * 2)}`, A.x, y + H + 52, { size: mob ? 10.5 : 13, font: 'mono', color: C.fg2 });
    }

    function d9(A, t, mob) {
      const m = MODELS[0], ps = parts(m), bpp = S.q4b ? .5625 : 2;
      const stages = [['查表：读 1 行', m.d * bpp, C.ice], ...Array.from({ length: 4 }, (_, i) => [[`第 ${i + 1} 层 Attention`, ps[1].p / m.Lyr * bpp, C.gold], [`第 ${i + 1} 层 FFN`, ps[2].p / m.Lyr * bpp, C.coral]]).flat(), ['… 第 5～32 层 …', (ps[1].p + ps[2].p) / m.Lyr * 28 * bpp, '#8a90a6'], ['输出头：读全部', ps[3].p * bpp, C.violet]];
      const rh = Math.min(mob ? 24 : 34, (A.h - 70) / stages.length), k = Math.floor((t * 3) % (stages.length + 3));
      let acc = 0;
      stages.forEach(([nm, b, col], i) => { const y = A.y + 10 + i * rh, on = i === k, done = i <= k; if (done) acc += b; box(A.x, y + 2, A.w * .58, rh - 4, 5, L.rgba(col, on ? .45 : done ? .18 : .06), L.rgba(col, on ? 1 : .3)); T(nm, A.x + 10, y + rh / 2, { size: mob ? 10 : 12.5, color: C.fg }); T(gb(b), A.x + A.w * .58 - 10, y + rh / 2, { align: 'right', size: mob ? 9.5 : 11.5, font: 'mono', color: col }); });
      const total = stages.reduce((s, x) => s + x[1], 0), sec = total / (S.bw * 1e9);
      const tx = mob ? A.x : A.x + A.w * .64, ty = mob ? A.y + A.h - 60 : A.y + A.h * .3;
      T(`已读 ${gb(Math.min(acc, total))}`, tx, ty, { size: mob ? 14 : 20, font: 'serif', color: C.fg });
      T(`每个字共读 ${gb(total)}${S.q4b ? '（4-bit）' : '（BF16）'}`, tx, ty + (mob ? 22 : 34), { size: mob ? 11 : 13.5, font: 'mono', color: C.fg2 });
      T(`≈ ${(sec * 1000).toFixed(1)} 毫秒 / 字 → 每秒约 ${Math.round(1 / sec)} 字`, tx, ty + (mob ? 42 : 62), { size: mob ? 11 : 14, font: 'mono', color: C.gold });
      if (!mob) T('理论上限（只算读权重，不算 KV cache 和其他开销）', tx, ty + 88, { size: 11.5, color: C.fg4 });
    }

    function d10(A, t, mob) {
      const ne = S.ne, cols = Math.ceil(Math.sqrt(ne * 2)), rows = Math.ceil(ne / cols), cs = Math.min((A.w * .6) / cols, (A.h * .55) / rows), x0 = A.x + (A.w * (mob ? 1 : .62) - cols * cs) / 2, y0 = A.y + A.h * .2;
      const pick = [Math.floor(t * .8) % ne, (Math.floor(t * .8) * 7 + 3) % ne];
      box(x0 + cols * cs / 2 - 50, A.y + 20, 100, 30, 15, L.rgba(api.A, .2), L.rgba(api.A, .8)); T('token → 路由器', x0 + cols * cs / 2, A.y + 35, { align: 'center', size: 12, color: C.fg });
      for (let i = 0; i < ne; i++) { const x = x0 + (i % cols) * cs, y = y0 + Math.floor(i / cols) * cs, on = ne === 1 || pick.includes(i); box(x + 2, y + 2, cs - 4, cs - 4, 5, L.rgba(on ? C.coral : C.fg, on ? .55 : .06), L.rgba(on ? C.coral : C.fg, on ? 1 : .15)); if (on) g.line(ctx, x0 + cols * cs / 2, A.y + 50, x + cs / 2, y + 2, L.rgba(C.coral, .6), 1.4); }
      if (mob) return;
      const bx = A.x + A.w * .68, by = A.y + A.h * .3, bw = A.w * .28, used = Math.min(2, ne);
      [['总 FFN 参数（能记的）', ne, C.coral], ['每个 token 实际计算的', used, C.mint]].forEach(([nm, v, col], i) => { const y = by + i * 70; T(nm, bx, y, { size: 13, color: C.fg2 }); box(bx, y + 14, bw, 16, 6, 'rgba(255,255,255,.04)'); box(bx, y + 14, bw * v / 64, 16, 6, L.rgba(col, .8)); T(`${v} 个专家大小`, bx + bw * v / 64 + 8, y + 22, { size: 12, font: 'mono', color: col }); });
    }

    return S;
  },
});
})();
