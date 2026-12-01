/* 实战 · 显存与算力 — one calculator carried through every step: a stacked memory tower vs the M5 line */
(() => {
const MODELS = [
  { id: '0.6b', name: 'Qwen3-0.6B',    short: '0.6B',     P: 0.596, act: 0.596, L: 28, d: 1024, kv: 115, V: 151936 },
  { id: '1.7b', name: 'Qwen3-1.7B',    short: '1.7B',     P: 1.72,  act: 1.72,  L: 28, d: 2048, kv: 115, V: 151936 },
  { id: '8b',   name: 'Qwen3-8B',      short: '8B',       P: 8.19,  act: 8.19,  L: 36, d: 4096, kv: 147, V: 151936 },
  { id: '14b',  name: 'Qwen3-14B',     short: '14B',      P: 14.8,  act: 14.8,  L: 40, d: 5120, kv: 164, V: 151936 },
  { id: '30b',  name: 'Qwen3-30B-A3B', short: '30B-A3B',  P: 30.5,  act: 3.35,  L: 48, d: 2048, kv: 98,  V: 151936, moe: true },
  { id: '32b',  name: 'Qwen3-32B',     short: '32B',      P: 32.8,  act: 32.8,  L: 64, d: 5120, kv: 262, V: 151936 },
  { id: '70b',  name: 'Llama 3.1 70B', short: '70B',      P: 70.6,  act: 70.6,  L: 80, d: 8192, kv: 328, V: 128256 },
];
const TASKS = [
  { v: 'inf4',  label: '推理 4-bit' },
  { v: 'inf16', label: '推理 BF16' },
  { v: 'qlora', label: 'QLoRA', train: true, coef: 4, slow: 1.25 },
  { v: 'lora',  label: 'LoRA',  train: true, coef: 4, slow: 1 },
  { v: 'full',  label: '全参数', train: true, coef: 6, slow: 1 },
];
const PREC = [
  { v: 'fp32', label: 'FP32', b: 4, bits: 32, use: '训练时的主权重、优化器状态' },
  { v: 'bf16', label: 'BF16', b: 2, bits: 16, use: '训练和推理的主流精度' },
  { v: 'fp8',  label: 'FP8',  b: 1, bits: 8,  use: 'DeepSeek-V3/V4 训练；8-bit 推理' },
  { v: 'q4',   label: '4-bit', b: 0.5625, bits: 4.5, use: '笔记本上跑模型、QLoRA（每组还要存缩放系数）' },
];
const SEGS = [
  ['w',   '#9fbaff'], ['g', '#b79bff'], ['m32', '#ff8fd0'], ['am', '#f4b86f'], ['av', '#ffd36e'],
  ['lora', '#ff9474'], ['kv', '#8ff0b8'], ['act', '#6fe3f0'], ['fw', '#8a90a6'],
];
const SEGCOL = Object.fromEntries(SEGS);
const USABLE = 22.4, TOTAL_MEM = 32, BW = 153, PEAK = 24; // GB, GB, GB/s, TFLOPS (估算)

const kvGB = (m, ctx) => m.kv * 1024 * ctx / 1e9;
const trainAct = m => (1024 * m.L * 2 * m.d + 1024 * m.V * 4) / 1e9; // seq 1024, batch 1, 激活重算
function breakdown(m, task) {
  const P = m.P;
  switch (task) {
    case 'inf4':  return [['w', '4-bit 权重', P * .5625], ['kv', 'KV cache · 4096 字', kvGB(m, 4096)], ['act', '中间结果', .4], ['fw', '框架开销', 1]];
    case 'inf16': return [['w', 'BF16 权重', P * 2], ['kv', 'KV cache · 4096 字', kvGB(m, 4096)], ['act', '中间结果', .4], ['fw', '框架开销', 1]];
    case 'qlora': return [['w', '冻结权重 · 4-bit', P * .5625], ['lora', 'LoRA + 优化器', P * .032], ['act', '激活值 · 重算', trainAct(m)], ['fw', '框架开销', 1]];
    case 'lora':  return [['w', '冻结权重 · BF16', P * 2], ['lora', 'LoRA + 优化器', P * .032], ['act', '激活值 · 重算', trainAct(m)], ['fw', '框架开销', 1]];
    default:      return [['w', 'BF16 权重', P * 2], ['g', 'BF16 梯度', P * 2], ['m32', 'FP32 主权重', P * 4], ['am', 'Adam 一阶 m', P * 4], ['av', 'Adam 二阶 v', P * 4], ['act', '激活值 · 重算', trainAct(m)], ['fw', '框架开销', 1]];
  }
}
const total = (m, task) => breakdown(m, task).reduce((s, x) => s + x[2], 0);
const gbFmt = v => v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
const cnNum = n => n >= 1e8 ? `${+(n / 1e8).toPrecision(3)} 亿` : `${+(n / 1e4).toPrecision(3)} 万`;
const timeFmt = s => s < 90 ? `${s.toFixed(0)} 秒` : s < 5400 ? `${(s / 60).toFixed(0)} 分钟` : s < 86400 * 2 ? `${(s / 3600).toFixed(1)} 小时` : s < 86400 * 60 ? `${(s / 86400).toFixed(1)} 天` : s < 86400 * 730 ? `${(s / 86400 / 30).toFixed(1)} 个月` : `${(s / 86400 / 365).toFixed(1)} 年`;
const decodeRate = (m, bytes) => BW * .7 / (m.act * bytes + kvGB(m, 2048)); // 字/秒（估算）
const fitCol = gb => gb <= USABLE ? Lab.C.mint : gb <= TOTAL_MEM ? Lab.C.amber : Lab.C.red;

Lab.chapter('compute', {
  learn: ['一个参数几个字节', '训练为什么贵 8 倍', '6ND 估时间', '生成速度看带宽'],
  takeaway: '能不能跑看显存，训练多久看算力，生成多快看带宽——三个数，决定一台机器能做什么。',
  steps: [
    {
      title: '一个参数，占几个字节？',
      body: `<p>模型文件里装的就是几十亿个 ${Lab.term('param')}。每个数用多少位来存，叫“精度”。</p>
             <p>同一个 Qwen3-8B：FP32 要 33 GB，BF16 是 16 GB，${Lab.term('quant', '量化')}成 4-bit 只要 4.6 GB——这就是笔记本能跑大模型的秘密。</p>`,
      key: `显存 ≈ 参数量 × 每个参数的字节数。推理时，权重要一次性全部搬进内存。各种精度的来龙去脉见第 ${Lab.byId.precision.n} 章。`,
      ui(el, S) {
        S.ctl.model.push(Lab.ui.chips(el, { options: MODELS.map((m, i) => ({ value: i, label: m.short })), value: S.model, onChange: v => S.setModel(v) }));
        Lab.ui.seg(el, { options: PREC.map(p => ({ value: p.v, label: p.label })), value: S.prec, onChange: v => { S.prec = v; } });
      },
    },
    {
      title: '训练，为什么比推理贵这么多？',
      body: `<p>推理只要放下权重。全参数训练，每个参数还要配上梯度、一份 FP32 主权重、Adam 的两个动量——加起来 <b>16 字节</b>。</p>
             <p>再加上反向传播要用的激活值。右边的塔一旦越过 <span class="hl">22.4 GB</span> 那条线，就是 M5 装不下了。</p>
             ${Lab.formula('2+2+4+4+4=16')}
             <p style="margin-top:6px;font-size:13px;color:var(--fg3)">权重 · 梯度 · FP32 主权重 · Adam m · Adam v（字节/参数）</p>`,
      key: `${Lab.term('lora')} 冻结原模型、只训练很小的适配矩阵，梯度和优化器几乎为 0；QLoRA 再把原模型压成 4-bit。`,
      real: 'macOS 默认只让 GPU 用约 70% 的统一内存：32 GB × 70% ≈ 22.4 GB。',
      ui(el, S) {
        S.ctl.task.push(Lab.ui.chips(el, { options: TASKS.map(t => ({ value: t.v, label: t.label })), value: S.task, onChange: v => S.setTask(v) }));
        S.ctl.model.push(Lab.ui.chips(el, { options: MODELS.map((m, i) => ({ value: i, label: m.short })), value: S.model, onChange: v => S.setModel(v) }));
      },
    },
    {
      title: '要训练多久？算一下 6ND',
      body: `<p>每个参数遇到每个 token：前向一次乘加 = 2 次运算，反向约再 4 次。总计算量 ≈ <b>6 × 参数 N × token 数 D</b>。</p>
             ${Lab.formula('\\text{时间}=\\dfrac{6ND}{\\text{峰值算力}\\times \\text{MFU}}')}
             <p>MFU 是实际利用率，永远到不了 100%。LoRA 不算权重梯度，系数约 4；开激活重算再多 1/3。</p>`,
      key: 'M5 的峰值约 24 TFLOPS（估算，Apple 未公布）。大厂的 MFU 大约 33%。',
      ui(el, S) {
        S.ctl.task.push(Lab.ui.chips(el, { options: TASKS.filter(t => t.train).map(t => ({ value: t.v, label: t.label })), value: S.task, onChange: v => S.setTask(v) }));
        S.ctl.model.push(Lab.ui.chips(el, { options: MODELS.map((m, i) => ({ value: i, label: m.short })), value: S.model, onChange: v => S.setModel(v) }));
        Lab.ui.slider(el, { label: '训练 token 数 D', min: 6, max: 10, step: .1, value: S.logD, fmt: v => cnNum(Math.pow(10, v)), onInput: v => { S.logD = v; } });
        Lab.ui.slider(el, { label: '算力利用率 MFU', min: .1, max: .6, step: .01, value: S.mfu, fmt: v => (v * 100).toFixed(0) + '%', onInput: v => { S.mfu = v; } });
      },
    },
    {
      title: '生成速度，看的是带宽',
      body: `<p>每生成一个字，都要把<b>全部权重从内存读一遍</b>。所以速度上限 ≈ 内存带宽 ÷ 每个字要读的字节数。</p>
             <p>M5 的带宽是 153 GB/s。看右边：30B-A3B 有 30B 的知识，却跑得比 8B 还快——它是 MoE，每个字只读激活的 3.35B。</p>`,
      key: '读提示词（prefill）看算力，逐字生成（decode）看带宽。',
      real: 'Apple 实测 M5 比 M4：首字快约 4 倍（靠算力），生成只快约 25%（靠带宽）。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 'inf4', label: '4-bit' }, { value: 'inf16', label: 'BF16' }], value: S.inf, onChange: v => { S.inf = v; } });
        S.ctl.model.push(Lab.ui.chips(el, { options: MODELS.map((m, i) => ({ value: i, label: m.short })), value: S.model, onChange: v => S.setModel(v) }));
      },
    },
    {
      title: '你的 M5，能做什么？',
      body: `<p>把所有模型 × 所有任务放进一张表：<span style="color:#8ff0b8">绿色</span>装得下，<span style="color:#f4b86f">琥珀</span>要调高内存上限才勉强，<span style="color:#ff7a7a">红色</span>放不下。</p>
             <p>结论很清楚：推理到 30B（4-bit），QLoRA 到 8B，全参数只到 1B 以内。从零训练，适合 1 亿参数以内的小模型。</p>`,
      key: '决定能不能跑的，不是“什么模型”，而是：内存装不装得下、算力够不够快、代码有没有绑死 CUDA。',
    },
  ],

  setup(api) {
    const { ctx } = api, C = Lab.C, g = Lab.g;
    const S = {
      model: 2, task: 'full', prec: 'bf16', inf: 'inf4', logD: 7, mfu: .35,
      ctl: { model: [], task: [] },
      dh: Object.fromEntries(SEGS.map(([k]) => [k, 0])), dmax: 34, dview: 0, dtot: 0, dmark: 0,
      tokAcc: 0, toks: 0,
    };
    S.setModel = v => { S.model = v; S.ctl.model.forEach(c => c.set(v)); };
    S.setTask = v => { S.task = v; S.ctl.task.forEach(c => c.set(v)); };
    let stripes = null;
    const stripePattern = () => {
      if (stripes) return stripes;
      const o = document.createElement('canvas'); o.width = o.height = 10; const c = o.getContext('2d');
      c.strokeStyle = 'rgba(255,122,122,.55)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-2, 12); c.lineTo(12, -2); c.stroke();
      return (stripes = ctx.createPattern(o, 'repeat'));
    };

    const shownTask = () => api.step === 0 ? null : api.step === 3 ? S.inf : S.task;
    const currentSegs = m => {
      const t = shownTask();
      if (!t) { const p = PREC.find(x => x.v === S.prec); return [['w', `${p.label} 权重`, m.P * p.b]]; }
      return breakdown(m, t);
    };

    S.frame = (dt, t) => {
      const A = api.area, step = api.step, m = MODELS[S.model];
      const segs = currentSegs(m);
      const tot = segs.reduce((s, x) => s + x[2], 0);
      const target = Object.fromEntries(segs.map(x => [x[0], x[2]]));
      SEGS.forEach(([k]) => { S.dh[k] = Lab.damp(S.dh[k], target[k] || 0, 7, dt); });
      S.dtot = Lab.damp(S.dtot, tot, 7, dt);
      S.dmax = Lab.damp(S.dmax, Math.max(TOTAL_MEM * 1.12, tot * 1.12), 4, dt);
      S.dview = Lab.damp(S.dview, step === 4 ? 1 : 0, 5, dt);

      const v = Lab.ease.inOut(Lab.clamp(S.dview, 0, 1));
      if (v < .99) { ctx.globalAlpha = 1 - v; drawTower(A, m, segs, t, dt); ctx.globalAlpha = 1; }
      if (v > .01) { ctx.globalAlpha = v; drawMatrix(A, t); ctx.globalAlpha = 1; }

      const tk = shownTask();
      api.cap.textContent = tk ? `${m.name} · ${TASKS.find(x => x.v === tk).label} · ${gbFmt(tot)} GB（估算）` : `${m.name} · ${m.P}B 参数`;
    };

    function layout(A) {
      const compact = api.mobile;
      const tx = A.x + (compact ? 4 : 10);
      const tw = compact ? 46 : Lab.clamp(A.w * .13, 64, 118);
      const labX = tx + tw + 16;
      let px = tx + tw + (compact ? 24 : 230), pw = A.x + A.w - px;
      let showLabels = true, showPanel = true;
      if (compact || pw < 280) {
        px = tx + tw + 26; pw = A.x + A.w - px;
        if (api.step === 1) showPanel = false; else showLabels = false;
      }
      return { tx, tw, labX, px, pw, showLabels, showPanel, compact };
    }

    function drawTower(A, m, segs, t, dt) {
      const Lo = layout(A), step = api.step;
      const top = A.y + 64, bot = A.y + A.h - 24, H = bot - top;
      const Y = gb => bot - gb / S.dmax * H;
      const { tx, tw } = Lo;

      // header: total & verdict
      const fits = S.dtot <= USABLE, col = fitCol(S.dtot);
      g.text(ctx, gbFmt(S.dtot) + ' GB', tx, A.y + 14, { size: Lo.compact ? 20 : 28, font: 'mono', weight: 500, color: C.fg });
      const verdict = step === 0 ? `${m.name} 的权重` : fits ? '装得下 ✓' : S.dtot <= TOTAL_MEM ? '很紧：要调高 GPU 内存上限' : `放不下 · 超出 ${gbFmt(S.dtot - USABLE)} GB`;
      g.text(ctx, verdict, tx, A.y + 42, { size: 12.5, color: step === 0 ? C.fg3 : col });

      // memory lines
      const yU = Y(USABLE), yT = Y(TOTAL_MEM);
      const lx = Lo.showPanel ? (Lo.showLabels ? Lo.px - 24 : tx + tw + 8) : A.x + A.w;
      const narrow = lx - tx < 150;
      g.line(ctx, tx - 6, yT, lx, yT, 'rgba(255,255,255,.12)', 1);
      g.line(ctx, tx - 6, yU, lx, yU, Lab.rgba(api.A, .7), 1.2, [5, 5]);
      g.text(ctx, narrow ? '22.4' : 'M5 可用 ≈ 22.4 GB', narrow ? tx + tw / 2 : lx, yU - 9, { align: narrow ? 'center' : 'right', size: narrow ? 10 : 11.5, font: narrow ? 'mono' : 'sans', color: api.A });
      if (yU - yT > 22) g.text(ctx, narrow ? '32' : '统一内存 32 GB', narrow ? tx + tw / 2 : lx, yT - 9, { align: narrow ? 'center' : 'right', size: narrow ? 10 : 11.5, font: narrow ? 'mono' : 'sans', color: C.fg3 });

      // tower body
      g.rrect(ctx, tx, top, tw, H, 10); ctx.fillStyle = 'rgba(255,255,255,.025)'; ctx.fill(); ctx.strokeStyle = C.hair; ctx.lineWidth = 1; ctx.stroke();
      ctx.save(); g.rrect(ctx, tx, top, tw, H, 10); ctx.clip();
      let acc = 0; const labels = [];
      SEGS.forEach(([k, c]) => {
        const h = S.dh[k]; if (h < 1e-3) return;
        const y1 = Y(acc), y2 = Y(acc + h);
        const gr = ctx.createLinearGradient(tx, 0, tx + tw, 0);
        gr.addColorStop(0, Lab.rgba(c, .78)); gr.addColorStop(1, Lab.rgba(c, .48));
        ctx.fillStyle = gr; ctx.fillRect(tx, y2, tw, y1 - y2);
        if (y1 - y2 > 2) g.line(ctx, tx, y2, tx + tw, y2, 'rgba(5,6,11,.7)', 1.5);
        const sg = segs.find(s => s[0] === k);
        if (sg && (y1 - y2) > .5) labels.push({ y: (y1 + y2) / 2, k, c, name: sg[1], gb: h });
        acc += h;
      });
      // overflow hatch
      if (S.dtot > USABLE && step > 0) {
        ctx.fillStyle = stripePattern(); ctx.fillRect(tx, Y(S.dtot), tw, yU - Y(S.dtot));
      }
      // shimmer
      const sy = top + ((t * .35) % 1) * H;
      const sh = ctx.createLinearGradient(0, sy - 40, 0, sy + 40); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(.5, 'rgba(255,255,255,.06)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sh; ctx.fillRect(tx, sy - 40, tw, 80);
      ctx.restore();
      if (S.dtot > USABLE && step > 0) { g.glow(ctx, tx + tw / 2, Y(S.dtot), tw * 1.3, C.red, .25); }
      g.line(ctx, tx - 4, Y(S.dtot), tx + tw + 4, Y(S.dtot), step > 0 ? col : C.fg, 2);

      // labels with simple collision avoidance
      if (Lo.showLabels) {
        labels.sort((a, b) => b.y - a.y);
        const gap = Lo.compact ? 15 : 19; let lastY = 1e9;
        labels.forEach(L => { L.ly = Math.min(L.y, lastY - gap); lastY = L.ly; });
        labels.forEach(L => {
          const x0 = tx + tw + 3, x1 = Lo.labX + 6;
          ctx.globalAlpha *= 1; g.line(ctx, x0, L.y, x1 - 4, L.ly, Lab.rgba(L.c, .5), 1);
          g.circle(ctx, x0, L.y, 2, L.c);
          g.text(ctx, L.name, x1, L.ly, { size: Lo.compact ? 10.5 : 12, color: C.fg2 });
          g.font(ctx, Lo.compact ? 10.5 : 12); const w = ctx.measureText(L.name).width;
          g.text(ctx, gbFmt(L.gb) + ' GB', x1 + w + 8, L.ly, { size: Lo.compact ? 10.5 : 11.5, font: 'mono', color: L.c });
        });
      }

      if (!Lo.showPanel) return;
      const P = { x: Lo.px, y: A.y + 64, w: Lo.pw, h: A.h - 88 };
      if (step === 0) panelPrecision(P, m);
      else if (step === 1) panelBytes(P, m);
      else if (step === 2) panelTime(P, m);
      else panelDecode(P, m, dt);
    }

    function panelPrecision(P, m) {
      const rowH = Math.min(70, P.h / 4.6);
      g.text(ctx, '一个参数 = 多少个比特格子', P.x, P.y, { size: 12, color: C.fg3 });
      PREC.forEach((p, i) => {
        const y = P.y + 30 + i * rowH, on = p.v === S.prec;
        const cell = Math.min(9, (P.w - 10) / 33);
        g.text(ctx, p.label, P.x, y + 8, { size: 14, font: 'mono', weight: 500, color: on ? C.fg : C.fg3 });
        g.text(ctx, `${gbFmt(m.P * p.b)} GB`, P.x + P.w, y + 8, { size: 13, font: 'mono', align: 'right', color: on ? api.A : C.fg3 });
        const n = Math.ceil(p.bits);
        for (let b = 0; b < n; b++) {
          const x = P.x + b * (cell + 1), frac = Math.min(1, p.bits - b);
          ctx.fillStyle = on ? Lab.rgba(api.A, .85) : 'rgba(255,255,255,.16)';
          ctx.fillRect(x, y + 22, (cell) * frac, cell * 1.6);
        }
        if (!api.mobile && P.w > 330) g.text(ctx, p.use, P.x, y + 22 + cell * 1.6 + 12, { size: 11, color: C.fg4 });
      });
    }

    function panelBytes(P, m) {
      const task = S.task;
      const plan = task === 'full' ? [['w', 2], ['g', 2], ['m32', 4], ['am', 4], ['av', 4]]
        : task === 'lora' ? [['w', 2]] : task === 'qlora' ? [['w', .5625]] : task === 'inf16' ? [['w', 2]] : [['w', .5625]];
      const bytes = plan.reduce((s, x) => s + x[1], 0);
      g.text(ctx, '每个参数要存的字节', P.x, P.y, { size: 12, color: C.fg3 });
      const cell = Math.min(24, (P.w - 20) / 8.6);
      let i = 0;
      plan.forEach(([k, n]) => {
        for (let b = 0; b < Math.ceil(n); b++) {
          const col = i % 8, row = Math.floor(i / 8);
          const x = P.x + col * (cell + 4), y = P.y + 24 + row * (cell + 4);
          g.rrect(ctx, x, y, cell * Math.min(1, n - b), cell, 4); ctx.fillStyle = Lab.rgba(SEGCOL[k], .8); ctx.fill();
          i++;
        }
      });
      const rows = Math.max(1, Math.ceil(i / 8));
      const by = P.y + 24 + rows * (cell + 4) + 22;
      g.text(ctx, `${bytes % 1 ? bytes.toFixed(2) : bytes} 字节`, P.x, by, { size: 26, font: 'mono', weight: 500, color: C.fg });
      g.text(ctx, `× ${m.P} B 参数 = ${gbFmt(bytes * m.P)} GB`, P.x, by + 30, { size: 13, font: 'mono', color: C.fg2 });
      const note = task === 'full' ? '还没算激活值和框架开销' : (task === 'lora' || task === 'qlora') ? `只训练约 0.2% 的参数：LoRA 部分 ≈ ${gbFmt(m.P * .032)} GB` : '推理：只要权重 + KV cache';
      g.text(ctx, note, P.x, by + 56, { size: 12, color: C.fg3 });
      // legend
      const legend = task === 'full' ? [['w', 'BF16 权重 2'], ['g', 'BF16 梯度 2'], ['m32', 'FP32 主权重 4'], ['am', 'Adam m 4'], ['av', 'Adam v 4']] : [];
      legend.forEach(([k, s], j) => {
        const y = by + 86 + j * 20; if (y > P.y + P.h) return;
        ctx.fillStyle = SEGCOL[k]; ctx.fillRect(P.x, y - 5, 10, 10);
        g.text(ctx, s, P.x + 18, y, { size: 12, color: C.fg2 });
      });
    }

    function panelTime(P, m) {
      const T = TASKS.find(x => x.v === S.task);
      if (!T.train) { g.text(ctx, '推理没有训练时间——选 QLoRA / LoRA / 全参数', P.x, P.y + 10, { size: 13, color: C.fg3 }); return; }
      const D = Math.pow(10, S.logD);
      const flops = T.coef * m.act * 1e9 * D * (4 / 3) * T.slow;
      const secs = flops / (PEAK * 1e12 * S.mfu);
      const fs = api.mobile ? 11.5 : 13;
      g.text(ctx, `${T.coef} × N × D × 4/3（重算）${T.slow > 1 ? ' × 1.25（4-bit 反量化）' : ''}`, P.x, P.y, { size: fs - 1, color: C.fg3 });
      g.text(ctx, `${T.coef} × ${m.act}B × ${cnNum(D)}`, P.x, P.y + 28, { size: fs + 2, font: 'mono', color: C.fg2 });
      g.text(ctx, `= ${flops.toExponential(2).replace('e+', '×10^')} FLOPs`, P.x, P.y + 54, { size: fs + 2, font: 'mono', color: C.fg2 });
      g.text(ctx, `÷ (24 TFLOPS × ${(S.mfu * 100).toFixed(0)}%)`, P.x, P.y + 80, { size: fs + 2, font: 'mono', color: C.fg2 });
      g.text(ctx, '≈ ' + timeFmt(secs), P.x, P.y + 126, { size: api.mobile ? 26 : 38, font: 'mono', weight: 500, color: api.A });
      if (total(m, S.task) > USABLE) g.text(ctx, '（但这个任务在 M5 上放不下）', P.x, P.y + 162, { size: 12, color: C.red });
      // log timeline
      const ly = Math.min(P.y + P.h - 30, P.y + 230), lx0 = P.x, lx1 = P.x + P.w - 10;
      const ticks = [[60, '1分'], [3600, '1时'], [86400, '1天'], [604800, '1周'], [2.6e6, '1月'], [3.15e7, '1年']];
      const lmin = Math.log10(10), lmax = Math.log10(3.15e8);
      const X = s => lx0 + (Math.log10(Lab.clamp(s, 10, 3.15e8)) - lmin) / (lmax - lmin) * (lx1 - lx0);
      const gr = ctx.createLinearGradient(lx0, 0, lx1, 0);
      gr.addColorStop(0, Lab.rgba(C.mint, .6)); gr.addColorStop(.5, Lab.rgba(C.amber, .6)); gr.addColorStop(1, Lab.rgba(C.red, .6));
      ctx.fillStyle = gr; g.rrect(ctx, lx0, ly - 2, lx1 - lx0, 4, 2); ctx.fill();
      ticks.forEach(([s, l]) => { const x = X(s); g.line(ctx, x, ly - 7, x, ly + 7, C.fg4, 1); g.text(ctx, l, x, ly + 20, { size: 11, align: 'center', color: C.fg3 }); });
      S.dmark = S.dmark ? Lab.damp(S.dmark, Math.log10(Math.max(10, secs)), 6, 1 / 60) : Math.log10(Math.max(10, secs));
      const mx = X(Math.pow(10, S.dmark));
      g.glow(ctx, mx, ly, 22, '#ffffff', .4); g.circle(ctx, mx, ly, 5, '#fff');
    }

    function panelDecode(P, m, dt) {
      const bytes = S.inf === 'inf4' ? .5625 : 2;
      const rate = decodeRate(m, bytes);
      const fs = api.mobile ? 11 : 12.5;
      g.text(ctx, `每个字读 ≈ ${gbFmt(m.act * bytes + kvGB(m, 2048))} GB`, P.x, P.y, { size: fs, color: C.fg3 });
      g.text(ctx, `${rate.toFixed(rate < 10 ? 1 : 0)} 字/秒`, P.x, P.y + 32, { size: api.mobile ? 22 : 32, font: 'mono', weight: 500, color: api.A });
      // token stream
      S.tokAcc += rate * dt; const add = Math.floor(S.tokAcc); S.tokAcc -= add; S.toks += add;
      const cols = api.mobile ? 14 : 26, cell = Math.min(10, (P.w - 4) / cols - 3), rows = 3, cap = cols * rows;
      const n = S.toks % (cap * 2), shown = n < cap ? n : cap - (n - cap) * 0; // fill then hold, then restart
      const filled = n < cap ? n : cap;
      if (n >= cap * 2 - 1) S.toks = 0;
      for (let i = 0; i < cap; i++) {
        const x = P.x + (i % cols) * (cell + 3), y = P.y + 62 + Math.floor(i / cols) * (cell + 3);
        ctx.fillStyle = i < filled ? Lab.rgba(api.A, i === filled - 1 ? 1 : .6) : 'rgba(255,255,255,.06)';
        ctx.fillRect(x, y, cell, cell);
      }
      // bars across models
      const by0 = P.y + 62 + rows * (cell + 3) + 26;
      const rates = MODELS.map(mm => decodeRate(mm, bytes));
      const maxR = Math.max(...rates);
      const bh = Math.min(22, (P.y + P.h - by0) / MODELS.length - 4);
      if (bh < 8) return;
      const nameW = api.mobile ? 50 : 104;
      MODELS.forEach((mm, i) => {
        const y = by0 + i * (bh + 4), w = (P.w - nameW - 50) * rates[i] / maxR, on = i === S.model;
        g.text(ctx, api.mobile ? mm.short : mm.name, P.x, y + bh / 2, { size: api.mobile ? 10 : 11.5, color: on ? C.fg : C.fg3 });
        const col = mm.moe ? C.mint : api.A;
        g.rrect(ctx, P.x + nameW, y + 2, Math.max(2, w), bh - 4, 3); ctx.fillStyle = Lab.rgba(col, on ? .9 : .4); ctx.fill();
        g.text(ctx, rates[i].toFixed(rates[i] < 10 ? 1 : 0), P.x + nameW + w + 6, y + bh / 2, { size: 11, font: 'mono', color: on ? C.fg : C.fg3 });
        if (mm.moe && !api.mobile) g.text(ctx, 'MoE · 只读 3.35B', P.x + nameW + w + 40, y + bh / 2, { size: 11, color: C.mint });
      });
    }

    function drawMatrix(A, t) {
      const rows = MODELS.length, cols = TASKS.length;
      const headW = api.mobile ? 62 : 130, headH = 34;
      const cw = (A.w - headW) / cols, ch = Math.min(56, (A.h - headH - 30) / rows);
      const x0 = A.x + headW, y0 = A.y + headH + Math.max(0, (A.h - headH - 30 - ch * rows) / 2);
      TASKS.forEach((tk, j) => g.text(ctx, tk.label, x0 + cw * (j + .5), y0 - 16, { size: api.mobile ? 10 : 12.5, align: 'center', color: C.fg2 }));
      MODELS.forEach((m, i) => {
        g.text(ctx, api.mobile ? m.short : m.name, A.x, y0 + ch * (i + .5), { size: api.mobile ? 10 : 12.5, color: C.fg2 });
        TASKS.forEach((tk, j) => {
          const gb = total(m, tk.v), col = fitCol(gb);
          const appear = Lab.clamp(S.dview * 2.2 - (i + j) * .08, 0, 1);
          const x = x0 + cw * j + 3, y = y0 + ch * i + 3, w = cw - 6, h = ch - 6;
          ctx.save(); ctx.globalAlpha *= appear;
          g.rrect(ctx, x, y + (1 - appear) * 8, w, h, 8); ctx.fillStyle = Lab.rgba(col, .16); ctx.fill();
          ctx.strokeStyle = Lab.rgba(col, .35); ctx.lineWidth = 1; ctx.stroke();
          g.text(ctx, gbFmt(gb), x + w / 2, y + h / 2 + (1 - appear) * 8, { size: api.mobile ? 10 : 13, font: 'mono', align: 'center', color: col });
          ctx.restore();
        });
      });
      g.text(ctx, '单位 GB · 估算（序列 1024 / 上下文 4096）', A.x + A.w, y0 + ch * rows + 18, { size: 11, align: 'right', color: C.fg3 });
    }
    return S;
  },
});
})();
