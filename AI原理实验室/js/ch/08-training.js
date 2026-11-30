/* 08 · 训练的手感 — one running example: a ball rolling down a long, narrow valley.
   Every run below is a real optimisation computed live: gradient + minibatch noise (σ/√B). */
(() => {
const L = window.Lab;

const TH = .5, CO = Math.cos(TH), SI = Math.sin(TH), KP = 1, KQ = 12, SIGMA = 2.6;
const toPQ = (x, y) => [CO * x + SI * y, -SI * x + CO * y];
const FLOOR = .05; // irreducible loss — real losses never reach 0
const fOf = (x, y) => { const [p, q] = toPQ(x, y); return FLOOR + .5 * (KP * p * p + KQ * q * q); };
const grad = (x, y) => { const [p, q] = toPQ(x, y); const gp = KP * p, gq = KQ * q; return [CO * gp - SI * gq, SI * gp + CO * gq]; };
const START = (() => { const p = -2.7, q = .42; return [CO * p - SI * q, SI * p + CO * q]; })();

L.defineTerms({
  schedule: { name: '学习率调度', def: '训练过程中改变学习率：先慢慢升高（预热），再逐渐降低（衰减）。', ch: 'training' },
  accum:    { name: '梯度累积', def: '显存放不下大批量时，分几次小批量算梯度、先攒着，攒够了再更新一次。数学上等价于大批量。', ch: 'training' },
});

L.chapter('training', {
  learn: ['学习率：步子多大', '批量：方向多准', '先升后降的调度', '梯度累积'],
  takeaway: '学习率决定步子多大，批量决定方向多准，调度让它先大步赶路、再小步落脚。',
  steps: [
    {
      title: '学习率：一步迈多远',
      body: `<p>把训练想象成一颗球滚进一条又长又窄的山谷。谷底就是损失最小的地方。</p>
             <p>三颗球，只有 ${Lab.term('lr')} 不同。<span style="color:#8fb2ff">太小</span>：稳，但半天走不到底。<span class="hl">合适</span>：几十步就到。<span style="color:#ff8fa3">太大</span>：在峡谷两壁之间越弹越高，直接飞出去——训练“发散”了。</p>`,
      key: '学习率是最重要的超参数。损失突然暴涨或变成 NaN，第一个怀疑它。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '中间那颗球的学习率', min: .005, max: .19, step: .001, value: .12, fmt: v => v.toFixed(3), onInput: v => { S.customLr = v; S.restart(); } });
        Lab.ui.button(Lab.ui.row(el), { label: '再滚一次', onClick: () => S.restart() });
      },
    },
    {
      title: '批量：每一步看多少样本',
      body: `<p>真实训练里，每一步不会用全部数据算梯度，只抽一小把——一个 ${Lab.term('batch')}。抽得越少，算出的方向越“抖”。</p>
             <p>同样的学习率：batch 2 的球醉醺醺地乱晃，batch 128 的几乎走直线，而且最后停得更稳、更低。</p>
             ${Lab.formula('\\text{梯度噪声}\\;\\propto\\;\\frac{1}{\\sqrt{B}}')}`,
      key: '大批量 = 方向更准，但每一步更贵。批量放大时，学习率通常也要跟着调大。',
      ui(el, S) { Lab.ui.button(Lab.ui.row(el), { label: '再滚一次', onClick: () => S.restart() }); },
    },
    {
      title: '先升，后降：学习率调度',
      body: `<p>一直用同一个学习率，球到了谷底附近会一直被噪声推来推去，停不下来。</p>
             <p>${Lab.term('schedule')}：开始先<b>预热</b>，从很小慢慢升上去（刚开始梯度不可靠）；之后按余弦曲线<b>逐渐降低</b>，步子越来越小，球就能稳稳落进谷底。</p>`,
      key: '预热 + 余弦衰减，几乎是今天所有大模型的标配。',
      real: 'DeepSeek-V4 预热到 2×10⁻⁴，最后衰减到 2×10⁻⁵；nanoGPT 默认也是预热 + 余弦。',
      ui(el, S) { Lab.ui.button(Lab.ui.row(el), { label: '再滚一次', onClick: () => S.restart() }); },
    },
    {
      title: '显存不够？攒着算',
      body: `<p>想要 batch 64 的稳定，但显存只放得下 8 个样本怎么办？</p>
             <p>${Lab.term('accum')}：每次算 8 个样本的梯度，不急着更新，先加起来；攒满 8 次再走一步。图上虚线和实线<b>完全重合</b>——它和真正的 batch 64 在数学上是同一件事，只是慢一点。</p>
             ${Lab.formula('B_{\\text{全局}}=B_{\\text{micro}}\\times \\text{累积次数}\\times\\text{卡数}')}`,
      key: '梯度累积用时间换显存。在一台 32GB 的 Mac 上微调模型，几乎一定会用到它。',
      ui(el, S) { Lab.ui.button(Lab.ui.row(el), { label: '再滚一次', onClick: () => S.restart() }); },
    },
  ],

  setup(api) {
    const { ctx } = api, C = L.C, g = L.g;
    const S = { customLr: .12, runs: [], k: 0, T: 220, hold: 0, seed: 1, accTick: 0 };
    const cosine = (k, T, peak, warm, fin) => k < warm ? peak * (k + 1) / warm : fin + (peak - fin) * .5 * (1 + Math.cos(Math.PI * (k - warm) / Math.max(1, T - warm)));

    const configs = () => {
      const st = Math.max(0, api.step);
      if (st === 0) return { T: 160, runs: [
        { name: '太小 0.02', col: C.blue, lr: () => .02, B: 1e9 },
        { name: `合适 ${S.customLr.toFixed(3)}`, col: api.A, lr: () => S.customLr, B: 1e9 },
        { name: '太大 0.175', col: C.rose, lr: () => .175, B: 1e9 },
      ] };
      if (st === 1) return { T: 220, runs: [
        { name: 'batch 2', col: C.rose, lr: () => .07, B: 2 },
        { name: 'batch 16', col: C.blue, lr: () => .07, B: 16 },
        { name: 'batch 128', col: api.A, lr: () => .07, B: 128 },
      ] };
      if (st === 2) return { T: 300, sched: true, runs: [
        { name: '恒定 0.1', col: C.blue, lr: () => .1, B: 4 },
        { name: '预热 + 余弦', col: api.A, lr: k => cosine(k, 300, .1, 30, .004), B: 4 },
      ] };
      return { T: 220, accum: true, runs: [
        { name: 'batch 8', col: C.rose, lr: () => .07, B: 8 },
        { name: '真 batch 64', col: api.A, lr: () => .07, B: 64, share: 'big' },
        { name: '8 × 累积 8', col: '#ffffff', lr: () => .07, B: 64, share: 'big', dash: true },
      ] };
    };

    S.restart = () => {
      const cf = configs(); S.T = cf.T; S.cf = cf; S.k = 0; S.hold = 0; S.seed++;
      const shared = {};
      S.runs = cf.runs.map((r, i) => {
        const key = r.share || 'r' + i;
        if (!shared[key]) shared[key] = L.rng(S.seed * 101 + i * 7);
        return Object.assign({}, r, { x: START[0], y: START[1], path: [[START[0], START[1]]], loss: [fOf(...START)], dead: false, rng: shared[key], key });
      });
      // runs that share a noise stream must draw identical numbers: give each its own copy of the stream
      const bufs = {};
      S.runs.forEach(r => { if (r.share) { bufs[r.key] = bufs[r.key] || []; r.buf = bufs[r.key]; r.ptr = 0; } });
    };
    S.step = () => S.restart();

    const noiseFor = (r, n) => {
      if (!r.buf) return Array.from({ length: n }, () => L.gauss(r.rng));
      while (r.buf.length < r.ptr + n) r.buf.push(L.gauss(r.rng));
      const out = r.buf.slice(r.ptr, r.ptr + n); r.ptr += n; return out;
    };

    const advance = () => {
      for (const r of S.runs) {
        if (r.dead) continue;
        const [gx, gy] = grad(r.x, r.y);
        let nx = 0, ny = 0;
        if (r.B < 1e8) {
          if (r.dash || r.share) {          // 8 micro-batches of 8, averaged — same numbers for both "big" runs
            const z = noiseFor(r, 16);
            for (let m = 0; m < 8; m++) { nx += z[m * 2] * SIGMA / Math.sqrt(8); ny += z[m * 2 + 1] * SIGMA / Math.sqrt(8); }
            nx /= 8; ny /= 8;
          } else { const z = noiseFor(r, 2); nx = z[0] * SIGMA / Math.sqrt(r.B); ny = z[1] * SIGMA / Math.sqrt(r.B); }
        }
        const lr = r.lr(S.k);
        r.x -= lr * (gx + nx); r.y -= lr * (gy + ny);
        const f = fOf(r.x, r.y);
        if (!isFinite(f) || f > 400) { r.dead = true; r.loss.push(400); continue; }
        r.path.push([r.x, r.y]); r.loss.push(f);
      }
      S.k++;
    };

    let acc = 0;
    S.frame = (dt, t) => {
      if (!S.runs.length) S.restart();
      // ---- simulate at ~55 steps / s, then hold and loop
      if (S.k < S.T) { acc += dt * 55; while (acc >= 1 && S.k < S.T) { advance(); acc -= 1; } }
      else { S.hold += dt; if (S.hold > 2.6) S.restart(); }

      const A = api.area, side = A.w >= A.h * .9;
      const gap = api.mobile ? 14 : 34;
      const land = side ? { x: A.x, y: A.y, w: Math.min(A.h, A.w * .46), h: A.h } : { x: A.x, y: A.y, w: A.w, h: A.h * .5 };
      const chart = side ? { x: land.x + land.w + gap, y: A.y + A.h * .12, w: A.w - land.w - gap, h: A.h * .76 } : { x: A.x, y: A.y + A.h * .5 + gap, w: A.w, h: A.h * .5 - gap };

      // ---- valley: contour ellipses
      const v = L.view(land, -2.9, 2.9, -2.9, 2.9, true);
      ctx.save();
      g.glow(ctx, v.X(0), v.Y(0), v.w * .35, api.A, .12);
      for (let k = 11; k >= 0; k--) {
        const c = .015 * Math.pow(1.75, k), rp = Math.sqrt(2 * c / KP), rq = Math.sqrt(2 * c / KQ);
        ctx.beginPath(); ctx.ellipse(v.X(0), v.Y(0), rp * v.sx, rq * v.sx, -TH, 0, Math.PI * 2);
        ctx.strokeStyle = L.rgba(api.A, .07 + .3 * (1 - k / 11)); ctx.lineWidth = 1; ctx.stroke();
      }
      g.circle(ctx, v.X(0), v.Y(0), 3, L.rgba(api.A, .9));
      g.text(ctx, '谷底', v.X(0) + 8, v.Y(0) + 14, { size: 11, color: C.fg3 });
      // start marker
      g.circle(ctx, v.X(START[0]), v.Y(START[1]), 5, null, C.fg3, 1.2);
      g.text(ctx, '起点', v.X(START[0]), v.Y(START[1]) - 14, { size: 11, color: C.fg3, align: 'center' });

      // ---- trajectories
      ctx.beginPath(); ctx.rect(v.x - 30, v.y - 10, v.w + 60, v.h + 20); ctx.clip();
      for (const r of S.runs) {
        const pts = r.path; if (pts.length < 1) continue;
        ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(v.X(x), v.Y(y)) : ctx.moveTo(v.X(x), v.Y(y)));
        ctx.strokeStyle = L.rgba(r.col, r.dash ? .9 : .55); ctx.lineWidth = r.dash ? 1.2 : 1.4; if (r.dash) ctx.setLineDash([4, 4]);
        ctx.lineJoin = 'round'; ctx.stroke(); ctx.setLineDash([]);
        const [hx, hy] = pts[pts.length - 1];
        if (!r.dead) { g.glow(ctx, v.X(hx), v.Y(hy), 18, r.col, .55); g.circle(ctx, v.X(hx), v.Y(hy), r.dash ? 3 : 4.5, r.dash ? null : r.col, r.dash ? '#fff' : 'rgba(5,6,11,.9)', 1.3); }
      }
      ctx.restore();
      const dead = S.runs.find(r => r.dead);
      if (dead) g.text(ctx, '✕ 飞出山谷（发散）', land.x + land.w / 2, land.y + land.h - 10, { size: 12, color: C.rose, align: 'center' });

      // ---- loss chart (log y)
      const cx0 = chart.x + 34, cy0 = chart.y, cw = chart.w - 34 - (api.mobile ? 4 : 90), chh = chart.h - (S.cf && S.cf.sched ? chart.h * .3 : 0) - 22;
      const lo = Math.log10(.03), hi = Math.log10(400);
      const X = k => cx0 + cw * k / S.T, Y = f => cy0 + chh - chh * L.clamp((Math.log10(Math.max(f, 1e-6)) - lo) / (hi - lo), 0, 1);
      for (let e = -1; e <= 2; e++) {
        g.line(ctx, cx0, Y(Math.pow(10, e)), cx0 + cw, Y(Math.pow(10, e)), C.hair, 1);
        g.text(ctx, String(Math.pow(10, e)), cx0 - 6, Y(Math.pow(10, e)), { size: 10, font: 'mono', color: C.fg3, align: 'right' });
      }
      g.line(ctx, cx0, cy0 + chh, cx0 + cw, cy0 + chh, C.fg4, 1);
      if (!api.mobile) g.text(ctx, '损失', cx0, cy0 - 12, { size: 11.5, color: C.fg2 });
      g.text(ctx, `步数 → ${S.T}`, cx0 + cw, cy0 + chh + 13, { size: 10.5, color: C.fg3, align: 'right', font: 'mono' });
      const labs = [];
      S.runs.forEach((r, i) => {
        const noisy = r.B < 1e8;
        if (noisy && !r.dash) { // raw minibatch-noisy curve, faint
          ctx.beginPath(); r.loss.forEach((f, k) => k ? ctx.lineTo(X(k), Y(f)) : ctx.moveTo(X(k), Y(f)));
          ctx.strokeStyle = L.rgba(r.col, .22); ctx.lineWidth = 1; ctx.stroke();
        }
        // smoothed curve (EMA, like a training dashboard) on top
        let ema = r.loss[0], last = ema; ctx.beginPath();
        r.loss.forEach((f, k) => { ema = noisy ? (k ? .9 * ema + .1 * f : f) : f; last = ema; k ? ctx.lineTo(X(k), Y(ema)) : ctx.moveTo(X(k), Y(ema)); });
        ctx.strokeStyle = r.dash ? 'rgba(255,255,255,.95)' : r.col; ctx.lineWidth = r.dash ? 1.2 : 1.9; if (r.dash) ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
        const kk = r.loss.length - 1, ly = Y(last);
        if (!api.mobile) {
          g.circle(ctx, X(kk), ly, 2.8, r.col);
          labs.push({ y: ly, x: X(kk), r });
        }
      });
      // end-of-line labels, pushed apart so they never overlap
      labs.sort((a, b) => a.y - b.y);
      for (let i = 1; i < labs.length; i++) if (labs[i].y - labs[i - 1].y < 15) labs[i].y = labs[i - 1].y + 15;
      labs.forEach(({ x, y, r }) => g.text(ctx, r.name + (r.dead ? ' ✕' : ''), Math.max(x, cx0 + cw * .15) + 8, y, { size: 11, color: r.dash ? C.fg : r.col }));
      if (api.mobile) { // legend row
        S.runs.forEach((r, i) => { const ly = cy0 + 10 + i * 14; g.circle(ctx, cx0 + 10, ly, 3, r.col); g.text(ctx, r.name + (r.dead ? ' ✕' : ''), cx0 + 18, ly, { size: 10, color: C.fg2 }); });
      }

      // ---- schedule inset
      if (S.cf && S.cf.sched) {
        const sy = cy0 + chh + 30, sh = chart.h * .3 - 30;
        g.text(ctx, '学习率', cx0, sy - 4, { size: 11, color: C.fg2 });
        S.runs.forEach(r => {
          ctx.beginPath(); for (let k = 0; k <= S.T; k += 3) { const yy = sy + sh - sh * r.lr(k) / .11; k ? ctx.lineTo(X(k), yy) : ctx.moveTo(X(k), yy); }
          ctx.strokeStyle = L.rgba(r.col, .8); ctx.lineWidth = 1.4; ctx.stroke();
        });
        g.line(ctx, X(S.k), sy, X(S.k), sy + sh, C.fg3, 1, [2, 3]);
        g.text(ctx, '预热', X(15), sy + sh + 10, { size: 10, color: C.fg3, align: 'center' });
      }

      // ---- accumulation meter
      if (S.cf && S.cf.accum) {
        const mx = v.x + 10, my = v.Y(2.7), n = 8, cur = Math.floor((t * 8) % 8) + 1;
        g.text(ctx, `攒梯度 ${cur}/8`, mx, my + 6, { size: 11.5, font: 'mono', color: C.fg2 });
        for (let i = 0; i < n; i++) { g.rrect(ctx, mx + i * 13, my + 18, 10, 10, 3); ctx.fillStyle = i < cur ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.12)'; ctx.fill(); }
      }
      api.cap.textContent = `第 ${S.k} 步 · 梯度 + 小批量噪声 σ/√B，实时计算`;
    };
    return S;
  },
});
})();
