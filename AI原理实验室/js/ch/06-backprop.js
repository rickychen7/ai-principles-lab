/* 06 · 大学 · 链式法则 — one tiny network: x → ×w₁ → ReLU → ×w₂ → (ŷ−y)² */
(() => {
const X = 2, Y = 4, LR = .02;
const forward = (w1, w2) => { const a = w1 * X, h = Math.max(0, a), yh = w2 * h, L = (yh - Y) ** 2; return { a, h, yh, L }; };
const backward = (w1, w2) => {
  const f = forward(w1, w2);
  const dL = 2 * (f.yh - Y);           // ∂L/∂ŷ
  const dw2 = dL * f.h;                // ∂ŷ/∂w₂ = h
  const dh = dL * w2;                  // ∂ŷ/∂h  = w₂
  const da = dh * (f.a > 0 ? 1 : 0);   // ∂h/∂a  = 1 or 0
  const dw1 = da * X;                  // ∂a/∂w₁ = x
  return { ...f, dL, dw2, dh, da, dw1 };
};

Lab.chapter('backprop', {
  learn: ['前向：算出误差', '每一环的放大倍数', '链式法则往回乘', '更新，重复'],
  takeaway: '反向传播 = 从误差出发，把每一环的局部导数一路乘回去。每个参数都由此知道自己该往哪边改、改多少。',
  steps: [
    {
      title: '前向：从输入一路算到误差',
      body: `<p>一个最小的两层网络：输入 ${Lab.tex('x=2')}，乘 ${Lab.tex('w_1')}，过 ReLU，再乘 ${Lab.tex('w_2')}，得到预测 ${Lab.tex('\\hat y')}。正确答案是 ${Lab.tex('y=4')}。</p>
             <p>预测和答案差多少？用第 2 章的平方误差算出损失 ${Lab.tex('L')}。光点从左往右，就是“前向传播”。</p>`,
      key: '前向传播 = 按顺序算一遍，得到预测和损失。',
    },
    {
      title: '每一环，只需要知道自己的“放大倍数”',
      body: `<p>问题是：${Lab.tex('w_1')} 稍微变大一点，${Lab.tex('L')} 会怎么变？它离 L 隔了好几环，看起来很难。</p>
             <p>但每一环单独看都很简单：乘法环节的放大倍数就是另一个乘数；ReLU 在正数区放大倍数是 1；平方误差是 ${Lab.tex('2(\\hat y-y)')}。这叫局部导数。</p>`,
      key: '复杂的问题拆成一串简单的环节，每环只看自己。',
    },
    {
      title: '链式法则：把放大倍数一路乘回去',
      body: `<p>${Lab.term('chain')}说：整条链的放大倍数，等于每一环的放大倍数相乘。</p>
             ${Lab.formula('\\frac{\\partial L}{\\partial w_1}=\\frac{\\partial L}{\\partial \\hat y}\\cdot\\frac{\\partial \\hat y}{\\partial h}\\cdot\\frac{\\partial h}{\\partial a}\\cdot\\frac{\\partial a}{\\partial w_1}')}
             <p>从 L 出发往回走，边走边乘，每个参数都拿到了自己的梯度。这就是 ${Lab.term('backprop')}。</p>`,
      key: '往回走一遍的代价，和往前算一遍差不多——几十亿个参数的梯度，一次就能全部算完。',
    },
    {
      title: '更新一步，再来一遍',
      body: `<p>每个参数沿着自己梯度的反方向挪一小步（第 3 章），然后重新前向、反向、更新……</p>
             <p>按下训练，看损失一路降到接近 0。这个循环，就是神经网络训练的全部。</p>`,
      key: '前向 → 算损失 → 反向 → 更新。重复几百万次，就是一个大模型。',
      real: 'PyTorch / MLX 会自动完成反向传播（autograd）。你只写前向，框架帮你把整条链的梯度算好。',
      ui(el, S) {
        const r = Lab.ui.row(el);
        Lab.ui.button(r, { label: '▶ 自动训练', primary: true, onClick: () => { S.auto = true; if (S.phase === 'idle') S.cycle(); } });
        Lab.ui.button(r, { label: '训练一步', onClick: () => { S.auto = false; if (S.phase === 'idle') S.cycle(); } });
        Lab.ui.button(r, { label: '重置', onClick: () => S.reset() });
        S.ro = Lab.ui.readouts(el, [['w1', 'w₁'], ['w2', 'w₂'], ['L', '损失 L']]);
      },
    },
  ],

  setup(api) {
    const { ctx } = api, C = Lab.C, g = Lab.g;
    const S = { w1: .8, w2: .6, fwd: 0, bwd: 0, phase: 'idle', auto: false, hist: [], it: 0, showLocal: 0, showGrad: 0 };
    S.reset = () => { S.w1 = .8; S.w2 = .6; S.hist = []; S.it = 0; S.auto = false; S.phase = 'idle'; S.fwd = 4; S.bwd = 4; };
    S.cycle = () => { S.phase = 'fwd'; S.fwd = 0; S.bwd = 0; };
    S.step = i => {
      if (i === 0) { S.phase = 'fwd'; S.fwd = 0; S.bwd = 0; S.auto = false; }
      if (i === 2) { S.phase = 'bwd'; S.fwd = 4; S.bwd = 0; S.auto = false; }
      if (i === 1) { S.fwd = 4; S.phase = 'idle'; }
    };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile, step = api.step;
      const spd = step === 3 && S.auto ? 9 : 3.2;
      if (S.phase === 'fwd') { S.fwd += dt * spd; if (S.fwd >= 4) { S.fwd = 4; S.phase = step >= 2 ? 'bwd' : (step === 0 ? 'hold' : 'idle'); S.hold = 0; } }
      else if (S.phase === 'bwd') { S.bwd += dt * spd; if (S.bwd >= 4) { S.bwd = 4; S.phase = 'idle'; if (step === 3) { const b = backward(S.w1, S.w2); S.w1 -= LR * b.dw1; S.w2 -= LR * b.dw2; S.it++; S.hist.push(b.L); if (S.hist.length > 120) S.hist.shift(); if (S.auto && b.L > 1e-4) setTimeout(() => S.phase === 'idle' && S.cycle(), 60); else S.auto = false; } } }
      else if (S.phase === 'hold') { S.hold += dt; if (S.hold > 1.6) { S.fwd = 0; S.phase = 'fwd'; } }
      S.showLocal = Lab.damp(S.showLocal, step >= 1 ? 1 : 0, 4, dt);
      S.showGrad = Lab.damp(S.showGrad, step >= 2 ? 1 : 0, 4, dt);

      const b = backward(S.w1, S.w2);
      // ---- layout: 5 value nodes in a row
      const names = ['x', 'a', 'h', 'ŷ', 'L'];
      const vals = [X, b.a, b.h, b.yh, b.L];
      const grads = [null, b.da, b.dh, b.dL, 1];
      const n = 5, cy = A.y + A.h * (step >= 3 ? .38 : .48);
      const xs = names.map((_, i) => A.x + 30 + (A.w - 60) * i / (n - 1));
      const R = mob ? 17 : 28;
      const ops = ['× w₁', 'ReLU', '× w₂', '(ŷ − y)²'];
      const local = [`∂a/∂w₁ = x = ${X}`, `∂h/∂a = ${b.a > 0 ? 1 : 0}`, `∂ŷ/∂h = w₂ = ${S.w2.toFixed(2)}`, `∂L/∂ŷ = 2(ŷ−y) = ${b.dL.toFixed(2)}`];

      // edges
      for (let i = 0; i < n - 1; i++) {
        const x1 = xs[i] + R, x2 = xs[i + 1] - R;
        g.line(ctx, x1, cy, x2, cy, 'rgba(255,255,255,.16)', 1.4);
        // forward pulse
        const fp = S.fwd - i; if (fp > 0 && fp < 1) { const px = Lab.lerp(x1, x2, Lab.ease.inOut(fp)); g.glow(ctx, px, cy, 22, api.A, .9); g.circle(ctx, px, cy, 3, '#fff'); }
        if (S.fwd >= i + 1) g.line(ctx, x1, cy, x2, cy, Lab.rgba(api.A, .55), 1.6);
        // backward pulse (from right to left): edge i is traversed when bwd in [n-2-i, n-1-i]
        const bp = S.bwd - (n - 2 - i); if (bp > 0 && bp < 1) { const px = Lab.lerp(x2, x1, Lab.ease.inOut(bp)); g.glow(ctx, px, cy + 8, 22, C.mint, .9); g.circle(ctx, px, cy + 8, 3, '#fff'); }
        if (S.bwd >= n - 1 - i) g.line(ctx, x1, cy + 8, x2, cy + 8, Lab.rgba(C.mint, .45), 1.4, [4, 4]);
        // op label
        const mx = (x1 + x2) / 2;
        g.text(ctx, ops[i], mx, cy - (mob ? 14 : 18), { align: 'center', size: mob ? 11 : 13, font: 'mono', color: C.fg2 });
        // local derivative pill
        if (S.showLocal > .02 && !mob) {
          ctx.globalAlpha = S.showLocal;
          const lab = local[i]; g.font(ctx, 11.5, 'mono'); const tw = ctx.measureText(lab).width + 16;
          const ly = cy + R + 44;
          g.rrect(ctx, mx - tw / 2, ly - 12, tw, 24, 12); ctx.fillStyle = 'rgba(10,11,18,.85)'; ctx.fill(); ctx.strokeStyle = Lab.rgba(C.mint, .3); ctx.lineWidth = 1; ctx.stroke();
          g.text(ctx, lab, mx, ly, { align: 'center', size: 11.5, font: 'mono', color: C.mint });
          ctx.globalAlpha = 1;
        } else if (S.showLocal > .02 && mob) {
          ctx.globalAlpha = S.showLocal;
          g.text(ctx, local[i].split(' = ').slice(-1)[0], mx, cy + 26, { align: 'center', size: 10.5, font: 'mono', color: C.mint });
          ctx.globalAlpha = 1;
        }
      }
      // parameter pills (w1 above edge 0, w2 above edge 2)
      [[0, 'w₁', S.w1, b.dw1], [2, 'w₂', S.w2, b.dw2]].forEach(([e, nm, v, gv]) => {
        const mx = (xs[e] + xs[e + 1]) / 2, py = cy - (mob ? 62 : 92);
        g.line(ctx, mx, py + 14, mx, cy - (mob ? 26 : 32), 'rgba(255,255,255,.18)', 1, [2, 3]);
        const lab = `${nm} = ${v.toFixed(2)}`; g.font(ctx, mob ? 11.5 : 14, 'mono'); const tw = ctx.measureText(lab).width + 22;
        g.rrect(ctx, mx - tw / 2, py - 15, tw, 30, 15); ctx.fillStyle = Lab.rgba(api.A, .12); ctx.fill(); ctx.strokeStyle = Lab.rgba(api.A, .55); ctx.lineWidth = 1.2; ctx.stroke();
        g.text(ctx, lab, mx, py, { align: 'center', size: mob ? 11.5 : 14, font: 'mono', color: C.fg });
        // gradient reaches parameter at the end of the backward pass
        const reached = S.bwd >= (e === 0 ? 4 : 2);
        if (S.showGrad > .02 && reached) {
          ctx.globalAlpha = S.showGrad;
          g.text(ctx, `∂L/∂${nm} = ${gv.toFixed(2)}`, mx, py - 28, { align: 'center', size: mob ? 11 : 13, font: 'mono', color: C.mint });
          ctx.globalAlpha = 1;
        }
      });
      // nodes
      for (let i = 0; i < n; i++) {
        const lit = S.fwd >= i - .02 || i === 0;
        const isL = i === n - 1;
        const col = isL ? C.rose : api.A;
        g.glow(ctx, xs[i], cy, R * 2.4, col, lit ? .22 : .05);
        g.circle(ctx, xs[i], cy, R, 'rgba(12,13,22,.94)', Lab.rgba(col, lit ? .7 : .2), 1.4);
        g.text(ctx, lit ? vals[i].toFixed(2) : '?', xs[i], cy + .5, { align: 'center', size: mob ? 11 : 14, font: 'mono', weight: 500, color: lit ? C.fg : C.fg3 });
        g.text(ctx, names[i], xs[i], cy + R + 14, { align: 'center', size: mob ? 12 : 14, font: 'serif', italic: true, color: C.fg3 });
        // node gradient
        if (S.showGrad > .02 && grads[i] != null && S.bwd >= n - 1 - i) {
          ctx.globalAlpha = S.showGrad;
          g.text(ctx, mob ? `∂${grads[i].toFixed(1)}` : `∂L/∂${names[i]} = ${grads[i].toFixed(2)}`, xs[i], cy + R + (mob ? 46 : 82), { align: 'center', size: mob ? 10 : 12.5, font: 'mono', color: C.mint });
          ctx.globalAlpha = 1;
        }
      }
      // target y
      g.text(ctx, `目标 y = ${Y}`, xs[4], cy - R - (mob ? 44 : 60), { align: 'center', size: mob ? 11 : 13, color: C.fg3 });

      // ---- loss history (step 4)
      if (step >= 3) {
        const V = Lab.view({ x: A.x + 40, y: A.y + A.h * .66, w: A.w - 60, h: A.h * .26 }, 0, Math.max(30, S.hist.length), 0, Math.max(4, S.hist[0] || 4));
        g.axes(ctx, V, { xt: [], yt: [], xl: `训练步数 → ${S.it}`, yl: '损失 L' });
        if (S.hist.length > 1) {
          ctx.beginPath(); S.hist.forEach((v, i) => i ? ctx.lineTo(V.X(i), V.Y(v)) : ctx.moveTo(V.X(i), V.Y(v)));
          ctx.strokeStyle = C.rose; ctx.lineWidth = 2; ctx.stroke();
          const lx = V.X(S.hist.length - 1), ly = V.Y(S.hist[S.hist.length - 1]); g.glow(ctx, lx, ly, 18, C.rose, .7); g.circle(ctx, lx, ly, 3.5, '#fff');
        }
        if (S.ro) { S.ro.set('w1', S.w1.toFixed(3)); S.ro.set('w2', S.w2.toFixed(3)); S.ro.set('L', b.L.toFixed(4), b.L < .01 ? 'good' : ''); }
      }
      api.cap.textContent = `ŷ = w₂·ReLU(w₁·x) = ${b.yh.toFixed(3)}   L = ${b.L.toFixed(4)}`;
    };
    return S;
  },
});
})();
