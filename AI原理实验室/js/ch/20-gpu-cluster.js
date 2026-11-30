/* 19 · 工程 · 训练集群 — one running example: training a 70B model on ~15T tokens with H100s */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const P = 70e9, D = 15e12, FLOP = 6 * P * D, PEAK = 989e12, MFU = .4;
const daysFor = n => FLOP / (n * PEAK * MFU) / 86400;
const fmtDays = d => d < 2 ? `${(d * 24).toFixed(0)} 小时` : d < 60 ? `${d.toFixed(d < 10 ? 1 : 0)} 天` : d < 730 ? `${(d / 30).toFixed(1)} 个月` : `${(d / 365).toFixed(1)} 年`;
const BW = [['芯片 ↔ HBM 显存', 3350, '3.35 TB/s', C.ice], ['卡 ↔ 卡 · NVLink', 900, '900 GB/s', C.violet], ['机器 ↔ 机器 · InfiniBand', 50, '≈ 50 GB/s', C.amber]];
const ZERO = [
  { v: 'ddp', label: 'DDP', sh: [0, 0, 0] },
  { v: 'z1', label: 'ZeRO-1', sh: [0, 0, 1] },
  { v: 'z2', label: 'ZeRO-2', sh: [0, 1, 1] },
  { v: 'z3', label: 'ZeRO-3 / FSDP', sh: [1, 1, 1] },
];
const NDP = 64; // readout assumes 64 data-parallel cards
const perCard = z => [2, 2, 12].reduce((s, b, i) => s + b * P / 1e9 / (z.sh[i] ? NDP : 1), 0);

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  hbm:      { name: 'HBM 显存', def: '贴在 GPU 芯片旁边、垂直堆叠的高带宽显存。H100 有 80 GB，每秒能搬 3.35 TB。', ch: 'gpu-cluster' },
  nvlink:   { name: 'NVLink', def: 'NVIDIA 卡与卡之间的高速直连。H100 每张卡 900 GB/s，比走网络快近 20 倍，但只连得到同一台机器里的卡。', ch: 'gpu-cluster' },
  mfu:      { name: '算力利用率 MFU', def: '实际用于训练的运算 ÷ 芯片理论峰值。大规模训练通常只有 35%–45%，其余时间在等数据、等通信。', ch: 'gpu-cluster' },
  dp:       { name: '数据并行', def: '每张卡放一份模型，各自吃不同的数据，再把梯度平均（All-Reduce）后同步更新。', ch: 'gpu-cluster' },
  fsdp:     { name: 'ZeRO / FSDP', def: '把优化器状态、梯度和权重切成 N 份分给 N 张卡，每张卡只存自己那份，用到时再临时收集。', ch: 'gpu-cluster' },
  tp:       { name: '张量并行', def: '把每一个大矩阵切成几条，分给几张卡同时算。通信非常频繁，只放在 NVLink 相连的同一台机器里。', ch: 'gpu-cluster' },
  pp:       { name: '流水线并行', def: '把模型的层分成几段放在不同机器上，数据像流水线一样逐段往下传。', ch: 'gpu-cluster' },
  ckpt:     { name: 'Checkpoint 存档', def: '训练中定期把权重和优化器状态完整存盘。出故障时退回最近的存档继续跑。', ch: 'gpu-cluster' },
});

