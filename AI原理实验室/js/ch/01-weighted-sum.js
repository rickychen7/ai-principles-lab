/* 01 · 小学 · 加权求和 — one running example: a term grade = weighted sum of three scores */
Lab.chapter('weighted-sum', {
  learn: ['总评成绩怎么算', '权重 = 在乎程度', '及格线 = 偏置', '一个神经元'],
  takeaway: '一个神经元 = 把输入乘上权重、加起来、过一道门槛。GPT 里有几十亿个这样的小学算术。',
  steps: [
    {
      title: '期末总评，就是一次加权求和',
      body: `<p>老师说：作业占 20%，期中占 30%，期末占 50%。你的三项成绩是 85、62、48。</p>
             <p>总评 = 每项成绩 × 它的比重，再全部加起来。右边每条线有多粗，就代表那一项有多重要。</p>`,
      key: '先乘，再加。这一步叫“加权求和”，是神经网络里出现次数最多的运算。',
    },
    {
      title: '比重换一换，结果就变了',
      body: `<p>这些比重有个正式的名字：${Lab.term('weight')}。它代表“有多在乎这一项”。</p>
             <p>拖动下面的滑块。成绩一分没变，只是换了在乎的程度，总评就从不及格变成及格。</p>`,
      key: '模型“学到的东西”，全部存在权重里。训练，就是自动找到一组好的权重。',
      ui(el, S) {
        S.wSliders = ['作业', '期中', '期末'].map((n, i) => Lab.ui.slider(el, {
          label: `${n} 的权重 w${'₁₂₃'[i]}`, min: -0.5, max: 1, step: 0.01, value: S.w[i],
          fmt: v => v.toFixed(2), onInput: v => { S.w[i] = v; },
        }));
        Lab.ui.button(Lab.ui.row(el), { label: '恢复老师的比重', onClick: () => { [0.2, 0.3, 0.5].forEach((v, i) => { S.w[i] = v; S.wSliders[i].set(v); }); } });
      },
    },
    {
      title: '及格线：一道门槛',
      body: `<p>总评出来后，还要和及格线比一比：减去 60，大于 0 就“亮”，小于 0 就“灭”。</p>
             <p>这个被减掉的数，在神经网络里叫 ${Lab.term('bias')}。“比一比再决定亮不亮”的那一步，叫激活函数。</p>
             ${Lab.formula('y=f\\big(w_1x_1+w_2x_2+w_3x_3+b\\big)')}`,
      key: '加权求和给出一个分数，激活函数决定“要不要往下传、传多少”。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '及格线（偏置 b = −及格线）', min: 30, max: 90, step: 1, value: S.pass, fmt: v => v.toFixed(0), onInput: v => { S.pass = v; } });
        Lab.ui.seg(el, { options: [{ value: 'step', label: '阶跃：亮或灭' }, { value: 'relu', label: 'ReLU：超出多少传多少' }], value: S.act, onChange: v => { S.act = v; } });
      },
    },
    {
      title: '这就是一个神经元',
      body: `<p>把“作业、期中、期末”换成任意输入，把比重换成可以自动调整的数字——你就得到了一个 ${Lab.term('neuron')}。</p>
             <p>把很多神经元并排，就是一层；一层接一层，就是神经网络。后面所有章节，都是在这个零件上搭积木。</p>`,
      key: '神经元 = 加权求和 + 偏置 + 激活函数。',
      real: 'Qwen3-8B 大约有 82 亿个权重，每生成一个字，要做约 160 亿次这样的乘法和加法。',
    },
  ],

  setup(api) {
    const { ctx } = api, C = Lab.C, g = Lab.g;
    const S = {
      x: [85, 62, 48], w: [0.2, 0.3, 0.5], pass: 60, act: 'step',
      // animated (displayed) values
      dw: [0.2, 0.3, 0.5], dsum: 0, dzoom: 0, dbias: 0, dact: 0, flow: 0,
    };
    const names = ['作业', '期中', '期末'];
    const rnd = Lab.rng(3);
    // particles flowing along each wire
    const parts = Array.from({ length: 3 }, () => Array.from({ length: 14 }, () => rnd()));
    // background network for the final step (layer sizes)
    const NET = [4, 6, 6, 3];

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      const step = api.step;
      for (let i = 0; i < 3; i++) S.dw[i] = Lab.damp(S.dw[i], S.w[i], 8, dt);
      const sum = S.x.reduce((s, x, i) => s + x * S.dw[i], 0);
      S.dsum = Lab.damp(S.dsum, sum, 6, dt);
      S.dzoom = Lab.damp(S.dzoom, step >= 3 ? 1 : 0, 2.6, dt);
      S.dbias = Lab.damp(S.dbias, step >= 2 ? 1 : 0, 4, dt);
      S.dact = Lab.damp(S.dact, S.act === 'relu' ? 1 : 0, 6, dt);
      const z = S.dsum - S.pass;
      const on = z > 0;
      const out = S.act === 'relu' ? Math.max(0, z) : (on ? 1 : 0);

      // ---- geometry of the single neuron
      const cx = A.x + A.w * (mob ? .5 : .46), cy = A.y + A.h * .5;
      const span = Math.min(A.h * .62, mob ? A.h * .78 : 380);
      const inX = A.x + A.w * (mob ? .08 : .1), outX = A.x + A.w * (mob ? .5 : .62);
      const R0 = mob ? 22 : 34, RO = mob ? 34 : 54;

      // zoom-out transform for step 4: neuron shrinks into a network
      const zt = Lab.ease.inOut(Math.min(1, S.dzoom));
      const sc = Lab.lerp(1, .26, zt);
      // target slot: second-layer middle neuron of the background net
      const netX = i => A.x + A.w * (.12 + .76 * i / (NET.length - 1));
      const netY = (i, j) => cy + (j - (NET[i] - 1) / 2) * Math.min(64, A.h / (NET[i] + 1));
      const tx = Lab.lerp(0, netX(1) - outX * sc, zt) , ty = Lab.lerp(0, netY(1, 2) - cy * sc, zt);

      // ---- background network (fades in)
      if (zt > .01) {
        ctx.globalAlpha = zt;
        for (let i = 0; i < NET.length - 1; i++) for (let a = 0; a < NET[i]; a++) for (let b = 0; b < NET[i + 1]; b++) {
          const w = Math.sin(a * 3.1 + b * 1.7 + i * 2.3);
          g.line(ctx, netX(i), netY(i, a), netX(i + 1), netY(i + 1, b), Lab.rgba(w > 0 ? api.A : C.rose, .08 + .22 * Math.abs(w)), 1);
        }
        // pulses travelling through the network
        for (let i = 0; i < NET.length - 1; i++) for (let a = 0; a < NET[i]; a++) {
          const b = (a * 7 + i * 3) % NET[i + 1]; const u = (t * .45 + a * .17 + i * .31) % 1;
          const px = Lab.lerp(netX(i), netX(i + 1), u), py = Lab.lerp(netY(i, a), netY(i + 1, b), u);
          g.glow(ctx, px, py, 10, api.A, .5);
        }
        for (let i = 0; i < NET.length; i++) for (let j = 0; j < NET[i]; j++) {
          if (i === 1 && j === 2) continue;
          const act = .5 + .5 * Math.sin(t * 1.3 + i * 1.7 + j * 2.1);
          g.circle(ctx, netX(i), netY(i, j), 9, 'rgba(12,14,22,.9)', Lab.rgba(api.A, .25 + .5 * act), 1.2);
          g.circle(ctx, netX(i), netY(i, j), 3.2 * act, Lab.rgba(api.A, .9));
        }
        const labels = ['输入层', '隐藏层', '隐藏层', '输出层'];
        labels.forEach((l, i) => g.text(ctx, l, netX(i), cy + A.h * .42, { align: 'center', size: 12, color: C.fg3 }));
        ctx.globalAlpha = 1;
      }

      ctx.save();
      ctx.translate(tx, ty); ctx.scale(sc, sc);
      const fade = 1 - zt * .15;
      ctx.globalAlpha = fade;

      // ---- wires
      const ys = [cy - span / 2, cy, cy + span / 2];
      S.flow += dt;
      for (let i = 0; i < 3; i++) {
        const w = S.dw[i], col = w >= 0 ? api.A : C.rose, lw = 1 + Math.abs(w) * 14;
        const x1 = inX + R0, y1 = ys[i], x2 = outX - RO, y2 = cy;
        const mx = (x1 + x2) / 2;
        const grad = ctx.createLinearGradient(x1, 0, x2, 0);
        grad.addColorStop(0, Lab.rgba(col, .15)); grad.addColorStop(1, Lab.rgba(col, .55));
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.bezierCurveTo(mx, y1, mx, y2, x2, y2);
        ctx.strokeStyle = grad; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.stroke();
        // flowing particles, speed ∝ contribution
        const contrib = S.x[i] * w;
        const spd = .12 + Math.abs(contrib) / 120;
        parts[i].forEach((p0, k) => {
          const u = (p0 + S.flow * spd) % 1;
          const bx = (1 - u) ** 3 * x1 + 3 * (1 - u) ** 2 * u * mx + 3 * (1 - u) * u * u * mx + u ** 3 * x2;
          const by = (1 - u) ** 3 * y1 + 3 * (1 - u) ** 2 * u * y1 + 3 * (1 - u) * u * u * y2 + u ** 3 * y2;
          g.glow(ctx, bx, by, 4 + Math.abs(w) * 8, col, .7);
        });
        // contribution pill on wire
        if (!mob || sc === 1) {
          const u = .42, bx = (1 - u) ** 3 * x1 + 3 * (1 - u) ** 2 * u * mx + 3 * (1 - u) * u * u * mx + u ** 3 * x2;
          const by = (1 - u) ** 3 * y1 + 3 * (1 - u) ** 2 * u * y1 + 3 * (1 - u) * u * u * y2 + u ** 3 * y2;
          const label = `× ${w.toFixed(2)} = ${contrib.toFixed(1)}`;
          g.font(ctx, mob ? 11 : 12.5, 'mono'); const tw = ctx.measureText(label).width + 18;
          g.rrect(ctx, bx - tw / 2, by - 13, tw, 26, 13); ctx.fillStyle = 'rgba(10,11,18,.86)'; ctx.fill();
          ctx.strokeStyle = Lab.rgba(col, .45); ctx.lineWidth = 1; ctx.stroke();
          g.text(ctx, label, bx, by + .5, { align: 'center', size: mob ? 11 : 12.5, font: 'mono', color: C.fg });
        }
      }

      // ---- input nodes
      for (let i = 0; i < 3; i++) {
        const y = ys[i];
        g.glow(ctx, inX, y, R0 * 2, api.A, .12);
        g.circle(ctx, inX, y, R0, 'rgba(14,16,26,.92)', Lab.rgba(api.A, .5), 1.2);
        // score arc
        ctx.beginPath(); ctx.arc(inX, y, R0 - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * S.x[i] / 100);
        ctx.strokeStyle = Lab.rgba(api.A, .8); ctx.lineWidth = 2; ctx.stroke();
        g.text(ctx, String(S.x[i]), inX, y + 1, { align: 'center', size: mob ? 15 : 20, font: 'mono', color: C.fg, weight: 500 });
        g.text(ctx, step >= 1 ? `${names[i]} · x${'₁₂₃'[i]}` : names[i], inX, y - R0 - 14, { align: 'center', size: 12.5, color: C.fg3 });
      }

      // ---- output node
      const ringCol = S.dbias > .5 ? (on ? C.mint : C.rose) : api.A;
      g.glow(ctx, outX, cy, RO * 2.6, ringCol, .18 + (on && S.dbias > .5 ? .18 : 0));
      g.circle(ctx, outX, cy, RO, 'rgba(14,16,26,.94)', Lab.rgba(ringCol, .6), 1.5);
      ctx.beginPath(); ctx.arc(outX, cy, RO - 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Lab.clamp(S.dsum / 100, 0, 1));
      ctx.strokeStyle = ringCol; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke();
      // threshold tick on ring
      if (S.dbias > .02) {
        const a = -Math.PI / 2 + Math.PI * 2 * S.pass / 100;
        ctx.globalAlpha = fade * S.dbias;
        g.line(ctx, outX + Math.cos(a) * (RO - 14), cy + Math.sin(a) * (RO - 14), outX + Math.cos(a) * (RO + 8), cy + Math.sin(a) * (RO + 8), C.fg, 2);
        g.text(ctx, `及格线 ${S.pass}`, outX + Math.cos(a) * (RO + 22), cy + Math.sin(a) * (RO + 22), { align: Math.cos(a) > .2 ? 'left' : Math.cos(a) < -.2 ? 'right' : 'center', size: 11.5, color: C.fg2 });
        ctx.globalAlpha = fade;
      }
      g.text(ctx, S.dsum.toFixed(1), outX, cy - 4, { align: 'center', size: mob ? 20 : 28, font: 'mono', weight: 500, color: C.fg });
      g.text(ctx, '总评 Σ wx', outX, cy + (mob ? 16 : 22), { align: 'center', size: 11.5, color: C.fg3 });

      // ---- activation stage (step 3+)
      if (S.dbias > .02) {
        ctx.globalAlpha = fade * S.dbias;
        const px = outX + RO + (mob ? 18 : 50), pw = mob ? 74 : 150, ph = mob ? 64 : 110, py = cy - ph / 2;
        g.arrow(ctx, outX + RO + 6, cy, px - 6, cy, C.fg3, 1.2, 7);
        g.rrect(ctx, px, py, pw, ph, 14); ctx.fillStyle = 'rgba(12,14,22,.8)'; ctx.fill(); ctx.strokeStyle = C.hair; ctx.stroke();
        // activation curve over z ∈ [-40, 40]
        const X = z0 => px + 12 + (z0 + 40) / 80 * (pw - 24);
        const Yv = v => py + ph - 14 - v * (ph - 30);
        g.line(ctx, X(0), py + 10, X(0), py + ph - 10, C.fg4, 1, [3, 3]);
        ctx.beginPath();
        for (let k = 0; k <= 60; k++) {
          const zz = -40 + 80 * k / 60;
          const v = (1 - S.dact) * (zz > 0 ? 1 : 0) + S.dact * Math.max(0, zz) / 40;
          k ? ctx.lineTo(X(zz), Yv(v)) : ctx.moveTo(X(zz), Yv(v));
        }
        ctx.strokeStyle = C.fg2; ctx.lineWidth = 1.6; ctx.stroke();
        const zc = Lab.clamp(z, -40, 40), vz = (1 - S.dact) * (zc > 0 ? 1 : 0) + S.dact * Math.max(0, zc) / 40;
        g.glow(ctx, X(zc), Yv(vz), 16, on ? C.mint : C.rose, .7);
        g.circle(ctx, X(zc), Yv(vz), 4, '#fff');
        g.text(ctx, S.act === 'relu' ? 'ReLU' : '阶跃', px + 12, py + 14, { size: 11, color: C.fg3 });
        // final output bulb
        const bx = px + pw + (mob ? 20 : 44);
        if (bx < A.x + A.w + 40) {
          g.arrow(ctx, px + pw + 6, cy, bx - 18, cy, C.fg3, 1.2, 7);
          const lit = S.act === 'relu' ? Lab.clamp(out / 40, 0, 1) : out;
          g.glow(ctx, bx, cy, 60, on ? C.mint : C.rose, .12 + .5 * lit);
          g.circle(ctx, bx, cy, 13, on ? Lab.rgba(C.mint, .25 + .7 * lit) : 'rgba(255,143,163,.12)', on ? C.mint : C.rose, 1.4);
          g.text(ctx, S.act === 'relu' ? out.toFixed(1) : (on ? '及格' : '不及格'), bx, cy + 30, { align: 'center', size: 12, color: on ? C.mint : C.rose });
        }
        ctx.globalAlpha = fade;
      }
      ctx.restore();

      api.cap.textContent = `Σ = ${S.x.map((x, i) => `${x}×${S.dw[i].toFixed(2)}`).join(' + ')}${S.dbias > .5 ? ` − ${S.pass}` : ''}`;
    };
    return S;
  },
});
