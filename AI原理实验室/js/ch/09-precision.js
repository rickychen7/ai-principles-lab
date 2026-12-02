/* 编程 · 精度家族 — every number format side by side: bit layout, range, accuracy, who uses what */
(() => {
const L = window.Lab, C = L.C, g = L.g;
const FP = () => L.fp;
const SG = C.rose, EX = C.gold, MA = C.cyan;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  bf16: { name: 'BF16', def: 'Google 设计的 16 位格式：指数位和 FP32 一样多（8 位），所以范围一样大；尾数只有 7 位，比较粗。现在训练大模型的主流。', ch: 'precision' },
  fp16: { name: 'FP16', def: '16 位半精度：5 位指数、10 位尾数。比 BF16 准，但最大只能到 65504，训练时容易溢出。', ch: 'precision' },
  fp8:  { name: 'FP8', def: '8 位浮点数，有两种：E4M3（更准，最大 448）和 E5M2（范围更大，最大 57344）。H100 起支持。', ch: 'precision' },
});

const VALS = [
  { v: Math.PI, label: 'π' }, { v: 0.1, label: '0.1' }, { v: 1.001, label: '1.001' },
  { v: 1234.567, label: '1234.567' }, { v: 70000, label: '70000' }, { v: 1.2e-7, label: '0.00000012' },
];
const USE = [
  ['主权重', 'fp32', '训练时保留一份最准的', [
    '每一步只把权重改一点点，常常只有原值的十万分之一。',
    'BF16 里 1.0 旁边最近的数是 1.0078：加上 0.00001 一取整还是 1.0，这一步白做了（下一章「大数吃小数」）。',
    '要攒几十万步这样的小改动，只有 FP32 的细格子记得住。']],
  ['优化器 Adam m、v', 'fp32', '累计很多步的小量', [
    'm、v 是梯度的移动平均：m = 0.9m + 0.1g，v = 0.999v + 0.001g²。每步只混进一点点新信息，又是大数加小数。',
    'v 存的是梯度的平方：梯度 10⁻⁶，平方就是 10⁻¹²，在 FP16 里直接下溢成 0。',
    '更新时还要除以 √v，v 变成 0 就会除以 0。']],
  ['矩阵乘法里的累加', 'fp32', 'GPU 内部自动做', [
    '一次点积要把几千个乘积加起来，每加一次就舍入一次，误差越积越多。',
    '用 BF16 累加，2000 个 0.01 加到 4 就加不动了（下一章「累加误差」）。',
    'Tensor Core 用 16 位或 8 位做乘法，但一律用 FP32 做加法——硬件自动做，代码里看不到。']],
  ['前向计算、激活值', 'bf16', '主流；DeepSeek-V3 用 FP8 E4M3', [
    '激活值是训练里最占显存的部分：每一层的中间结果都要留到反向传播时用。',
    '它们用一次就扔，误差不会一步步累积；神经网络本身也很“抗噪”。',
    '换成 BF16：显存省一半，Tensor Core 算得快好几倍。DeepSeek-V3 更进一步用了 FP8。']],
  ['梯度', 'bf16', 'FP8 训练时用 E5M2', [
    '梯度本来就是“很吵的估计”：每次只用一小批数据算，换一批就不一样，BF16 那点误差淹没在噪声里。',
    '进优化器之前会先转成 FP32，真正“攒”的那一步仍然在 FP32 里。',
    'FP8 训练用 E5M2 存梯度：梯度大小从 10⁻⁹ 到 1 都有，需要指数位多一位、范围更大。']],
  ['推理权重', 'bf16', '或量化成 FP8 / INT8 / INT4 / FP4', [
    '推理时权重不再更新，没有“攒”的问题，前面那些风险都不存在。',
    '推理卡在带宽上：每生成一个字都要把全部权重读一遍。权重越小，读得越快。',
    '所以还能继续压到 8 位、4 位，代价是模型稍微变笨一点。']],
];

