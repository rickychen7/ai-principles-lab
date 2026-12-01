/* 工程 · 显卡家族 — architectures, the three numbers of a card, precision, what fills the memory, memory hierarchy, node vs rack */
(() => {
const L = window.Lab, C = L.C, g = L.g;

/* 公开规格（稠密算力，不含稀疏加速）。est: 估算或厂商未完整公布 */
const CARDS = [
  { id: 'm5',    name: 'Apple M5',   arch: 'Apple',      year: 2025, mem: 32,  memT: '统一内存', bw: 153,  bf16: 24,   fp8: 0,    fp4: 0,     link: 0,    w: 0,    est: true, note: '笔记本 · GPU 约可用 22.4 GB' },
  { id: '4090',  name: 'RTX 4090',   arch: 'Ada',        year: 2022, mem: 24,  memT: 'GDDR6X', bw: 1008, bf16: 165,  fp8: 330,  fp4: 0,     link: 0,    w: 450,  note: '游戏卡 · 没有 NVLink' },
  { id: '5090',  name: 'RTX 5090',   arch: 'Blackwell',  year: 2025, mem: 32,  memT: 'GDDR7',  bw: 1792, bf16: 209,  fp8: 419,  fp4: 838,   link: 0,    w: 575,  note: '游戏卡 · 没有 NVLink' },
  { id: 'a100',  name: 'A100 80GB',  arch: 'Ampere',     year: 2020, mem: 80,  memT: 'HBM2e',  bw: 2039, bf16: 312,  fp8: 0,    fp4: 0,     link: 600,  w: 400,  note: '上一代主力 · 不支持 FP8' },
  { id: 'h100',  name: 'H100 SXM',   arch: 'Hopper',     year: 2022, mem: 80,  memT: 'HBM3',   bw: 3350, bf16: 989,  fp8: 1979, fp4: 0,     link: 900,  w: 700,  note: '这一轮大模型训练的主力' },
  { id: 'h20',   name: 'H20',        arch: 'Hopper',     year: 2024, mem: 96,  memT: 'HBM3',   bw: 4000, bf16: 148,  fp8: 296,  fp4: 0,     link: 900,  w: 400,  note: '中国特供 · 显存大、算力被砍' },
  { id: 'h200',  name: 'H200',       arch: 'Hopper',     year: 2024, mem: 141, memT: 'HBM3e',  bw: 4800, bf16: 989,  fp8: 1979, fp4: 0,     link: 900,  w: 700,  note: 'H100 换上更大更快的显存' },
  { id: 'mi300', name: 'AMD MI300X', arch: 'CDNA 3',     year: 2023, mem: 192, memT: 'HBM3',   bw: 5300, bf16: 1307, fp8: 2615, fp4: 0,     link: 896,  w: 750,  note: 'AMD · 用 ROCm 而不是 CUDA' },
  { id: 'b200',  name: 'B200',       arch: 'Blackwell',  year: 2025, mem: 180, memT: 'HBM3e',  bw: 8000, bf16: 2250, fp8: 4500, fp4: 9000,  link: 1800, w: 1000, note: '两颗芯片封装成一张卡' },
  { id: 'b300',  name: 'B300',       arch: 'Blackwell Ultra', year: 2025, mem: 288, memT: 'HBM3e', bw: 8000, bf16: 2250, fp8: 4500, fp4: 13500, link: 1800, w: 1100, est: true, note: '加大显存、加强 FP4 推理' },
];
const byId = Object.fromEntries(CARDS.map(c => [c.id, c]));

const ARCHS = [
  { l: 'V', name: 'Volta',     who: '伏打 · 电池',        year: 2017, cards: 'V100',             mem: '16–32 GB', col: '#8a90a6', add: '第一代 Tensor Core' },
  { l: 'A', name: 'Ampere',    who: '安培 · 电流',        year: 2020, cards: 'A100 · A800',      mem: '40–80 GB', col: C.mint,   add: 'BF16、TF32' },
  { l: 'H', name: 'Hopper',    who: '格蕾丝·霍珀 · 编译器', year: 2022, cards: 'H100 · H800 · H20 · H200', mem: '80–141 GB', col: C.ice, add: 'FP8 · Transformer 引擎' },
  { l: 'B', name: 'Blackwell', who: '布莱克威尔 · 统计学',  year: 2024, cards: 'B200 · GB200 · B300', mem: '180–288 GB', col: C.violet, add: 'FP4 · 双芯片 · NVL72 机柜' },
  { l: 'R', name: 'Rubin',     who: '薇拉·鲁宾 · 暗物质',  year: 2026, cards: 'Rubin（已发布）',   mem: 'HBM4',     col: C.pink,   add: '下一代 · 以官方出货规格为准' },
];

const METRICS = [
  { v: 'mem',  label: '显存', unit: 'GB',     get: c => c.mem,  fmt: v => `${v} GB`, why: '装得下多大的模型' },
  { v: 'bw',   label: '带宽', unit: 'TB/s',   get: c => c.bw,   fmt: v => v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 2 : 1)} TB/s` : `${v} GB/s`, why: '逐字生成有多快' },
  { v: 'bf16', label: 'BF16 算力', unit: 'TFLOPS', get: c => c.bf16, fmt: v => v >= 1000 ? `${(v / 1000).toFixed(2)} P` : `${v} T`, why: '训练、读提示词有多快' },
  { v: 'link', label: '卡间互联', unit: 'GB/s', get: c => c.link, fmt: v => v ? (v >= 1000 ? `${(v / 1000).toFixed(1)} TB/s` : `${v} GB/s`) : '无', why: '多卡合作时传数据有多快' },
];

/* 显存怎么用：模型 × 任务 × 卡 */
const MODELS = [
  { id: '8b',   name: 'Llama 3.1 8B',  P: 8,   kvTok: 131072 },        // 32 层 × 8 个 KV 头 × 128 维 × 2(K,V) × 2 字节
  { id: '70b',  name: 'Llama 3.1 70B', P: 70.6, kvTok: 327680 },       // 80 层
  { id: '405b', name: 'Llama 3.1 405B', P: 405, kvTok: 516096 },       // 126 层
  { id: 'dsv3', name: 'DeepSeek-V3 671B', P: 671, kvTok: 70272, moe: true }, // MLA：61 层 × 576 维 × 2 字节
];
const USERS = 32, CTX = 8192;           // 推理：32 个人同时在线，每人 8k 上下文
const SEG = { w: ['权重', C.ice], kv: ['KV cache', C.mint], act: ['激活值 · 临时', C.cyan], grad: ['梯度', C.violet], opt: ['优化器 · FP32 主权重 + Adam', C.pink], free: ['空闲', 'rgba(255,255,255,.08)'] };
function demand(m, task) {
  const P = m.P;
  if (task === 'inf16') return [['w', P * 2], ['kv', m.kvTok * USERS * CTX / 1e9], ['act', 6]];
  if (task === 'inf8')  return [['w', P * 1], ['kv', m.kvTok * USERS * CTX / 1e9], ['act', 6]];
  return [['w', P * 2], ['grad', P * 2], ['opt', P * 12], ['act', P * 1.5]];   // 全参数训练：16 字节/参数 + 激活（估）
}

/* 显存层级（H100，量级） */
const LADDER = [
  { name: '寄存器',          size: '每个 SM 256 KB',     bw: '最快',            sz: 0,  col: C.gold,  tip: '正在算的那几个数' },
  { name: '共享内存 / L1',    size: '每个 SM 256 KB · 全卡约 33 MB', bw: '≈ 30 TB/s 量级', sz: 1, col: C.amber, tip: 'FlashAttention 在这里把注意力切块算完' },
  { name: 'L2 缓存',          size: '50 MB',              bw: '≈ 10 TB/s 量级',  sz: 2,  col: C.coral, tip: '全卡共享' },
  { name: 'HBM 显存',         size: '80 GB',              bw: '3.35 TB/s',       sz: 3,  col: C.ice,   tip: '权重、KV cache 都住在这里' },
  { name: '别的卡 · NVLink',  size: '同机 7 张卡',         bw: '900 GB/s',        sz: 4,  col: C.violet, tip: '张量并行走这条路' },
  { name: 'CPU 内存 · PCIe',  size: '1–2 TB',             bw: '≈ 64 GB/s',       sz: 5,  col: C.rose,  tip: '显存不够时 offload 到这里，慢几十倍' },
  { name: 'SSD 硬盘',         size: '几十 TB',            bw: '≈ 10 GB/s 量级',  sz: 6,  col: '#8a90a6', tip: '存权重文件和 checkpoint' },
];

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  arch:   { name: 'GPU 架构', def: 'NVIDIA 每隔两年左右换一代芯片设计，用科学家的名字命名：Volta、Ampere、Hopper、Blackwell、Rubin。型号的首字母就是架构。', ch: 'gpu-family' },
  tensorcore: { name: 'Tensor Core', def: 'GPU 里专门做小块矩阵乘法的电路。每一代都让它支持更低的精度（FP16→FP8→FP4），同样的面积就能算得更多。', ch: 'gpu-family' },
  sram:   { name: 'SRAM / 片上缓存', def: '做在 GPU 芯片内部的小容量高速存储（共享内存、L1、L2）。比 HBM 快一个数量级，但全卡只有几十 MB。', ch: 'gpu-family' },
  nvl72:  { name: 'GB200 NVL72', def: '一个机柜里 72 张 Blackwell GPU 用 NVLink 全部直连，像一张巨大的卡，合计约 13.4 TB 显存。', ch: 'gpu-family' },
});

L.chapter('gpu-family', {
  learn: ['型号里的字母和数字', '一张卡看三个数', '精度越低算得越快', '显存里装了什么', '显存的层级', '从一台机器到一个机柜'],
  takeaway: '看一张卡，先看显存装不装得下，再看带宽决定生成速度，最后看算力决定训练速度——架构每换一代，这三个数一起往上跳。',
  steps: [
    {
      title: '读懂型号：字母是架构，数字是档位',
      body: `<p>NVIDIA 的数据中心卡，名字的首字母就是 ${Lab.term('arch', '架构')}，用科学家命名：V 是伏打，A 是安培，H 是霍珀，B 是布莱克威尔，下一代 R 是鲁宾。</p>
             <p>后面的数字是档位。<b>100</b> 是这一代的旗舰；<b>200</b> 是同一架构的升级版——H200 就是 H100 换上了更大、更快的显存。所以没有“A200”这张卡。</p>`,
      key: 'A800、H800、H20 是为出口中国做的特供版：A800、H800 限制了卡间互联，H20 显存更大但算力被大幅削减。',
      real: '游戏卡走另一条线：RTX 4090 是 Ada 架构，RTX 5090 是 Blackwell 架构，同代芯片，但显存小、没有 NVLink。',
    },
    {
      title: '一张卡，先看三个数',
      body: `<p><b>显存容量</b>决定装不装得下；<b>显存带宽</b>决定逐字生成多快（每个字都要把权重读一遍）；<b>算力</b>决定训练和读提示词多快。多卡合作时还要看第四个数：卡与卡之间的互联。</p>
             <p>切换右边的指标，看看从笔记本到 B300 差了多少。</p>`,
      key: '同一架构里，H200 和 H100 算力完全一样，只是显存从 80 GB 涨到 141 GB、带宽快了 43%——对推理大模型来说，这比算力更值钱。',
      real: '数字是厂商公布的稠密算力（不含稀疏加速）；M5 的算力 Apple 未公布，是估算值。',
      ui(el, S) {
        Lab.ui.seg(el, { options: METRICS.map(m => ({ value: m.v, label: m.label })), value: S.metric, onChange: v => { S.metric = v; } });
      },
    },
    {
      title: '每一代，都靠更低的精度变快',
      body: `<p>${Lab.term('tensorcore')} 是 GPU 里专做矩阵乘法的电路。数字用的位数越少，同样的电路一次能算的就越多：</p>
             <p>A100 最低到 BF16；H100 加上 <b>FP8</b>，算力翻倍；B200 再加上 <b>FP4</b>，又翻一倍。</p>`,
      key: `新一代的“快几倍”，很大一部分来自更低的精度。FP8 已经用来训练 DeepSeek-V3；FP4 目前主要用于推理。精度变低会损失什么，见第 ${Lab.byId['precision-loss'].n} 章。`,
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 'bf16', label: 'BF16' }, { value: 'fp8', label: 'FP8' }, { value: 'fp4', label: 'FP4' }], value: S.prec, onChange: v => { S.prec = v; } });
      },
    },
    {
      title: '显存里装了什么？要几张卡？',
      body: `<p>推理：显存里放<b>权重</b>，剩下的给 ${Lab.term('kvcache', 'KV cache')}——每个在线用户的对话都要占一块。这里按 ${USERS} 人同时在线、每人 8k 字上下文算。</p>
             <p>全参数训练：每个参数要 <b>16 字节</b>（权重、梯度、FP32 主权重、Adam 两个动量），再加激活值。切到同一张卡上，看要几张才装得下。</p>`,
      key: '训练同一个模型，要的显存约是推理的 8 倍以上。DeepSeek-V3 的 KV cache 特别小，因为它用 MLA 把 K、V 压缩了。',
      real: '多卡时假设权重和优化器状态平均切开（张量并行 / ZeRO-3）。每张卡只按 90% 可用算，留给框架和碎片。',
      ui(el, S) {
        S.ctl.model = Lab.ui.chips(el, { options: MODELS.map((m, i) => ({ value: i, label: m.name.replace('Llama 3.1 ', '').replace('DeepSeek-V3 671B', 'DeepSeek-V3') })), value: S.model, onChange: v => { S.model = v; S.syncUse(); } });
        Lab.ui.seg(el, { options: [{ value: 'inf16', label: '推理 BF16' }, { value: 'inf8', label: '推理 FP8' }, { value: 'train', label: '全参数训练' }], value: S.task, onChange: v => { S.task = v; S.syncUse(); } });
        Lab.ui.chips(el, { options: ['a100', 'h100', 'h200', 'b200', 'b300'].map(id => ({ value: id, label: byId[id].name.replace(' 80GB', '').replace(' SXM', '') })), value: S.card, onChange: v => { S.card = v; S.syncUse(); } });
        S.roUse = Lab.ui.readouts(el, [['tot', '一共需要'], ['n', '需要几张卡']]);
        S.syncUse();
      },
    },
    {
      title: '显存也分快慢：越近越快，越快越小',
      body: `<p>一张 H100 里，数据住在好几层存储里。离计算单元越近，速度越快、容量越小：寄存器和 ${Lab.term('sram', '片上缓存')} 只有几十 MB，HBM 有 80 GB，再往外是别的卡、CPU 内存、硬盘。</p>
             <p>GPU 算得再快，数据搬不过来也只能干等。很多优化都在做同一件事：<b>让数据在快的那一层多待一会儿</b>。</p>`,
      key: 'FlashAttention 把注意力切成小块，在片上缓存里一口气算完，不把中间结果写回 HBM，所以又快又省显存。',
      real: '“显存不够就放到内存里”（offload）能跑，但 PCIe 比 HBM 慢约 50 倍，训练会慢很多。',
      ui(el, S) {
        Lab.ui.chips(el, { options: LADDER.map((r, i) => ({ value: i, label: r.name.replace(' · NVLink', '').replace(' · PCIe', '').replace(' / L1', '') })), value: S.lvl, onChange: v => { S.lvl = v; } });
      },
    },
    {
      title: '从一台机器，到一个机柜',
      body: `<p>一台 H100 服务器插 <b>8 张卡</b>，用 NVLink 全部直连，合计 640 GB 显存。超出 8 张，就只能走慢得多的网络。</p>
             <p>Blackwell 把这堵墙推到了机柜：${Lab.term('nvl72')} 让 <b>72 张卡</b>全部用 NVLink 直连，合计约 13.4 TB 显存，像一张巨大的 GPU。</p>`,
      key: '能放进同一个 NVLink 域的显存越大，越大的模型就能只用快路通信。这是 Blackwell 最大的变化之一。',
      real: '下一章：卡装不下时，上万张卡怎么分工、怎么通信。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 'hgx', label: 'H100 · 8 卡服务器' }, { value: 'nvl', label: 'GB200 NVL72 机柜' }], value: S.rack, onChange: v => { S.rack = v; } });
      },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { metric: 'mem', prec: 'bf16', model: 1, task: 'inf16', card: 'h100', lvl: 3, rack: 'hgx', ctl: {}, d: {}, vis: [1, 0, 0, 0, 0, 0] };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 7) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));
    const gb = v => v >= 1000 ? `${(v / 1000).toFixed(2)} TB` : v >= 100 ? `${v.toFixed(0)} GB` : `${v.toFixed(v >= 10 ? 0 : 1)} GB`;

    const useCalc = () => {
      const m = MODELS[S.model], c = byId[S.card], segs = demand(m, S.task);
      const tot = segs.reduce((s, x) => s + x[1], 0), cap = c.mem * .9;
      return { m, c, segs, tot, cap, n: Math.max(1, Math.ceil(tot / cap)) };
    };
    S.syncUse = () => { if (!S.roUse) return; const u = useCalc(); S.roUse.set('tot', gb(u.tot)); S.roUse.set('n', `${u.n} 张 ${u.c.name.replace(' 80GB', '').replace(' SXM', '')}`, u.n > 8 ? 'bad' : ''); };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      const scenes = [drawArch, drawBars, drawPrec, drawUse, drawLadder, drawRack];
      scenes.forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      const caps = ['NVIDIA 数据中心 GPU 架构 · 约两年一代', '厂商公布的稠密算力 · M5 为估算', '稠密算力 · B300 FP4 为估算', S.task === 'train' ? '估算 · 只算装得下，没算训练速度' : `估算 · 推理按 ${USERS} 人 × 8k 上下文`, 'H100 · 带宽为量级', api.step === 5 && S.rack === 'nvl' ? 'GB200 NVL72 · 72 GPU + 36 Grace CPU' : 'HGX H100 · 8 GPU'];
      api.cap.textContent = caps[api.step] || '';
    };

    /* ---------- 0: architecture timeline ---------- */
    function drawArch(A, t, mob) {
      const n = ARCHS.length, top = A.y + (mob ? 6 : 30);
      const rowH = Math.min(mob ? 54 : 96, (A.h - 40) / n);
      ARCHS.forEach((a, i) => {
        const y = top + i * rowH, appear = L.clamp(S.vis[0] * 2.2 - i * .18, 0, 1);
        ctx.save(); ctx.globalAlpha *= appear;
        const lx = A.x + (mob ? 0 : 10), sz = mob ? 34 : 58;
        g.glow(ctx, lx + sz / 2, y + sz / 2, sz, a.col, .18 + .08 * Math.sin(t * 1.5 + i));
        box(lx, y, sz, sz, 12, L.rgba(a.col, .14), L.rgba(a.col, .6), 1.2);
        T(a.l, lx + sz / 2, y + sz / 2 + 1, { align: 'center', size: mob ? 20 : 34, font: 'serif', color: a.col, italic: true });
        const tx = lx + sz + (mob ? 10 : 22);
        T(a.name, tx, y + (mob ? 8 : 12), { size: mob ? 13 : 19, font: 'serif', color: C.fg });
        g.font(ctx, mob ? 13 : 19, 'serif'); const nw = ctx.measureText(a.name).width;
        T(`${a.year}`, tx + nw + 10, y + (mob ? 8 : 12), { size: mob ? 10 : 12, font: 'mono', color: C.fg3 });
        if (!mob) T(a.who, tx + nw + 56, y + 12, { size: 11.5, color: C.fg3 });
        T(a.cards, tx, y + (mob ? 26 : 38), { size: mob ? 11 : 13.5, font: 'mono', color: a.col });
        if (!mob) T(`新增：${a.add}`, tx, y + 60, { size: 12, color: C.fg2 });
        const mx = A.x + A.w;
        box(mx - (mob ? 74 : 110), y + (mob ? 2 : 6), mob ? 74 : 110, mob ? 20 : 26, 13, L.rgba(a.col, .1), L.rgba(a.col, .35));
        T(a.mem, mx - (mob ? 37 : 55), y + (mob ? 12 : 19), { align: 'center', size: mob ? 10 : 12, font: 'mono', color: C.fg2 });
        if (i < n - 1) g.line(ctx, lx + sz / 2, y + sz + 4, lx + sz / 2, y + rowH - 4, L.rgba(a.col, .3), 1, [3, 4]);
        ctx.restore();
      });
      if (!mob) T('型号 = 架构首字母 + 档位：100 旗舰，200 同代升级', A.x + A.w, A.y + 4, { align: 'right', size: 11.5, color: C.fg3 });
    }

    /* ---------- 1: three numbers bar chart ---------- */
    function drawBars(A, t, mob, dt) {
      const M = METRICS.find(m => m.v === S.metric);
      const vals = CARDS.map(c => M.get(c)), max = Math.max(...vals);
      const nameW = mob ? 70 : 128, top = A.y + (mob ? 26 : 50), rh = Math.min(42, (A.h - 70) / CARDS.length);
      T(`${M.label} · ${M.why}`, A.x, A.y + (mob ? 6 : 18), { size: mob ? 12 : 15, color: C.fg });
      CARDS.forEach((c, i) => {
        const y = top + i * rh, v = dmp(`b${c.id}`, vals[i] / max, dt);
        const bx = A.x + nameW, bw = (A.w - nameW - (mob ? 58 : 92)) * v;
        const col = c.id === 'm5' ? C.gold : c.arch.startsWith('Blackwell') ? C.violet : c.arch === 'Hopper' ? C.ice : c.arch === 'Ampere' ? C.mint : c.arch === 'CDNA 3' ? C.coral : C.fg3;
        T(c.name, A.x, y + rh / 2, { size: mob ? 10.5 : 13, color: C.fg2 });
        if (!mob) T(c.arch, A.x, y + rh / 2 + 13, { size: 9.5, color: C.fg4 });
        box(bx, y + rh * .2, A.w - nameW - (mob ? 58 : 92), rh * .6, 4, 'rgba(255,255,255,.03)');
        if (vals[i] > 0) {
          const gr = ctx.createLinearGradient(bx, 0, bx + bw, 0); gr.addColorStop(0, L.rgba(col, .35)); gr.addColorStop(1, L.rgba(col, .85));
          box(bx, y + rh * .2, Math.max(3, bw), rh * .6, 4, gr);
        }
        T(M.fmt(vals[i]) + (c.est && (S.metric === 'bf16') ? '*' : ''), bx + Math.max(3, bw) + 8, y + rh / 2, { size: mob ? 10 : 12, font: 'mono', color: vals[i] ? C.fg : C.fg4 });
      });
      const ly = top + CARDS.length * rh + 14;
      if (!mob && ly < A.y + A.h) {
        const sel = S.metric === 'mem' ? '显存类型：' + ['4090 GDDR6X', '5090 GDDR7', '数据中心卡 HBM（垂直堆叠，贴着芯片）'].join(' · ') : S.metric === 'link' ? '游戏卡和笔记本没有 NVLink，只能走 PCIe' : S.metric === 'bw' ? '同样 BF16 算力，H200 生成比 H100 快约 1.4 倍——全靠带宽' : 'H20 算力只有 H100 的 15%，但显存和带宽更大：适合推理，不适合训练';
        T(sel, A.x, ly, { size: 11.5, color: C.fg3 });
      }
    }

    /* ---------- 2: precision ---------- */
    function drawPrec(A, t, mob, dt) {
      const list = ['a100', 'h100', 'b200', 'b300'].map(id => byId[id]);
      const P = ['bf16', 'fp8', 'fp4'], PC = { bf16: C.ice, fp8: C.violet, fp4: C.pink };
      const max = 13500, top = A.y + (mob ? 40 : 84), bottom = A.y + A.h - (mob ? 40 : 60);
      const gw = (A.w - (mob ? 0 : 48)) / list.length, bw = Math.min(mob ? 16 : 34, gw / 4.2);
      const Y = v => bottom - Math.sqrt(v / max) * (bottom - top);   // 开方刻度，小的也看得见
      [300, 1000, 2500, 5000, 10000].forEach(v => { g.line(ctx, A.x, Y(v), A.x + A.w, Y(v), 'rgba(255,255,255,.05)', 1); if (!mob) T(v >= 1000 ? `${v / 1000}P` : `${v}T`, A.x + A.w, Y(v) - 7, { align: 'right', size: 10, font: 'mono', color: C.fg4 }); });
      list.forEach((c, i) => {
        const cx = A.x + gw * (i + .5);
        P.forEach((p, j) => {
          const v = c[p], x = cx + (j - 1) * (bw + 6) - bw / 2;
          const on = p === S.prec, h = dmp(`p${c.id}${p}`, v ? bottom - Y(v) : 0, dt);
          if (!v) { T('—', x + bw / 2, bottom - 10, { align: 'center', size: 11, color: C.fg4 }); return; }
          const gr = ctx.createLinearGradient(0, bottom - h, 0, bottom); gr.addColorStop(0, L.rgba(PC[p], on ? .95 : .4)); gr.addColorStop(1, L.rgba(PC[p], on ? .35 : .12));
          box(x, bottom - h, bw, h, 4, gr);
          if (on) { g.glow(ctx, x + bw / 2, bottom - h, bw * 1.6, PC[p], .35); T(v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 1 : 0)}P${c.est && p === 'fp4' ? '*' : ''}` : `${v}T`, x + bw / 2, bottom - h - 12, { align: 'center', size: mob ? 9.5 : 12, font: 'mono', color: C.fg }); }
        });
        T(c.name.replace(' 80GB', '').replace(' SXM', ''), cx, bottom + 18, { align: 'center', size: mob ? 11 : 14, font: 'mono', color: C.fg });
        if (!mob) T(c.arch, cx, bottom + 36, { align: 'center', size: 11, color: C.fg3 });
      });
      if (!mob) P.forEach((p, j) => { const x = A.x + j * 92; box(x, A.y + 6, 10, 10, 2, PC[p]); T(p.toUpperCase(), x + 16, A.y + 11, { size: 11.5, font: 'mono', color: p === S.prec ? C.fg : C.fg3 }); });
      if (!mob) T('每秒万亿次运算 · 开方刻度', A.x + A.w, A.y + 11, { align: 'right', size: 11, color: C.fg3 });
    }

    /* ---------- 3: what fills the memory ---------- */
    function drawUse(A, t, mob, dt) {
      const u = useCalc(), N = u.n, shownN = Math.min(N, mob ? 16 : 24);
      const cols = Math.min(shownN, mob ? 4 : 8), rows = Math.ceil(shownN / cols);
      const headH = mob ? 40 : 66, gap = mob ? 6 : 10;
      const cw = Math.min(mob ? 74 : 130, (A.w - gap * (cols - 1)) / cols);
      const ch = Math.min(mob ? 120 : 280, (A.h - headH - 40 - gap * (rows - 1)) / rows);
      const gx = A.x + (A.w - (cw * cols + gap * (cols - 1))) / 2, gy = A.y + headH;
      // header
      T(`${u.m.name} · ${S.task === 'train' ? '全参数训练' : S.task === 'inf8' ? '推理 FP8' : '推理 BF16'}`, A.x, A.y + 8, { size: mob ? 12 : 15, color: C.fg });
      T(`需要 ${gb(u.tot)}  →  ${N} 张 ${u.c.name.replace(' 80GB', '').replace(' SXM', '')}（每张 ${u.c.mem} GB）`, A.x, A.y + (mob ? 26 : 34), { size: mob ? 11 : 13, font: 'mono', color: N > 8 ? C.amber : C.mint });
      // per-card share: split each segment evenly over N cards
      const per = u.segs.map(([k, v]) => [k, v / N]);
      const order = ['w', 'grad', 'opt', 'kv', 'act'];
      for (let i = 0; i < shownN; i++) {
        const x = gx + (i % cols) * (cw + gap), y = gy + Math.floor(i / cols) * (ch + gap);
        const appear = L.clamp(S.vis[3] * 3 - i * .04, 0, 1);
        ctx.save(); ctx.globalAlpha *= appear;
        box(x, y, cw, ch, 8, 'rgba(255,255,255,.025)', 'rgba(255,255,255,.12)');
        ctx.save(); g.rrect(ctx, x, y, cw, ch, 8); ctx.clip();
        let acc = 0;
        order.forEach(k => {
          const s = per.find(p => p[0] === k); if (!s) return;
          const h = dmp(`u${k}`, s[1] / u.c.mem, dt) * ch; if (h < .3) return;
          const col = SEG[k][1]; ctx.fillStyle = L.rgba(col, .7); ctx.fillRect(x, y + ch - acc - h, cw, h);
          g.line(ctx, x, y + ch - acc - h, x + cw, y + ch - acc - h, 'rgba(5,6,11,.6)', 1);
          acc += h;
        });
        g.line(ctx, x, y + ch * .1, x + cw, y + ch * .1, 'rgba(255,255,255,.35)', 1, [3, 3]);
        ctx.restore();
        if (i === 0 && !mob) T(`${u.c.mem} GB`, x + cw / 2, y + ch + 12, { align: 'center', size: 10, font: 'mono', color: C.fg3 });
        ctx.restore();
      }
      if (N > shownN) T(`… 共 ${N} 张（只画 ${shownN} 张）`, A.x + A.w, gy - 12, { align: 'right', size: 11, color: C.fg3 });
      // legend
      const ly = gy + rows * (ch + gap) + (mob ? 14 : 26);
      let lx = A.x;
      order.filter(k => u.segs.some(s => s[0] === k)).forEach(k => {
        const s = u.segs.find(p => p[0] === k), label = `${SEG[k][0]} ${gb(s[1])}`;
        if (ly > A.y + A.h + 10) return;
        box(lx, ly - 5, 10, 10, 2, SEG[k][1]); T(label, lx + 16, ly, { size: mob ? 10 : 11.5, color: C.fg2 });
        g.font(ctx, mob ? 10 : 11.5); lx += ctx.measureText(label).width + 34;
      });
      if (!mob && ly + 22 < A.y + A.h + 20) T('虚线 = 90% 安全线：超过就容易爆显存', A.x, ly + 22, { size: 10.5, color: C.fg4 });
    }

    /* ---------- 4: memory ladder ---------- */
    function drawLadder(A, t, mob) {
      const n = LADDER.length, rh = Math.min(mob ? 30 : 56, (A.h - 30) / n), top = A.y + (mob ? 4 : 20);
      const cx = A.x + A.w * (mob ? .32 : .4), maxW = A.w * (mob ? .6 : .48);
      LADDER.forEach((r, i) => {
        const y = top + i * rh, w = maxW * (.22 + .78 * i / (n - 1)), on = i === S.lvl;
        const x = cx - w / 2 + (mob ? 0 : 0);
        if (on) g.glow(ctx, cx, y + rh / 2, w * .7, r.col, .25);
        box(x, y + 3, w, rh - 6, 6, L.rgba(r.col, on ? .32 : .12), L.rgba(r.col, on ? .9 : .35), on ? 1.5 : 1);
        T(r.name, cx, y + rh / 2, { align: 'center', size: mob ? 10.5 : 13, color: on ? C.fg : C.fg2, weight: on ? 500 : 400 });
        const rx = cx + maxW / 2 + (mob ? 8 : 26);
        T(r.bw, rx, y + rh / 2 - (mob ? 0 : 8), { size: mob ? 9.5 : 12.5, font: 'mono', color: on ? r.col : C.fg3 });
        if (!mob) T(r.size, rx, y + rh / 2 + 10, { size: 10.5, color: C.fg4 });
        // data packets flowing up toward the compute core
        if (i < n - 1) { const sp = 1.6 / (i + 1), v = (t * sp + i * .37) % 1; g.circle(ctx, cx + (i % 2 ? 6 : -6), y + rh + 3 - v * rh, 1.8, L.rgba(r.col, .8 * (1 - v))); }
      });
      // arrows
      if (!mob) {
        const ax = A.x + 6;
        g.arrow(ctx, ax, top + n * rh - 6, ax, top + 6, 'rgba(255,255,255,.25)', 1.2, 7);
        T('更快', ax + 10, top + 12, { size: 11, color: C.fg3 });
        T('更大、更便宜', ax + 10, top + n * rh - 12, { size: 11, color: C.fg3 });
      }
      const r = LADDER[S.lvl];
      T(r.tip, A.x + A.w * (mob ? 0 : .05), top + n * rh + (mob ? 10 : 18), { size: mob ? 11 : 13, color: r.col });
    }

    /* ---------- 5: HGX node vs NVL72 rack ---------- */
    function drawRack(A, t, mob, dt) {
      const nvl = S.rack === 'nvl', N = nvl ? 72 : 8;
      const cols = nvl ? (mob ? 9 : 12) : 4, rows = Math.ceil(N / cols);
      const areaH = A.h - (mob ? 70 : 110);
      const cs = Math.min((A.w - 40) / cols, areaH / rows) * (nvl ? .78 : .62);
      const gw = cols * cs * 1.25, gh = rows * cs * 1.25;
      const ox = A.x + (A.w - gw) / 2, oy = A.y + (mob ? 40 : 60) + (areaH - gh) / 2;
      const col = nvl ? C.violet : C.ice;
      // header
      T(nvl ? '72 张 B200 · 一个 NVLink 域' : '8 张 H100 · 一个 NVLink 域', A.x, A.y + 8, { size: mob ? 12.5 : 16, color: C.fg });
      T(nvl ? '合计 ≈ 13.4 TB 显存 · 每张卡 1.8 TB/s' : '合计 640 GB 显存 · 每张卡 900 GB/s', A.x, A.y + (mob ? 28 : 34), { size: mob ? 11 : 13, font: 'mono', color: col });
      // switch fabric
      const sx = ox - 10, sy = oy - 10, sw = gw + 20 - cs * .25, sh = gh + 20 - cs * .25;
      box(sx, sy, sw, sh, 14, L.rgba(col, .04), L.rgba(col, .25));
      const pts = [];
      for (let i = 0; i < N; i++) pts.push([ox + (i % cols) * cs * 1.25 + cs / 2, oy + Math.floor(i / cols) * cs * 1.25 + cs / 2]);
      // a few live all-to-all links
      const rr = L.rng(Math.floor(t * 3) + (nvl ? 99 : 0));
      for (let j = 0; j < (nvl ? 22 : 8); j++) {
        const a = pts[Math.floor(rr() * N)], b = pts[Math.floor(rr() * N)]; if (a === b) continue;
        const ph = (t * 3) % 1;
        ctx.globalAlpha *= .9; g.line(ctx, a[0], a[1], b[0], b[1], L.rgba(col, .12 + .25 * (1 - ph)), 1); ctx.globalAlpha /= .9;
      }
      pts.forEach(([x, y], i) => {
        const pulse = .5 + .5 * Math.sin(t * 2.4 + i * .7);
        box(x - cs / 2, y - cs / 2, cs, cs, Math.max(2, cs * .14), '#0c0f1a');
        box(x - cs / 2, y - cs / 2, cs, cs, Math.max(2, cs * .14), L.rgba(col, .16 + .12 * pulse), L.rgba(col, .65));
        if (!nvl) T(`GPU ${i}`, x, y - 6, { align: 'center', size: 11, font: 'mono', color: C.fg2 });
        if (!nvl) T('80 GB', x, y + 10, { align: 'center', size: 10, font: 'mono', color: C.fg3 });
      });
      // the wall
      const wy = sy + sh + (mob ? 18 : 30);
      if (wy < A.y + A.h + 10) T(nvl ? '72 张卡之外，才需要走网络' : '第 9 张卡开始，就要走慢约 18 倍的网络（InfiniBand）', A.x + A.w / 2, wy, { align: 'center', size: mob ? 10.5 : 12.5, color: nvl ? C.mint : C.amber });
    }

    return S;
  },
});
})();
