/* 高中 · 指数与概率 — one example: scores for the blank in “今天天气真＿” */
(() => {
const WORDS = ['好', '热', '冷', '差', '蓝'];
const BASE = [2.6, 1.9, 1.1, -0.3, -1.8];

Lab.chapter('softmax', {
  learn: ['分数 → 正数', '正数 → 百分比', '温度', '交叉熵'],
  takeaway: 'softmax 把任意分数变成概率：先取 eˣ 让它们变正，再除以总和。语言模型每说一个字，都要做一次。',
  steps: [
    {
      title: '模型只会给每个候选打分',
      body: `<p>“今天天气真＿”，空格里填什么？模型给五个候选各打了一个分数。</p>
             <p>这些分数有正有负，加起来也不等于什么特别的数。它们只说明“谁更合适”，还不是概率。</p>`,
      key: '这种原始分数叫 logits。我们需要把它变成“每个词有多大可能”。',
    },
    {
      title: '第一步：取指数，全部变成正数',
      body: `<p>对每个分数算 ${Lab.tex('e^{z}')}。指数有两个性质正好合用：</p>
             <p><b>永远是正数</b>——负分也变成一个小小的正数；<b>放大差距</b>——分数多 1，结果就大约变成 2.7 倍。</p>`,
      key: '取指数之后，领先的候选会被拉得更开。',
    },
    {
      title: '第二步：除以总和，变成百分比',
      body: `<p>把五个正数加起来，每个再除以这个总和。它们就变成了加起来恰好等于 100% 的一组比例——这就是 ${Lab.term('softmax')}。</p>
             ${Lab.formula('P(\\text{词}_i)=\\dfrac{e^{z_i}}{\\sum_j e^{z_j}}')}`,
      key: '小学的“比例和百分比” + 高中的指数，就是 softmax。',
    },
    {
      title: '温度：要稳妥，还是要惊喜',
      body: `<p>做 softmax 之前，先把所有分数除以一个数 ${Lab.tex('T')}，叫 ${Lab.term('temperature')}。</p>
             <p>T 小，第一名几乎独占，回答更确定；T 大，概率更平均，回答更多样。点“抽一次”，按概率随机选一个词。</p>`,
      key: '聊天时调的“温度”，就是这里的 T。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '温度 T', min: .2, max: 3, step: .05, value: S.T, fmt: v => v.toFixed(2), onInput: v => { S.T = v; } });
        const r = Lab.ui.row(el);
        Lab.ui.button(r, { label: '抽一次', primary: true, onClick: () => S.sample() });
        Lab.ui.button(r, { label: '抽 20 次', onClick: () => { for (let i = 0; i < 20; i++) setTimeout(() => S.sample(), i * 90); } });
      },
    },
    {
      title: '交叉熵：猜对了多少“惊讶”',
      body: `<p>训练时我们知道正确答案是“好”。衡量模型好坏的方法：看它给“好”的概率 ${Lab.tex('p')}，算 ${Lab.tex('-\\ln p')}。</p>
             <p>给 100%，损失为 0；只给 1%，损失约 4.6。这就是 ${Lab.term('xent')}，语言模型训练时唯一盯着的数字。</p>`,
      key: `训练 = 把正确答案的概率推高 = 把 −ln p 压低。 交叉熵为什么是训练目标，见第 ${Lab.byId.entropy.n} 章。`,
      ui(el, S) {
        Lab.ui.slider(el, { label: '模型给“好”的打分 z', min: -2, max: 6, step: .05, value: S.z0, fmt: v => v.toFixed(2), onInput: v => { S.z0 = v; } });
        S.ro = Lab.ui.readouts(el, [['p', 'P(好)'], ['l', '损失 −ln p']]);
      },
    },
  ],

  setup(api) {
    const { ctx } = api, C = Lab.C, g = Lab.g;
    const S = { T: 1, z0: BASE[0], dexp: 0, dnorm: 0, dxent: 0, dp: BASE.map(() => .2), drops: [], counts: WORDS.map(() => 0), pick: -1, pickT: 0 };
    const rnd = Lab.rng(5);
    const COL = [api.A, Lab.C.rose, Lab.C.violet, Lab.C.cyan, '#c9cdd8'];
    const scores = () => { const z = BASE.slice(); if (api.step >= 4) z[0] = S.z0; return z; };
    const probs = () => Lab.softmax(scores(), api.step >= 3 ? S.T : 1);
    S.sample = () => {
      const p = probs(); let u = rnd(), i = 0; while (i < p.length - 1 && u > p[i]) { u -= p[i]; i++; }
      S.drops.push({ u: p.slice(0, i).reduce((a, b) => a + b, 0) + p[i] * (.2 + .6 * rnd()), t: 0, i });
      S.counts[i]++; S.pick = i; S.pickT = 0;
    };
    S.step = i => { if (i < 3) { S.drops = []; S.counts = WORDS.map(() => 0); S.pick = -1; } };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile, step = api.step;
      S.dexp = Lab.damp(S.dexp, step >= 1 ? 1 : 0, 4, dt);
      S.dnorm = Lab.damp(S.dnorm, step >= 2 ? 1 : 0, 3.5, dt);
      S.dxent = Lab.damp(S.dxent, step >= 4 ? 1 : 0, 4, dt);
      const z = scores(), p = probs();
      S.dp = S.dp.map((v, i) => Lab.damp(v, p[i], 7, dt));
      const ez = z.map(v => Math.exp(v)), ezMax = Math.max(...ez);

      // ---- sentence on top
      const sy = A.y + (mob ? 14 : 30);
      const shown = S.pick >= 0 && step >= 3 ? WORDS[S.pick] : '＿';
      g.text(ctx, '今天天气真', A.x + A.w / 2 - 10, sy, { align: 'right', size: mob ? 22 : 30, font: 'sc', weight: 500, color: C.fg });
      const pulse = S.pick >= 0 ? Math.max(0, 1 - S.pickT * 1.5) : 0; S.pickT += dt;
      g.text(ctx, shown, A.x + A.w / 2 + 2, sy, { size: mob ? 22 : 30, font: 'sc', weight: 500, color: S.pick >= 0 && step >= 3 ? COL[S.pick] : C.fg3, alpha: 1 });
      if (pulse > 0) g.glow(ctx, A.x + A.w / 2 + 18, sy, 60, COL[S.pick], .5 * pulse);

      // ---- bar layout (phase 0/1) vs strip layout (phase 2+)
      const top = A.y + (mob ? 50 : 90), bottom = A.y + A.h - Lab.lerp(40, A.h * .36, S.dxent);
      const chartH = bottom - top;
      const n = WORDS.length, gap = Math.min(28, A.w * .03), bw = Math.min(90, (A.w - gap * (n - 1)) / n * .8);
      const totalW = n * bw + (n - 1) * gap, bx0 = A.x + (A.w - totalW) / 2;
      const zMin = -2.2, zMax = 3.2;
      const zeroY = top + chartH * (zMax / (zMax - zMin));
      const stripY = top + chartH * .42, stripH = Math.min(70, chartH * .3), stripX = A.x + 10, stripW = A.w - 20;
      let acc = 0;
      for (let i = 0; i < n; i++) {
        // phase A: raw logits (signed bars around zero)
        const hRaw = z[i] / (zMax - zMin) * chartH;
        // phase B: e^z bars (all positive, from baseline)
        const hExp = ez[i] / ezMax * chartH * .9;
        const yA = hRaw >= 0 ? zeroY - hRaw : zeroY, hA = Math.abs(hRaw);
        const yB = bottom - hExp, hB = hExp;
        let x = bx0 + i * (bw + gap), y = Lab.lerp(yA, yB, S.dexp), w = bw, h = Lab.lerp(hA, hB, S.dexp);
        // phase C: segment of 100% strip
        const sw = S.dp[i] * stripW, sx = stripX + acc; acc += sw;
        const k = Lab.ease.inOut(S.dnorm);
        x = Lab.lerp(x, sx, k); y = Lab.lerp(y, stripY, k); w = Lab.lerp(w, Math.max(1, sw - 2), k); h = Lab.lerp(h, stripH, k);
        const col = COL[i];
        const gr = ctx.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, Lab.rgba(col, .95)); gr.addColorStop(1, Lab.rgba(col, .35));
        g.rrect(ctx, x, y, w, Math.max(1, h), Lab.lerp(8, 6, k)); ctx.fillStyle = gr; ctx.fill();
        if (S.pick === i && step >= 3) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 * pulse + .5; ctx.stroke(); }
        // labels
        const lx = x + w / 2;
        const wordY = k > .5 ? stripY + stripH + 22 : (S.dexp < .5 && z[i] < 0 ? zeroY - 16 : bottom + 20);
        const valY = k > .5 ? stripY - 16 : (S.dexp < .5 && z[i] < 0 ? y + h + 14 : y - 14);
        const val = k > .5 ? (S.dp[i] * 100).toFixed(S.dp[i] < .1 ? 1 : 0) + '%' : (S.dexp > .5 ? ez[i].toFixed(2) : z[i].toFixed(1));
        if (k < .5 || sw > 24) {
          g.text(ctx, WORDS[i], lx, k > .5 ? wordY : (S.dexp > .5 ? bottom + 20 : (z[i] >= 0 ? zeroY + 18 : zeroY - 16)), { align: 'center', size: mob ? 15 : 18, font: 'sc', weight: 500, color: C.fg });
          g.text(ctx, val, lx, valY, { align: 'center', size: mob ? 11 : 12.5, font: 'mono', color: C.fg2 });
        }
        if (step >= 3 && S.counts[i]) g.text(ctx, `×${S.counts[i]}`, lx, stripY + stripH + 44, { align: 'center', size: 11, font: 'mono', color: col });
      }
      // zero line for raw logits
      ctx.globalAlpha = 1 - S.dexp;
      g.line(ctx, A.x, zeroY, A.x + A.w, zeroY, 'rgba(255,255,255,.25)', 1, [4, 4]);
      g.text(ctx, '0', A.x - 4, zeroY, { align: 'right', size: 11, font: 'mono', color: C.fg3 });
      ctx.globalAlpha = 1;
      if (S.dnorm > .5) g.text(ctx, '总和 = 100%', stripX + stripW, stripY - 38, { align: 'right', size: 12, color: C.fg3, alpha: S.dnorm });

      // falling samples
      S.drops = S.drops.filter(d => d.t < 1.6);
      S.drops.forEach(d => {
        d.t += dt; const u = Math.min(1, d.t / .5); const yy = Lab.lerp(stripY - 120, stripY + stripH / 2, Lab.ease.out(u));
        const xx = stripX + d.u * stripW; const a = d.t > 1 ? 1 - (d.t - 1) / .6 : 1;
        g.glow(ctx, xx, yy, 20, '#ffffff', .6 * a); g.circle(ctx, xx, yy, 4, `rgba(255,255,255,${a})`);
      });

      // exp curve inset (phase B)
      if (S.dexp > .02 && S.dnorm < .98) {
        const a = S.dexp * (1 - S.dnorm);
        ctx.globalAlpha = a;
        const iw = mob ? 110 : 170, ih = mob ? 80 : 120, ix = A.x + A.w - iw, iy = A.y + (mob ? 34 : 60);
        g.rrect(ctx, ix, iy, iw, ih, 14); ctx.fillStyle = 'rgba(10,11,18,.7)'; ctx.fill(); ctx.strokeStyle = C.hair; ctx.stroke();
        const V = Lab.view({ x: ix + 14, y: iy + 22, w: iw - 28, h: ih - 36 }, -2.2, 3.2, 0, 26);
        ctx.beginPath(); for (let q = 0; q <= 60; q++) { const xv = -2.2 + 5.4 * q / 60; const yv = V.Y(Math.exp(xv)); q ? ctx.lineTo(V.X(xv), yv) : ctx.moveTo(V.X(xv), yv); }
        ctx.strokeStyle = C.fg2; ctx.lineWidth = 1.4; ctx.stroke();
        z.forEach((v, i) => g.circle(ctx, V.X(v), V.Y(Math.exp(v)), 3, COL[i]));
        g.text(ctx, 'y = eˣ', ix + 14, iy + 14, { size: 11, font: 'mono', color: C.fg3 });
        ctx.globalAlpha = 1;
      }

      // ---- cross-entropy panel
      if (S.dxent > .02) {
        ctx.globalAlpha = S.dxent;
        const py0 = A.y + A.h - A.h * .3, ph = A.h * .26;
        const V = Lab.view({ x: A.x + 40, y: py0, w: A.w - 60, h: ph - 20 }, 0, 1, 0, 5);
        g.axes(ctx, V, { xt: [0, .25, .5, .75, 1], yt: [0, 2, 4], fmtx: v => (v * 100) + '%', xl: 'P(好) →', yl: '损失 −ln p' });
        ctx.beginPath(); for (let q = 1; q <= 100; q++) { const pv = q / 100; const yv = V.Y(Math.min(5, -Math.log(pv))); q > 1 ? ctx.lineTo(V.X(pv), yv) : ctx.moveTo(V.X(pv), yv); }
        ctx.strokeStyle = Lab.rgba(api.A, .9); ctx.lineWidth = 2; ctx.stroke();
        const pv = S.dp[0], lv = -Math.log(pv);
        g.line(ctx, V.X(pv), V.Y(0), V.X(pv), V.Y(Math.min(5, lv)), 'rgba(255,255,255,.3)', 1, [3, 3]);
        g.glow(ctx, V.X(pv), V.Y(Math.min(5, lv)), 24, api.A, .7); g.circle(ctx, V.X(pv), V.Y(Math.min(5, lv)), 5, '#fff');
        g.text(ctx, `−ln ${pv.toFixed(2)} = ${lv.toFixed(2)}`, V.X(pv) + 12, V.Y(Math.min(5, lv)) - 12, { size: 12.5, font: 'mono', color: C.fg });
        ctx.globalAlpha = 1;
        if (S.ro) { S.ro.set('p', (pv * 100).toFixed(1) + '%'); S.ro.set('l', lv.toFixed(3), lv < .3 ? 'good' : lv > 2 ? 'bad' : ''); }
      }
      api.cap.textContent = step >= 3 ? `T = ${S.T.toFixed(2)} · softmax(z / T)` : step >= 1 ? 'e^z → 归一化' : 'logits z（示意）';
    };
    return S;
  },
});
})();