L.chapter('precision', {
  learn: ['一张表看完所有格式', '范围：多大多小', '准度：存进去变成多少', '各用在哪'],
  takeaway: '位数省下来，换来的是更快、更省显存；代价是范围变窄、精度变粗。BF16 用 FP32 的范围换掉了精度，这正是训练想要的。',
  steps: [
    {
      title: '一张表，看完所有格式',
      body: `<p>每种格式都是同一个配方——符号、指数、尾数——只是分给指数和尾数的比特数不同。</p>
             <p>注意 ${Lab.term('bf16')} 和 ${Lab.term('fp16')}：同样 16 位，BF16 多给指数（范围大），FP16 多给尾数（更准）。点一种格式看它的极限。</p>`,
      key: '“FP”后面的数字是总位数。E 和 M 后面的数字，是指数位和尾数位各有几个。',
      ui(el, S) {
        Lab.ui.chips(el, { options: L.fp.list.map(f => ({ value: f.id, label: f.name.replace('FP8 ', '').replace('FP4 E2M1', 'FP4') })), value: S.fmt, onChange: v => { S.fmt = v; S.syncF(); } });
        S.roF = Lab.ui.readouts(el, [['max', '最大值'], ['min', '最小正数'], ['dig', '有效数字']]);
        S.syncF();
      },
    },
    {
      title: '范围：能表示多大、多小',
      body: `<p>右边每一条是一种格式能表示的范围（对数刻度，每一格差 10 倍）。深色部分是正常精度，浅色是越来越不准的“非规格化”小数。</p>
             <p>FP16 的范围窄得多：最大只到 <b>65504</b>，最小约 <b>6×10⁻⁸</b>。可训练中的梯度经常比这还小。</p>`,
      key: '指数位决定范围。BF16 和 FP32 都有 8 位指数，所以范围几乎一样——这就是 BF16 训练不容易出问题的原因。',
    },
    {
      title: '准度：同一个数，存进去变成多少',
      body: `<p>选一个数，看它存进每种格式后变成了什么。尾数位越少，离原来的数越远。</p>
             <p>70000 存进 FP16 直接变成 <b>inf</b>（无穷大）；存进 FP8 E4M3 只能“饱和”到最大值 448。</p>`,
      key: 'BF16 只有 2~3 位有效数字：3.14159 存进去变成 3.140625。对神经网络来说，这通常够用。',
      ui(el, S) {
        Lab.ui.chips(el, { options: VALS.map((x, i) => ({ value: i, label: x.label })), value: S.vi, onChange: v => { S.vi = v; } });
      },
    },
    {
      title: '训练时，各用在哪',
      body: `<p>一次训练里，不同的数据用不同的格式。规则只有一条：<b>需要一点点“攒”的，用 FP32；量大、用完就扔、本来就有噪声的，用 BF16。</b></p>
             <p>点右边任意一行（或下面的按钮），看它为什么用这个格式。</p>
             <p>在 PyTorch 里，格式叫 <b>dtype</b>，一行代码就能换。</p>`,
      key: '全参数训练每个参数 16 字节：BF16 权重 2 + BF16 梯度 2 + FP32 主权重 4 + Adam m 4 + Adam v 4。大头是那三份 FP32。',
      ui(el, S) {
        S.chUse = Lab.ui.chips(el, { options: USE.map((u, i) => ({ value: i, label: u[0].replace('优化器 ', '').replace('矩阵乘法里的', '') })), value: S.use, onChange: v => { S.use = v; } });
        Lab.ui.code(el, 'import torch\nx = torch.randn(3)        # 默认 FP32\ny = x.to(torch.bfloat16)  # 换成 BF16\ntorch.finfo(torch.float16).max  # 65504');
      },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { fmt: 'bf16', vi: 0, use: 0, rows: [], vis: [1, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 8) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));
    S.syncF = () => { if (!S.roF) return; const f = FP().byId[S.fmt]; S.roF.set('max', FP().fmt(f.max)); S.roF.set('min', FP().fmt(f.minSub)); S.roF.set('dig', `约 ${f.digits.toFixed(1)} 位`); };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [drawLayout, drawRange, drawAcc, drawUse].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['符号 · 指数 · 尾数', '对数刻度 · 从最小正数到最大值', '就近舍入（round to nearest even）', '典型的大模型混合精度训练 · 点一行看原因'][api.step] || '';
    };

    function drawLayout(A, t, mob) {
      const list = FP().list.filter(f => f.id !== 'fp64');
      const rh = Math.min(mob ? 30 : 52, (A.h - 50) / list.length);
      const nameW = mob ? 62 : 110, cs = Math.min(mob ? 8 : 18, (A.w - nameW - 10) / 33);
      const top = A.y + 34;
      [['符号', SG], ['指数（范围）', EX], ['尾数（精度）', MA]].forEach(([s, c], i) => { box(A.x + nameW + i * (mob ? 70 : 120), A.y + 2, 10, 10, 2, c); T(s, A.x + nameW + i * (mob ? 70 : 120) + 16, A.y + 7, { size: mob ? 10 : 12, color: C.fg2 }); });
      list.forEach((f, r) => {
        const y = top + r * rh, on = f.id === S.fmt;
        if (on) box(A.x - 6, y - 4, A.w + 12, rh - 4, 8, L.rgba(api.A, .08), L.rgba(api.A, .4));
        T(f.name, A.x, y + rh / 2 - 4, { size: mob ? 10.5 : 13.5, font: 'mono', color: on ? C.fg : C.fg2 });
        const n = 1 + f.E + f.M;
        for (let i = 0; i < n; i++) {
          const col = i === 0 ? SG : i <= f.E ? EX : MA;
          const x = A.x + nameW + i * (cs + 1.5) + (i > 0 ? 3 : 0) + (i > f.E ? 3 : 0);
          box(x, y + rh / 2 - 4 - cs * .7, cs, cs * 1.4, Math.min(3, cs * .25), L.rgba(col, on ? .85 : .45));
        }
        if (!mob) T(`${n} 位`, A.x + nameW + n * (cs + 1.5) + 14, y + rh / 2 - 4, { size: 11.5, font: 'mono', color: C.fg3 });
      });
      const f = FP().byId[S.fmt];
      const by = top + list.length * rh + 8;
      if (by < A.y + A.h) T(`${f.name}：${f.use}`, A.x, by, { size: mob ? 11 : 13.5, color: api.A });
    }

    function drawRange(A, t, mob) {
      const list = FP().list;
      const nameW = mob ? 64 : 110, lo = -46, hi = 40;
      const X = v => A.x + nameW + (L.clamp(v, lo, hi) - lo) / (hi - lo) * (A.w - nameW - 10);
      const rh = Math.min(mob ? 28 : 46, (A.h - 90) / list.length), top = A.y + 40;
      // decades
      for (let e = -40; e <= 40; e += 10) { g.line(ctx, X(e), top - 8, X(e), top + list.length * rh, 'rgba(255,255,255,.05)', 1); T(`10^${e}`, X(e), top - 18, { align: 'center', size: mob ? 9 : 11, font: 'mono', color: C.fg3 }); }
      list.forEach((f, r) => {
        const y = top + r * rh + rh / 2;
        const a = Math.log10(f.minSub), b = Math.log10(f.minNormal), c = Math.log10(f.max);
        const k = L.clamp(S.vis[1] * 2.5 - r * .12, 0, 1);
        T(f.name, A.x, y, { size: mob ? 10 : 13, font: 'mono', color: C.fg2 });
        const xa = X(a), xb = X(b), xc = X(lo + (c - lo) * k);
        const col = f.id === 'fp16' ? C.amber : f.id.startsWith('e') || f.id === 'fp4' ? C.violet : api.A;
        box(xa, y - rh * .22, Math.max(2, Math.min(xb, xc) - xa), rh * .44, 3, L.rgba(col, .25));
        if (xc > xb) box(xb, y - rh * .22, xc - xb, rh * .44, 3, L.rgba(col, .75));
        if (c > hi) { T('→ 10^308', X(hi) - 4, y - rh * .4, { align: 'right', size: 10, font: 'mono', color: C.fg3 }); }
        if (!mob && f.id === 'fp16') T('65504', X(c) + 6, y, { size: 11, font: 'mono', color: C.amber });
      });
      // typical values in training
      const marks = [[-9, -3, '梯度', C.rose], [-3, 0.3, '权重', C.mint], [-1, 4.5, '激活值', C.cyan]];
      const my = top + list.length * rh + (mob ? 16 : 26);
      marks.forEach(([a, b, s, col], i) => {
        const y = my + i * (mob ? 16 : 20); if (y > A.y + A.h + 10) return;
        box(X(a), y - 4, X(b) - X(a), 8, 4, L.rgba(col, .7));
        T(s, X(b) + 8, y, { size: mob ? 10 : 12, color: col });
      });
    }

    function drawAcc(A, t, mob, dt) {
      const val = VALS[S.vi], list = FP().list;
      T(`原来的数：${val.v === Math.PI ? '3.14159265358979…' : val.label}`, A.x, A.y + 12, { size: mob ? 13 : 17, color: C.fg });
      const rh = Math.min(mob ? 30 : 50, (A.h - 70) / list.length), top = A.y + 46;
      const nameW = mob ? 64 : 110, valW = mob ? 104 : 230, barX = A.x + nameW + valW, barW = A.x + A.w - barX - (mob ? 8 : 70);
      list.forEach((f, r) => {
        const y = top + r * rh + rh / 2;
        const s = FP().round(val.v, f), err = !isFinite(s) ? Infinity : Math.abs(s - val.v) / Math.abs(val.v);
        const sat = !f.inf && Math.abs(val.v) > f.max;
        T(f.name, A.x, y, { size: mob ? 10 : 13, font: 'mono', color: C.fg2 });
        const shown = !isFinite(s) ? 'inf' : s === 0 ? '0（下溢）' : f.id === 'fp64' ? String(val.v === Math.PI ? '3.141592653589793' : val.v) : String(+s.toPrecision(f.id === 'fp32' ? 9 : 7));
        T(shown + (sat ? '（饱和）' : ''), A.x + nameW, y, { size: mob ? 10 : 14, font: 'mono', color: !isFinite(s) || s === 0 ? C.red : sat ? C.amber : C.fg });
        // relative error bar, log scale 1e-17..1
        const lv = err === 0 ? -17 : !isFinite(err) ? 0.5 : L.clamp(Math.log10(err), -17, 0);
        const w = dmp(`e${f.id}`, (lv + 17) / 17.5, dt) * barW;
        box(barX, y - 5, barW, 10, 5, 'rgba(255,255,255,.04)');
        box(barX, y - 5, Math.max(3, w), 10, 5, L.rgba(err === 0 ? C.mint : err > .01 ? C.red : err > 1e-4 ? C.amber : C.mint, .75));
        if (!mob) T(err === 0 ? '精确' : !isFinite(err) ? '—' : `${(err * 100).toPrecision(2)}%`, barX + barW + 8, y, { size: 11, font: 'mono', color: C.fg3 });
      });
      if (!mob) T('误差（对数刻度）→', barX, top - 14, { size: 11, color: C.fg3 });
    }

    // wrap a string into lines that fit width w
    const wrap = (str, w, size) => { g.font(ctx, size); const out = []; let line = ''; for (const c of str) { if (ctx.measureText(line + c).width > w && line) { out.push(line); line = ''; } line += c; } if (line) out.push(line); return out; };

    function drawUse(A, t, mob, dt) {
      const col = id => id === 'fp32' ? C.ice : id === 'bf16' ? api.A : C.violet;
      const gap = mob ? 6 : 8, baseH = mob ? 34 : 50, fs = mob ? 11 : 13, lh = mob ? 16 : 20;
      const detail = USE[S.use][3].map((p, i) => wrap(`${i + 1}. ${p}`, A.w - 40, fs));
      const openH = baseH + detail.reduce((s2, l) => s2 + l.length * lh + 6, 0) + 10;
      let y = A.y + 6;
      S.rows = [];
      USE.forEach(([what, id, note], i) => {
        const on = i === S.use, h = dmp(`uh${i}`, on ? openH : baseH, dt, 10);
        const k = L.clamp(S.vis[3] * 3 - i * .2, 0, 1);
        S.rows.push([y, y + h]);
        ctx.save(); ctx.globalAlpha *= k;
        box(A.x, y, A.w, h, 10, on ? L.rgba(col(id), .07) : 'rgba(255,255,255,.03)', on ? L.rgba(col(id), .55) : 'rgba(255,255,255,.08)', on ? 1.3 : 1);
        const cy = y + baseH / 2;
        T(what, A.x + 16, cy - (mob ? 0 : 8), { size: mob ? 12 : 15, color: C.fg, weight: on ? 500 : 400 });
        if (!mob) T(note, A.x + 16, cy + 12, { size: 11.5, color: C.fg3 });
        const tw = mob ? 56 : 84, tx = A.x + A.w - tw - 14;
        g.glow(ctx, tx + tw / 2, cy, tw * .6, col(id), .14 + .06 * Math.sin(t * 2 + i));
        box(tx, cy - 13, tw, 26, 13, L.rgba(col(id), .16), L.rgba(col(id), .8));
        T(L.fp.byId[id].name, tx + tw / 2, cy, { align: 'center', size: mob ? 11 : 13, font: 'mono', color: C.fg });
        if (!on) T('▸', tx - 16, cy, { align: 'center', size: 11, color: C.fg4 });
        // expanded reasons, clipped to the animated height
        if (h > baseH + 4) {
          ctx.save(); g.rrect(ctx, A.x, y, A.w, h, 10); ctx.clip();
          let yy = y + baseH + 4;
          g.line(ctx, A.x + 16, yy - 2, A.x + A.w - 16, yy - 2, L.rgba(col(id), .25), 1);
          detail.forEach(lines => { lines.forEach((ln, j) => T(ln, A.x + (j ? 34 : 20), yy + lh / 2 + j * lh, { size: fs, color: C.fg2 })); yy += lines.length * lh + 6; });
          ctx.restore();
        }
        ctx.restore();
        y += h + gap;
      });
    }

    // click a row on the stage to open it
    const onDown = e => {
      if (api.step !== 3) return;
      const r = api.el.getBoundingClientRect(), yy = e.clientY - r.top, xx = e.clientX - r.left, A = api.area;
      if (xx < A.x || xx > A.x + A.w) return;
      const i = S.rows.findIndex(([a, b]) => yy >= a && yy <= b);
      if (i >= 0) { S.use = i; S.chUse && S.chUse.set(i); }
    };
    api.el.addEventListener('pointerdown', onDown);
    S.destroy = () => api.el.removeEventListener('pointerdown', onDown);

    return S;
  },
});
})();