L.chapter('gpu-cluster', {
  learn: ['一张 H100 和三级带宽', '为什么非要上集群', '数据并行与 ZeRO', '张量 / 流水线并行', '测试、存档与容错'],
  takeaway: '训练集群的一切设计，都在回答一个问题：怎么让最频繁的通信走最快的那条路。',
  steps: [
    {
      title: '一张 H100 里有什么',
      body: `<p>训练大模型的基本单位是一张 NVIDIA H100：132 个 SM（流式多处理器），每个里面有专做矩阵乘法的 Tensor Core，合起来每秒约 989 万亿次 BF16 运算。</p>
             <p>芯片旁边贴着 80 GB ${Lab.term('hbm')}。真正的瓶颈是“喂数据”：显存 3.35 TB/s，卡与卡之间 900 GB/s，机器与机器之间只有约 50 GB/s。</p>`,
      key: '带宽一级比一级窄。集群怎么分工，几乎都是为了让频繁的通信走快路。',
      real: '一台 H100 服务器插 8 张卡，用 NVSwitch 让任意两张卡都能全速互通；服务器之间用 InfiniBand 网络。',
    },
    {
      title: '70B 模型：一张卡连门都进不去',
      body: `<p>训练时每个参数要配梯度、主权重和 Adam 两份动量，约 16 字节（${Lab.term('vram', '显存那一章')}算过）。70B × 16 B ≈ <b>1.1 TB</b>，光状态就要 14 张卡。推理只放 BF16 权重，140 GB，2 张卡。</p>
             <p>算力更夸张：6 × 70B × 15T ≈ 6.3×10²⁴ 次运算。按 40% 的 ${Lab.term('mfu', '利用率')}，拖动看要多少张卡：</p>`,
      key: '上集群有两个原因：一张卡装不下，一张卡算不完。',
      real: 'Llama 3 70B 官方公布的训练用量约 640 万 H100·小时。',
      ui(el, S) {
        Lab.ui.slider(el, { label: 'H100 数量', min: 3, max: 14, step: 1, value: S.logN, fmt: v => (2 ** v).toLocaleString('en-US') + ' 张', onInput: v => { S.logN = v; S.syncN(); } });
        S.ro1 = Lab.ui.readouts(el, [['n', '服务器（8 卡/台）'], ['t', '训练时间（估算）']]);
        S.syncN();
      },
    },
    {
      title: '数据并行：同一份模型，各吃各的数据',
      body: `<p>${Lab.term('dp')}：每张卡一份完整模型，吃不同的一批数据，各自算出梯度。然后所有卡做一次 <b>All-Reduce</b>——把梯度加起来取平均，人人拿到同一个结果，同步更新。</p>
             <p>可 70B 一份就 1.1 TB。${Lab.term('fsdp')} 的办法：把优化器状态、梯度、权重切成 N 份，每张卡只存自己那份。</p>`,
      key: '数据并行解决“算不完”，ZeRO 解决“装不下”。代价是更多的通信。',
      ui(el, S) {
        Lab.ui.seg(el, { options: ZERO.map(z => ({ value: z.v, label: z.label })), value: S.zero, onChange: v => { S.zero = v; S.syncZ(); } });
        S.roZ = Lab.ui.readouts(el, [['m', `每张卡要存（${NDP} 卡）`], ['fit', '放得进 80 GB？']]);
        S.syncZ();
      },
    },
    {
      title: '把模型本身切开：张量并行与流水线并行',
      body: `<p><b>${Lab.term('tp')}</b>：把每个大矩阵竖切成 8 条，一台机器的 8 张卡各算一条。每层都要交换结果，只能靠 ${Lab.term('nvlink')}，所以不出机器。</p>
             <p><b>${Lab.term('pp')}</b>：把 80 层分成几段放在不同机器上。为了不让后面的卡干等，一批数据要切成很多微批次。</p>`,
      key: '最频繁的通信放机器内（张量），其次跨机器（流水线），最稀疏的放最外层（数据）。这就是 3D 并行。',
      real: 'MoE 模型还多一种专家并行：不同专家放在不同卡上，每个 token 被送去它要找的专家。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 'tp', label: '张量并行' }, { value: 'pp', label: '流水线并行' }, { value: '3d', label: '3D 组合' }], value: S.par, onChange: v => { S.par = v; } });
        Lab.ui.slider(el, { label: '流水线微批次数', min: 1, max: 16, step: 1, value: S.mb, fmt: v => v.toFixed(0), onInput: v => { S.mb = v; } });
      },
    },
    {
      title: '训练中的测试与容错',
      body: `<p>训练要跑几周，一直盯着两条线：<span style="color:#9fbaff">训练损失</span>，和模型从没见过的数据上的<span style="color:#6fe3f0">验证损失</span>。每次存档还要跑一遍评测集，看能力是不是真的在涨。</p>
             <p>每隔 N 步存一个 ${Lab.term('ckpt')}。上万张卡，几小时就可能坏一张；损失也可能突然飙升。办法都一样：退回最近的存档，换卡或跳过那批数据，接着跑。</p>`,
      key: '大规模训练的日常不只是算：监控、存档、评测、回滚、重启。',
      ui(el, S) {
        const r = Lab.ui.row(el);
        Lab.ui.button(r, { label: '注入硬件故障', primary: true, onClick: () => S.fail() });
        Lab.ui.button(r, { label: '制造 loss 尖峰', onClick: () => S.spike() });
      },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = {
      logN: 10, zero: 'ddp', par: 'tp', mb: 4,
      vis: [1, 0, 0, 0, 0], dN: 1024, dz: [0, 0, 0], dmem: 0, dpar: { tp: 1, pp: 0, '3d': 0 }, dmb: 4,
    };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const panel = (x, y, w, h, r = 14, a = .55) => { g.rrect(ctx, x, y, w, h, r); ctx.fillStyle = `rgba(12,14,24,${a})`; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.09)'; ctx.lineWidth = 1; ctx.stroke(); };

    S.syncN = () => {
      const n = 2 ** S.logN, d = daysFor(n);
      if (S.ro1) { S.ro1.set('n', (n / 8).toLocaleString('en-US') + ' 台'); S.ro1.set('t', fmtDays(d), d < 30 ? 'good' : d > 365 ? 'bad' : ''); }
    };
    S.syncZ = () => {
      if (!S.roZ) return; const z = ZERO.find(x => x.v === S.zero), m = perCard(z);
      S.roZ.set('m', `${m.toFixed(m < 100 ? 1 : 0)} GB`); S.roZ.set('fit', m <= 80 ? '可以' : `差 ${(m / 80).toFixed(1)} 倍`, m <= 80 ? 'good' : 'bad');
    };

    /* ---------- scene 0: inside an H100 ---------- */
    const smPhase = Array.from({ length: 132 }, (_, i) => [L.rng(i + 7)() * 6.28, .6 + L.rng(i + 99)() * 1.6]);
    const drawChip = (A, t, mob) => {
      const top = A.y, chipH = A.h * (mob ? .56 : .6);
      const side = Math.min(A.w * (mob ? .9 : .7), chipH - 30);
      const cx = A.x + A.w / 2, cy = top + chipH / 2;
      const px = cx - side / 2, py = cy - side * .42, pw = side, ph = side * .84;
      g.glow(ctx, cx, cy, side * .8, C.ice, .09);
      g.rrect(ctx, px, py, pw, ph, 16); ctx.fillStyle = 'rgba(16,19,32,.92)'; ctx.fill(); ctx.strokeStyle = 'rgba(159,186,255,.25)'; ctx.stroke();
      // HBM stacks: 3 per side
      const hw = pw * .13, dieW = pw * .56, dieX = cx - dieW / 2, dieY = py + ph * .1, dieH = ph * .8;
      for (let s = 0; s < 2; s++) for (let k = 0; k < 3; k++) {
        const hx = s ? dieX + dieW + pw * .035 : dieX - pw * .035 - hw, hy = dieY + k * (dieH / 3) + 4, hh = dieH / 3 - 8;
        g.rrect(ctx, hx, hy, hw, hh, 5); ctx.fillStyle = 'rgba(159,186,255,.13)'; ctx.fill(); ctx.strokeStyle = 'rgba(159,186,255,.4)'; ctx.stroke();
        for (let q = 1; q < 6; q++) g.line(ctx, hx + 3, hy + hh * q / 6, hx + hw - 3, hy + hh * q / 6, 'rgba(159,186,255,.22)', 1);
        // data flowing into die
        const u = (t * 1.6 + k * .3 + s * .5) % 1, fx = s ? hx - (hx - dieX - dieW) * u : hx + hw + (dieX - hx - hw) * u;
        g.circle(ctx, fx, hy + hh / 2, 1.6, L.rgba(C.ice, .9 * (1 - u)));
      }
      // die with SM grid 12 x 11 = 132
      g.rrect(ctx, dieX, dieY, dieW, dieH, 8); ctx.fillStyle = 'rgba(8,10,18,.95)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.stroke();
      const cols = 12, rows = 11, gp = 2, cw = (dieW - 12 - gp * (cols - 1)) / cols, ch = (dieH - 12 - gp * (rows - 1)) / rows;
      for (let i = 0; i < 132; i++) {
        const c = i % cols, r = (i / cols) | 0, [ph0, sp] = smPhase[i];
        const lv = .18 + .82 * Math.max(0, Math.sin(t * sp * 2 + ph0)) ** 3;
        const x = dieX + 6 + c * (cw + gp), y = dieY + 6 + r * (ch + gp);
        ctx.fillStyle = L.rgba(C.ice, .12 + .5 * lv); ctx.fillRect(x, y, cw, ch);
      }
      T('H100', cx, py - 14, { align: 'center', size: mob ? 12 : 14, font: 'mono', color: C.fg, weight: 500 });
      if (!mob) {
        T('132 个 SM · 每个含 4 个 Tensor Core', dieX + dieW / 2, py + ph + 18, { align: 'center', size: 12, color: C.fg2 });
        T('HBM3', dieX - pw * .035 - hw / 2, py + ph + 18, { align: 'center', size: 11, font: 'mono', color: C.ice });
        T('80 GB', dieX + dieW + pw * .035 + hw / 2, py + ph + 18, { align: 'center', size: 11, font: 'mono', color: C.ice });
        // callout: one SM enlarged
        const sx = px + pw + 22, sy = py + 8, sw = Math.min(150, A.x + A.w - sx - 4);
        if (sw > 100) {
          const tx = dieX + dieW - 6 - cw / 2, ty = dieY + 6 + ch / 2;
          g.line(ctx, tx, ty, sx, sy + 20, 'rgba(255,255,255,.25)', 1, [3, 3]);
          panel(sx, sy, sw, 104, 10);
          T('一个 SM', sx + 10, sy + 14, { size: 11, color: C.fg3 });
          const tw = (sw - 30) / 2;
          for (let q = 0; q < 4; q++) {
            const qx = sx + 10 + (q % 2) * (tw + 10), qy = sy + 28 + ((q / 2) | 0) * 36;
            g.rrect(ctx, qx, qy, tw, 28, 5); ctx.fillStyle = L.rgba(C.violet, .18 + .3 * Math.max(0, Math.sin(t * 3 + q))); ctx.fill();
            T('Tensor', qx + tw / 2, qy + 14, { align: 'center', size: 10, font: 'mono', color: C.fg2 });
          }
        }
      }
      // bandwidth bars
      const by = top + chipH + (mob ? 6 : 18), bh = A.y + A.h - by, rowH = Math.min(mob ? 40 : 56, bh / 3.2);
      const lx = A.x, bx = A.x + (mob ? 0 : 170), bw = A.x + A.w - bx - (mob ? 70 : 90);
      if (!mob) T('数据通道有多宽（每张卡）', lx, by, { size: 12, color: C.fg3 });
      BW.forEach(([name, v, txt, col], i) => {
        const y = by + (mob ? 4 : 22) + i * rowH + (mob ? 14 : 0);
        const w = Math.max(3, bw * v / 3350);
        if (mob) T(name, lx, y - 12, { size: 11, color: C.fg2 }); else T(name, lx, y + 7, { size: 12.5, color: C.fg2 });
        g.rrect(ctx, bx, y, bw, 14, 7); ctx.fillStyle = 'rgba(255,255,255,.04)'; ctx.fill();
        g.rrect(ctx, bx, y, w, 14, 7); ctx.fillStyle = L.rgba(col, .35); ctx.fill();
        ctx.save(); g.rrect(ctx, bx, y, w, 14, 7); ctx.clip();
        const n = Math.max(2, Math.round(w / 14)), sp = v / 3350 * 1.2 + .05;
        for (let k = 0; k < n; k++) { const u = (k / n + t * sp) % 1; g.circle(ctx, bx + u * w, y + 7, 2, L.rgba(col, .95)); }
        ctx.restore();
        T(txt, bx + bw + 10, y + 7, { size: mob ? 11 : 12.5, font: 'mono', color: col });
      });
    };

    /* ---------- scene 1: memory + time ---------- */
    const drawWhy = (A, t, mob, dt) => {
      const n = 2 ** S.logN; S.dN = L.damp(S.dN, n, 6, dt);
      const lw = A.w * (mob ? .4 : .36), top = A.y + 26, bot = A.y + A.h - 44, H = bot - top;
      const MAX = 1450, Y = gb => bot - gb / MAX * H;
      // 80GB card lines
      for (let k = 1; k * 80 <= MAX; k++) g.line(ctx, A.x, Y(k * 80), A.x + lw, Y(k * 80), 'rgba(255,255,255,.05)', 1);
      T(mob ? '每格 = 1 张卡' : '每格 = 一张 H100（80 GB）', A.x, bot + 36, { size: 11, color: C.fg3 });
      const colW = lw * .32;
      const bars = [
        { x: A.x + lw * .12, label: '训练', segs: [[2, C.ice, '权重'], [2, C.violet, '梯度'], [12, C.pink, '主权重 + Adam']], extra: 170, cards: '≥ 14 张' },
        { x: A.x + lw * .58, label: '推理', segs: [[2, C.ice, '权重']], extra: 20, cards: '2 张' },
      ];
      bars.forEach((b, bi) => {
        let y = bot;
        b.segs.forEach(([bytes, col, nm]) => {
          const hgt = bytes * 70 / MAX * H; g.rrect(ctx, b.x, y - hgt, colW, hgt, 3); ctx.fillStyle = L.rgba(col, .5); ctx.fill();
          if (!mob && hgt > 22) T(nm, b.x + colW + 6, y - hgt / 2, { size: 11, color: C.fg3 });
          y -= hgt;
        });
        const eh = b.extra / MAX * H; ctx.save(); ctx.setLineDash([3, 3]); g.rrect(ctx, b.x, y - eh, colW, eh, 3); ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.stroke(); ctx.restore();
        if (bi === 0 && !mob) T('激活值（示意）', b.x + colW + 6, y - eh / 2, { size: 11, color: C.fg3 });
        T(b.cards, b.x + colW / 2, y - eh - 14, { align: 'center', size: mob ? 12 : 14, font: 'mono', color: bi ? C.mint : C.red, weight: 500 });
        T(b.label, b.x + colW / 2, bot + 16, { align: 'center', size: 12.5, color: C.fg2 });
      });
      T(mob ? '1.1 TB' : '70B × 16 B ≈ 1.1 TB', bars[0].x + colW / 2, Y(1120) + 16, { align: 'center', size: 11, font: 'mono', color: C.fg });
      // right: cluster field
      const rx = A.x + lw + (mob ? 14 : 48), rw = A.x + A.w - rx, fy = A.y + 10, fh = (A.h) * (mob ? .52 : .6);
      const COLS = mob ? 32 : 64, ROWS = mob ? 64 : 32, cell = Math.min(rw / COLS, fh / ROWS), gw = cell * COLS, gh = cell * ROWS;
      const gx = rx + (rw - gw) / 2, gy = fy + (fh - gh) / 2;
      const lit = S.dN / 8;
      for (let i = 0; i < 2048; i++) {
        const c = i % COLS, r = (i / COLS) | 0;
        const on = i < lit, edge = on && i > lit - 8;
        ctx.fillStyle = on ? L.rgba(C.ice, edge ? .95 : .55 + .25 * Math.sin(t * 2 + i * .37) ** 2) : 'rgba(255,255,255,.05)';
        ctx.fillRect(gx + c * cell + .5, gy + r * cell + .5, Math.max(1, cell - 1), Math.max(1, cell - 1));
      }
      T(`${Math.round(S.dN).toLocaleString('en-US')} 张 H100${mob ? '' : '（每个小方块 = 一台 8 卡服务器）'}`, gx, gy - 12, { size: 11.5, color: C.fg3 });
      // time
      const d = daysFor(S.dN), ty = gy + gh + (mob ? 30 : 48);
      T('≈ ' + fmtDays(d), rx + rw / 2, ty, { align: 'center', size: mob ? 26 : 40, font: 'serif', color: d < 30 ? C.mint : d > 365 ? C.red : C.fg, italic: false });
      T(mob ? '训练时长 · 40% 利用率' : '跑完 15T token 的训练时间（40% 利用率）', rx + rw / 2, ty + (mob ? 22 : 32), { align: 'center', size: 11.5, color: C.fg3 });
      // log timeline 1 day … 10 years
      const tlY = ty + (mob ? 44 : 64), tlx = rx + 6, tlw = rw - 12;
      if (tlY < A.y + A.h + 10) {
        const X = dd => tlx + L.clamp(Math.log10(dd) / Math.log10(3650), 0, 1) * tlw;
        g.line(ctx, tlx, tlY, tlx + tlw, tlY, 'rgba(255,255,255,.18)', 1);
        [[1, '1 天'], [7, '1 周'], [30, '1 月'], [365, '1 年'], [3650, '10 年']].forEach(([dd, s]) => { g.line(ctx, X(dd), tlY - 4, X(dd), tlY + 4, 'rgba(255,255,255,.3)', 1); T(s, X(dd), tlY + 14, { align: 'center', size: 10.5, color: C.fg3 }); });
        g.glow(ctx, X(d), tlY, 16, C.ice, .5); g.circle(ctx, X(d), tlY, 4, C.fg);
      }
    };

    /* ---------- scene 2: data parallel + ZeRO ---------- */
    const dataCols = [C.amber, C.rose, C.mint, C.cyan];
    const drawDP = (A, t, mob, dt) => {
      const z = ZERO.find(x => x.v === S.zero);
      z.sh.forEach((v, i) => { S.dz[i] = L.damp(S.dz[i], v, 5, dt); });
      const N = 4, gap = mob ? 10 : 22, bw = (A.w - gap * (N - 1)) / N, by = A.y + A.h * .2, bh = A.h * (mob ? .5 : .46);
      const cyc = (t % 3.4) / 3.4, ph = cyc < .42 ? 0 : cyc < .8 ? 1 : 2;
      const phaseTxt = ['① 各算各的：不同数据 → 不同梯度', '② All-Reduce：梯度求平均，环形传递', '③ 同步更新：每份模型保持一致'][ph];
      T(phaseTxt, A.x, A.y + 6, { size: mob ? 11.5 : 13, color: C.fg });
      const segs = [[2, C.ice, '权重'], [2, C.violet, '梯度'], [12, C.pink, '优化器状态']];
      for (let i = 0; i < N; i++) {
        const x = A.x + i * (bw + gap);
        // data chips dropping
        if (ph === 0) for (let k = 0; k < 3; k++) {
          const u = L.clamp(cyc / .42 * 1.3 - k * .15, 0, 1), y = A.y + 26 + (by - A.y - 34) * L.ease.inOut(u);
          if (u > 0 && u < 1) { g.rrect(ctx, x + bw / 2 - 12 + (k - 1) * 9, y, 18, 10, 3); ctx.fillStyle = L.rgba(dataCols[i], .85); ctx.fill(); }
        }
        const pulse = ph === 0 ? .25 + .2 * Math.sin(t * 9 + i) : ph === 2 ? .5 * (1 - (cyc - .8) / .2) : 0;
        g.rrect(ctx, x, by, bw, bh, 12); ctx.fillStyle = 'rgba(14,16,28,.85)'; ctx.fill();
        ctx.strokeStyle = L.rgba(ph === 2 ? C.mint : C.ice, .25 + pulse); ctx.lineWidth = 1.2; ctx.stroke(); ctx.lineWidth = 1;
        T(`GPU ${i + 1}`, x + bw / 2, by + 14, { align: 'center', size: 11, font: 'mono', color: C.fg2 });
        T('数据', x + bw / 2, by - 10, { align: 'center', size: 10.5, color: L.rgba(dataCols[i], .9) });
        // memory stack: each seg drawn as N slices; sharded → only own slice is solid
        const ix = x + 8, iw = bw - 16, iy0 = by + 28, ih = bh - 36;
        let y = iy0 + ih;
        segs.forEach(([b, col, nm], si) => {
          const hgt = ih * b / 16; y -= hgt; const s = S.dz[si];
          for (let k = 0; k < N; k++) {
            const sx = ix + iw * k / N, sw = iw / N - 1, own = k === i;
            const a = own ? .7 : .62 * (1 - s) + .06 * s;
            ctx.fillStyle = L.rgba(col, a); ctx.fillRect(sx, y + 1, sw, hgt - 2);
            if (!own && s > .5) { ctx.strokeStyle = L.rgba(col, .25); ctx.setLineDash([2, 3]); ctx.strokeRect(sx + .5, y + 1.5, sw - 1, hgt - 3); ctx.setLineDash([]); }
          }
          if (i === 0 && !mob && hgt > 18) T(nm, ix + 4, y + 10, { size: 10, color: 'rgba(5,6,11,.85)', weight: 500 });
        });
      }
      // ring all-reduce arrows
      const ry = by + bh + (mob ? 22 : 34);
      const xs = Array.from({ length: N }, (_, i) => A.x + i * (bw + gap) + bw / 2);
      ctx.strokeStyle = L.rgba(C.violet, ph === 1 ? .55 : .18); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(xs[0], by + bh); ctx.lineTo(xs[0], ry); ctx.lineTo(xs[N - 1], ry); ctx.lineTo(xs[N - 1], by + bh); ctx.stroke();
      for (let i = 1; i < N - 1; i++) g.line(ctx, xs[i], by + bh, xs[i], ry, L.rgba(C.violet, ph === 1 ? .55 : .18), 1.2);
      ctx.lineWidth = 1;
      if (ph === 1) {
        const u = (cyc - .42) / .38;
        for (let k = 0; k < 10; k++) { const v = (u * 2 + k / 10) % 1, x = xs[0] + (xs[N - 1] - xs[0]) * v; g.glow(ctx, x, ry, 8, C.violet, .5); g.circle(ctx, x, ry, 2, C.fg); }
      }
      T(S.dz[2] > .5 ? (S.dz[0] > .5 ? '权重也切开：用到哪层，临时 All-Gather 借来' : '每张卡只存 1/N 的优化器状态') : '每张卡存一整份', A.x + A.w / 2, ry + 18, { align: 'center', size: 11.5, color: C.fg3 });
      // per-card gauge (64 cards)
      const m = perCard(z); S.dmem = L.damp(S.dmem, m, 6, dt);
      const gy = ry + (mob ? 42 : 54), gx = A.x + (mob ? 0 : A.w * .15), gw = A.w * (mob ? 1 : .7), MAXG = 320;
      if (gy < A.y + A.h + 20) {
        const w = Math.min(1, S.dmem / MAXG) * gw;
        g.rrect(ctx, gx, gy, gw, 10, 5); ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fill();
        g.rrect(ctx, gx, gy, Math.max(4, w), 10, 5); ctx.fillStyle = L.rgba(S.dmem <= 80 ? C.mint : C.red, .7); ctx.fill();
        const x80 = gx + 80 / MAXG * gw; g.line(ctx, x80, gy - 6, x80, gy + 16, C.fg, 1.2);
        T('80 GB', x80, gy + 26, { align: 'center', size: 10.5, font: 'mono', color: C.fg2 });
        T(`每卡 ${S.dmem.toFixed(S.dmem < 100 ? 1 : 0)} GB${S.dmem > MAXG ? ' →' : ''}`, gx, gy - 10, { size: 11, font: 'mono', color: S.dmem <= 80 ? C.mint : C.red });
        T(`${NDP} 卡数据并行时`, gx + gw, gy - 10, { align: 'right', size: 10.5, color: C.fg3 });
      }
    };

    /* ---------- scene 3: tensor / pipeline / 3D ---------- */
    const gpuCols = [C.ice, C.violet, C.pink, C.rose, C.amber, C.gold, C.mint, C.cyan];
    const drawTP = (A0, t, mob) => {
      const A = { ...A0, y: A0.y + Math.max(0, (A0.h - (mob ? 330 : 450)) / 2) };
      const u = L.ease.inOut(L.clamp(((t * .35) % 1) * 1.6, 0, 1));
      const mw = Math.min(A.w * .55, 300), mh = Math.min(A.h * .3, 170), mx = A.x + (A.w - mw) / 2, my = A.y + 24;
      T('一层里的一个大矩阵 W（8192 × 28672）', A.x + A.w / 2, A.y + 6, { align: 'center', size: mob ? 11 : 12.5, color: C.fg2 });
      const nodeY = my + mh + (mob ? 50 : 80), gw = (A.w - 7 * (mob ? 5 : 10)) / 8, gh = mob ? 40 : 56;
      for (let k = 0; k < 8; k++) {
        const sw = mw / 8, sx0 = mx + k * sw, gx = A.x + k * (gw + (mob ? 5 : 10));
        const x = L.lerp(sx0, gx + (gw - sw * .6) / 2, u), y = L.lerp(my, nodeY + 6, u), w = L.lerp(sw - 1, sw * .6, u), h = L.lerp(mh, gh - 12, u);
        ctx.fillStyle = L.rgba(gpuCols[k], .55); ctx.fillRect(x, y, w, h);
        for (let r = 1; r < 6; r++) g.line(ctx, x, y + h * r / 6, x + w, y + h * r / 6, 'rgba(5,6,11,.35)', 1);
        g.rrect(ctx, gx, nodeY, gw, gh, 8); ctx.strokeStyle = L.rgba(gpuCols[k], .55); ctx.stroke();
        T(`GPU${k + 1}`, gx + gw / 2, nodeY + gh + 12, { align: 'center', size: mob ? 9.5 : 10.5, font: 'mono', color: C.fg3 });
      }
      // NVSwitch
      const swY = nodeY + gh + (mob ? 30 : 40);
      g.rrect(ctx, A.x, swY, A.w, 18, 9); ctx.fillStyle = L.rgba(C.violet, .16); ctx.fill(); ctx.strokeStyle = L.rgba(C.violet, .45); ctx.stroke();
      T('NVSwitch · 每卡 900 GB/s', A.x + A.w / 2, swY + 9, { align: 'center', size: 10.5, font: 'mono', color: C.fg });
      for (let k = 0; k < 8; k++) {
        const cx = A.x + k * (gw + (mob ? 5 : 10)) + gw / 2; g.line(ctx, cx, nodeY + gh + 20, cx, swY, L.rgba(C.violet, .35), 1);
        if (u > .98) { const v = (t * 2.2 + k * .13) % 1; g.circle(ctx, cx, L.lerp(nodeY + gh + 20, swY, k % 2 ? v : 1 - v), 2, C.fg); }
      }
      const fy = swY + (mob ? 34 : 46);
      if (fy < A.y + A.h + 10) T('每算一层，8 张卡要交换两次结果 → 只能在同一台机器里', A.x + A.w / 2, fy, { align: 'center', size: mob ? 10.5 : 12, color: C.fg3 });
    };
    const drawPP = (A0, t, mob, dt) => {
      const A = { ...A0, y: A0.y + Math.max(0, (A0.h - (mob ? 280 : 400)) / 2) };
      S.dmb = L.damp(S.dmb, S.mb, 8, dt);
      const p = 4, m = S.mb, slots = 2 * (m + p - 1);
      const lx = mob ? 52 : 120, gx = A.x + lx, gw = A.w - lx, top = A.y + 34, rowH = Math.min(mob ? 40 : 64, (A.h * .62) / p), cw = gw / slots;
      T('时间 →', A.x + A.w, A.y + 8, { align: 'right', size: 11, color: C.fg3 });
      T(mob ? '机器 = 一段层' : '每台机器负责 20 层', A.x, A.y + 8, { size: 11, color: C.fg3 });
      const cur = (t * slots / 5) % (slots + 3);
      for (let s = 0; s < p; s++) {
        const y = top + s * rowH;
        T(mob ? `机器${s + 1}` : `机器 ${s + 1} · 层 ${s * 20 + 1}–${s * 20 + 20}`, A.x, y + rowH / 2, { size: mob ? 10.5 : 11.5, color: C.fg2 });
        for (let k = 0; k < slots; k++) {
          const f = k - s, b = k - (m + p - 1) - (p - 1 - s);
          const x = gx + k * cw + 1, w = cw - 2, h = rowH - 8;
          let col = null, txt = '';
          if (f >= 0 && f < m) { col = C.ice; txt = String(f + 1); } else if (b >= 0 && b < m) { col = C.violet; txt = String(b + 1); }
          const on = k < cur;
          if (col) { ctx.fillStyle = L.rgba(col, on ? .62 : .1); ctx.fillRect(x, y + 4, w, h); if (cw > 15 && on) T(txt, x + w / 2, y + 4 + h / 2, { align: 'center', size: 10, font: 'mono', color: 'rgba(5,6,11,.85)' }); }
          else { ctx.fillStyle = on ? 'rgba(255,122,122,.08)' : 'rgba(255,255,255,.025)'; ctx.fillRect(x, y + 4, w, h); }
        }
      }
      const cx = gx + Math.min(cur, slots) * cw; g.line(ctx, cx, top - 6, cx, top + p * rowH + 2, 'rgba(255,255,255,.5)', 1);
      const bubble = (p - 1) / (m + p - 1);
      const ly = top + p * rowH + (mob ? 22 : 34);
      const leg = [[C.ice, '前向'], [C.violet, '反向'], ['rgba(255,122,122,.5)', '空等（气泡）']];
      leg.forEach(([c, s], i) => { const x = A.x + i * (mob ? 80 : 110); ctx.fillStyle = c.startsWith('#') ? L.rgba(c, .62) : c; ctx.fillRect(x, ly - 5, 10, 10); T(s, x + 16, ly, { size: 11, color: C.fg2 }); });
      T(`微批次 ${m} 个 → 气泡占 ${(bubble * 100).toFixed(0)}%`, A.x + A.w, ly + (mob ? 24 : 0), { align: 'right', size: mob ? 12 : 13, font: 'mono', color: bubble > .3 ? C.red : C.mint });
    };
    const draw3D = (A0, t, mob) => {
      const A = { ...A0, y: A0.y + Math.max(0, (A0.h - (mob ? 300 : 430)) / 2) };
      const p = 4, dpShow = mob ? 4 : 6;
      T('TP 8（机器内）× PP 4（跨机器）× DP 32（复制）= 1,024 张 H100', A.x + A.w / 2, A.y + 6, { align: 'center', size: mob ? 10.5 : 12.5, color: C.fg });
      const top = A.y + 40, lx = mob ? 0 : 60, gx = A.x + lx, gw = A.w - lx - (mob ? 0 : 20), colW = gw / (dpShow + .8), rowH = Math.min((A.h - 110) / p, mob ? 54 : 84);
      const nW = colW * .78, nH = rowH * .66;
      for (let s = 0; s < p; s++) {
        if (!mob) T(`PP ${s + 1}`, A.x, top + s * rowH + nH / 2, { size: 11, font: 'mono', color: C.amber });
        for (let r = 0; r <= dpShow; r++) {
          const x = gx + r * colW + (r === dpShow ? colW * .1 : 0), y = top + s * rowH;
          if (r === dpShow) { T('…', x + 10, y + nH / 2, { size: 16, color: C.fg3 }); continue; }
          const pulse = (Math.floor(t * .8) % p) === s;
          g.rrect(ctx, x, y, nW, nH, 6); ctx.fillStyle = pulse ? 'rgba(143,240,184,.08)' : 'rgba(14,16,28,.8)'; ctx.fill(); ctx.strokeStyle = pulse ? L.rgba(C.mint, .5) : 'rgba(255,255,255,.12)'; ctx.stroke();
          const cw = (nW - 10) / 4, chh = (nH - 10) / 2;
          for (let k = 0; k < 8; k++) { ctx.fillStyle = L.rgba(gpuCols[k], .55); ctx.fillRect(x + 5 + (k % 4) * cw + .5, y + 5 + ((k / 4) | 0) * chh + .5, cw - 1.5, chh - 1.5); }
          if (s < p - 1) { const ax = x + nW / 2; g.line(ctx, ax, y + nH, ax, y + rowH, L.rgba(C.amber, .45), 1); const v = (t * .9 + r * .2) % 1; g.circle(ctx, ax, y + nH + (rowH - nH) * v, 1.8, C.amber); }
        }
      }
      const by = top + p * rowH + (mob ? 4 : 10);
      if (by < A.y + A.h) {
        T(mob ? '方块 = 8 卡机器 · 竖 = 流水线 · 横 = 数据并行' : '每个方块 = 一台 8 卡机器（张量并行）· 竖着传 = 流水线 · 横着复制 = 数据并行（绿框：同一段在所有副本间同步梯度）', A.x + A.w / 2, by, { align: 'center', size: mob ? 10 : 11.5, color: C.fg3 });
      }
    };
    const drawPar = (A, t, mob, dt) => {
      ['tp', 'pp', '3d'].forEach(k => { S.dpar[k] = L.damp(S.dpar[k], S.par === k ? 1 : 0, 7, dt); });
      const a = ctx.globalAlpha;
      if (S.dpar.tp > .01) { ctx.globalAlpha = a * S.dpar.tp; drawTP(A, t, mob); }
      if (S.dpar.pp > .01) { ctx.globalAlpha = a * S.dpar.pp; drawPP(A, t, mob, dt); }
      if (S.dpar['3d'] > .01) { ctx.globalAlpha = a * S.dpar['3d']; draw3D(A, t, mob); }
      ctx.globalAlpha = a;
    };

    /* ---------- scene 4: monitoring, eval, checkpoints, failures ---------- */
    const MAXS = 10000, CK = 1000, RATE = 850;
    const lossAt = s => 1.85 + 2.6 * Math.exp(-s / 900) + .55 * Math.exp(-s / 5200);
    const nrnd = L.rng(5);
    const R = { s: 0, pts: [], val: [], ck: [0], lost: null, lostA: 0, state: 'run', timer: 0, spike: null, bad: -1, fixed: -1, fixA: 0, log: [] };
    const say = s => { R.log.unshift({ s, a: 0 }); R.log.length = Math.min(R.log.length, 3); };
    const rollback = why => {
      const c = R.ck[R.ck.length - 1];
      R.lost = R.pts.filter(p => p[0] >= c); R.lostA = 1;
      R.pts = R.pts.filter(p => p[0] < c); R.val = R.val.filter(p => p[0] < c); R.s = c; R.spike = null;
      say(`${why} → 回滚到第 ${c.toLocaleString('en-US')} 步的存档`);
    };
    S.fail = () => { if (R.state !== 'run') return; R.bad = (nrnd() * 64) | 0; R.state = 'down'; R.timer = 1.1; say(`第 ${R.s.toFixed(0)} 步 · GPU #${R.bad + 1} 故障，训练中断`); };
    S.spike = () => { if (R.state !== 'run' || R.spike) return; R.spike = { s0: R.s }; };
    const reset = () => { R.s = 0; R.pts = []; R.val = []; R.ck = [0]; R.lost = null; R.spike = null; R.log = []; };
    const simulate = dt => {
      R.lostA = Math.max(0, R.lostA - dt * .7); R.fixA = Math.max(0, R.fixA - dt * .6);
      R.log.forEach(l => { l.a = Math.min(1, l.a + dt * 3); });
      if (R.state === 'down') { R.timer -= dt; if (R.timer <= 0) { R.fixed = R.bad; R.fixA = 1; R.bad = -1; rollback('换上备用卡'); R.state = 'restore'; R.timer = .9; } return; }
      if (R.state === 'restore') { R.timer -= dt; if (R.timer <= 0) R.state = 'run'; return; }
      if (R.state === 'hold') { R.timer -= dt; if (R.timer <= 0) { reset(); R.state = 'run'; } return; }
      const s1 = R.s + RATE * dt;
      for (let s = R.s; s < s1; s += 10) {
        let l = lossAt(s) + (nrnd() - .5) * .16 * (0.5 + Math.exp(-s / 3000));
        if (R.spike) { const k = (s - R.spike.s0) / 380; l += 2.4 * Math.max(0, k) ** 2; if (k > 1) { R.s = s; rollback('检测到 loss 尖峰，跳过那批数据'); return; } }
        R.pts.push([s, l]);
        if (Math.floor(s / 500) !== Math.floor((s + 10) / 500) && !(R.val.length && R.val[R.val.length - 1][0] > s - 100)) R.val.push([s + 10, lossAt(s + 10) + .07 + Math.max(0, (s - 7000) / 3000) * .05]);
        if (Math.floor(s / CK) !== Math.floor((s + 10) / CK)) {
          const c = Math.floor((s + 10) / CK) * CK; if (R.ck.includes(c)) continue; R.ck.push(c);
          say(`第 ${c.toLocaleString('en-US')} 步 · 存档 · 评测得分 ${(30 + 42 * (1 - Math.exp(-c / 3800))).toFixed(1)}（示意）`);
        }
      }
      R.s = s1;
      if (R.s >= MAXS) { R.state = 'hold'; R.timer = 3; say('训练完成 → 拿最终存档做全面评测，再进入后训练'); }
    };
    const drawOps = (A, t, mob, dt) => {
      if (api.step === 4) simulate(dt);
      const lx = mob ? 30 : 44, ch = A.h * (mob ? .58 : .56);
      const V = L.view({ x: A.x + lx, y: A.y + 20, w: A.w - lx - 8, h: ch - 40 }, 0, MAXS, 1.6, 5.4);
      g.axes(ctx, V, { xt: [0, 5000, 10000], yt: [2, 3, 4, 5], grid: true, fmtx: v => v ? v / 1000 + 'k' : '0', yl: '损失', xl: '训练步数' });
      // checkpoints
      R.ck.forEach(c => { const x = V.X(c); ctx.save(); ctx.translate(x, V.y + V.h); ctx.rotate(Math.PI / 4); ctx.fillStyle = L.rgba(C.gold, .9); ctx.fillRect(-3.5, -3.5, 7, 7); ctx.restore(); g.line(ctx, x, V.y, x, V.y + V.h, 'rgba(255,211,110,.07)', 1); });
      const path = (pts, col, lw) => { if (pts.length < 2) return; ctx.beginPath(); pts.forEach(([s, l], i) => { const x = V.X(s), y = V.Y(L.clamp(l, 1.6, 5.4)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(); ctx.lineWidth = 1; };
      if (R.lost && R.lostA > 0) path(R.lost, L.rgba(C.red, .8 * R.lostA), 1.2);
      path(R.pts, L.rgba(C.ice, .85), 1.2);
      R.val.forEach(([s, l]) => g.circle(ctx, V.X(s), V.Y(l), 3.5, C.cyan, 'rgba(5,6,11,.9)', 1.5));
      if (R.pts.length) { const [s, l] = R.pts[R.pts.length - 1]; g.glow(ctx, V.X(s), V.Y(L.clamp(l, 1.6, 5.4)), 14, C.ice, .6); }
      const lg = [[C.ice, '训练损失'], [C.cyan, '验证损失'], [C.gold, '存档']];
      if (!mob) lg.forEach(([c, s], i) => { const x = V.x + V.w - 250 + i * 86; g.circle(ctx, x, V.y - 14, 3.5, c); T(s, x + 8, V.y - 14, { size: 11, color: C.fg2 }); });
      // cluster strip 64 GPUs
      const sy = A.y + ch + (mob ? 22 : 36), cols = mob ? 32 : 64, cs = Math.min(14, (A.w - 4) / cols);
      T(R.state === 'down' ? '训练中断' : R.state === 'restore' ? '从存档恢复…' : R.state === 'hold' ? '训练完成' : '运行中', A.x, sy, { size: 11.5, color: R.state === 'run' ? C.mint : R.state === 'down' ? C.red : C.gold });
      for (let i = 0; i < 64; i++) {
        const c = i % cols, r = (i / cols) | 0, x = A.x + c * cs, y = sy + 14 + r * cs;
        let col = L.rgba(C.ice, R.state === 'down' ? .15 : .35 + .25 * Math.sin(t * 5 + i) ** 2);
        if (i === R.bad) col = L.rgba(C.red, .6 + .4 * Math.sin(t * 14) ** 2);
        if (i === R.fixed && R.fixA > 0) col = L.rgba(C.mint, .4 + .6 * R.fixA);
        ctx.fillStyle = col; ctx.fillRect(x + .5, y + .5, cs - 2, cs - 2);
      }
      // event log
      const ly = sy + 14 + Math.ceil(64 / cols) * cs + (mob ? 14 : 22);
      R.log.forEach((l, i) => { if (ly + i * 18 < A.y + A.h + 24) T(l.s, A.x, ly + i * 18, { size: mob ? 10.5 : 12, color: i ? C.fg3 : C.fg2, alpha: l.a * (1 - i * .25) }); });
    };

    const scenes = [drawChip, drawWhy, drawDP, drawPar, drawOps];
    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      scenes.forEach((f, i) => {
        S.vis[i] = L.damp(S.vis[i], api.step === i ? 1 : 0, 6, dt);
        if (S.vis[i] < .01) return;
        ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1;
      });
      api.cap.textContent = ['NVIDIA H100 SXM · 80 GB', `70B · 15T token · ${(2 ** S.logN).toLocaleString('en-US')} 张 H100（估算）`, '数据并行 · 示意 4 张卡', '3D 并行 · 示意', '训练监控 · 示意'][api.step] || '';
    };
    S.step = i => { if (i === 4 && R.state === 'down') { R.state = 'run'; R.bad = -1; } };
    return S;
  },
});
})();
