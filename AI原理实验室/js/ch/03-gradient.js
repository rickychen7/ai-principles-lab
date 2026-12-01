/* 高中 · 导数与下山 — one example: a ball on an error curve, then on an error surface */
(() => {
const f = x => .1 * x ** 4 - .08 * x ** 3 - .85 * x * x + .25 * x + 3;
const df = x => .4 * x ** 3 - .24 * x * x - 1.7 * x + .25;
const X0 = -3.2, X1 = 3.6, Y0 = 0, Y1 = 7;
// 2D surface for the last step: a tilted, elongated bowl
const ROT = .55, cr = Math.cos(ROT), sr = Math.sin(ROT);
const F2 = (a, b) => { const u = cr * a + sr * b, v = -sr * a + cr * b; return .5 * u * u + 2.2 * v * v + .25 * Math.sin(a * 2) * Math.cos(b * 2); };
const G2 = (a, b) => { const e = 1e-4; return [(F2(a + e, b) - F2(a - e, b)) / (2 * e), (F2(a, b + e) - F2(a, b - e)) / (2 * e)]; };

Lab.chapter('gradient', {
  learn: ['斜率 = 导数', '往下坡走一步', '学习率', '很多参数 = 梯度'],
  takeaway: '导数告诉你哪边是下坡；沿着它走一小步，再看一眼，再走一步——这就是所有神经网络的训练方法。',
  steps: [
    {
      title: '斜率：脚下的坡有多陡',
      body: `<p>这条曲线是上一章的“误差”，横轴是某个参数。我们站在曲线上某一点，看不见全貌，只能感受脚下的坡。</p>
             <p>切线的斜率就是这一点的导数 ${Lab.tex("f'(x)")}。斜率为正，往右是上坡；为负，往右是下坡。</p>`,
      key: '导数 = 这一点的坡度。它的正负，直接告诉你该往哪边走。',
      ui(el, S) { S.xS = Lab.ui.slider(el, { label: '你站在哪里 x', min: X0 + .2, max: X1 - .2, step: .01, value: S.x, fmt: v => v.toFixed(2), onInput: v => { S.x = v; S.trail = []; S.running = false; } }); },
    },
    {
      title: '往下坡挪一小步',
      body: `<p>规则只有一条：沿着斜率的反方向，走一小步。</p>
             ${Lab.formula("x \\leftarrow x - \\eta\\, f'(x)")}
             <p>${Lab.tex('\\eta')}（读作 eta）是步长，也叫 ${Lab.term('lr')}。坡越陡，迈得越大；接近谷底时坡变缓，步子自然变小。</p>`,
      key: '不需要知道谷底在哪——只要每一步都往下，就会越来越低。',
      ui(el, S) {
        const r = Lab.ui.row(el);
        Lab.ui.button(r, { label: '走一步', primary: true, onClick: () => S.stepOnce() });
        Lab.ui.button(r, { label: '连续走', onClick: () => { S.running = true; } });
        Lab.ui.button(r, { label: '回到起点', onClick: () => S.reset() });
      },
    },
    {
      title: '学习率：步子迈多大',
      body: `<p>同一个起点，换三种步长试试。</p>
             <p><b>太小</b>：稳，但慢得要命。<b>合适</b>：几步就到谷底。<b>太大</b>：一步跨过谷底，在两边来回弹，甚至越弹越远——训练“发散”了。</p>`,
      key: `学习率是训练里最重要的一个旋钮。第 ${Lab.byId.training.n} 章会在真实训练里再见到它。`,
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: .04, label: '太小 0.04' }, { value: .3, label: '合适 0.3' }, { value: 1.15, label: '太大 1.15' }], value: S.lr, onChange: v => { S.lr = v; S.reset(); S.running = true; } });
      },
    },
    {
      title: '两个参数：沿着梯度下山',
      body: `<p>真实模型有很多参数。对每个参数各求一次导数（偏导数），排成一个箭头，就是 ${Lab.term('gradient')} ${Lab.tex('\\nabla L')}。</p>
             <p>梯度指向“上坡最陡”的方向，所以我们反着走。图里的等高线像地图：小球总是垂直于等高线往下滚。</p>
             ${Lab.formula('\\theta \\leftarrow \\theta - \\eta\\,\\nabla L(\\theta)')}`,
      key: '从 2 个参数到 80 亿个参数，公式一个字都不用改。',
      real: '实际训练用的是改进版：Adam 会给每个参数单独调步长；DeepSeek-V4 的大部分参数用 Muon 优化器。但核心仍是“沿负梯度走一步”。',
      ui(el, S) {
        const r = Lab.ui.row(el);
        Lab.ui.button(r, { label: '▶ 换个起点出发', primary: true, onClick: () => S.launch2() });
      },
    },
  ],

  setup(api) {
    const { ctx } = api, C = Lab.C, g = Lab.g;
    const S = { x: .5, dx: .5, trail: [], running: false, lr: .3, acc: 0, diverged: false, show2: 0 };
    const START = .5;
    S.reset = () => { S.x = START; S.dx = START; S.trail = []; S.running = false; S.diverged = false; S.xS && S.xS.set(S.x); };
    S.stepOnce = () => {
      if (S.diverged) return;
      S.trail.push(S.x);
      S.x = S.x - S.lr * df(S.x);
      if (S.x < X0 - .3 || S.x > X1 + .3 || !isFinite(S.x)) { S.diverged = true; S.running = false; S.x = Lab.clamp(S.x, X0 - .3, X1 + .3); }
      S.xS && S.xS.set(Lab.clamp(S.x, X0 + .2, X1 - .2));
    };
    // 2D state
    const r2 = Lab.rng(11);
    S.p = [2.6, 1.9]; S.path = [S.p.slice()];
    S.launch2 = () => { const a = r2() * 6.28; S.p = [Math.cos(a) * 2.8, Math.sin(a) * 2.2]; S.path = [S.p.slice()]; };

    const buildContours = (V, N) => {
      const dpr = api.cv.dpr, off = document.createElement('canvas');
      off.width = Math.ceil((V.w + 4) * dpr); off.height = Math.ceil((V.h + 4) * dpr);
      const o = off.getContext('2d'); o.setTransform(dpr, 0, 0, dpr, 2 * dpr, 2 * dpr);
      const cell = V.w / N, val = new Float32Array((N + 1) * (N + 1));
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) val[j * (N + 1) + i] = F2(V.ix(V.x + i * cell), V.iy(V.y + j * cell));
      const levels = [.15, .4, .8, 1.4, 2.2, 3.2, 4.5, 6, 8, 10.5];
      o.lineWidth = 1;
      levels.forEach((lv, li) => {
        o.strokeStyle = Lab.rgba(li < 3 ? api.A : api.A2, .12 + .5 * (1 - li / levels.length));
        o.beginPath();
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const v00 = val[j * (N + 1) + i] - lv, v10 = val[j * (N + 1) + i + 1] - lv, v01 = val[(j + 1) * (N + 1) + i] - lv, v11 = val[(j + 1) * (N + 1) + i + 1] - lv;
          const pts = [];
          const ed = (va, vb, xa, ya, xb, yb) => { if ((va < 0) !== (vb < 0)) { const u = va / (va - vb); pts.push([xa + (xb - xa) * u, ya + (yb - ya) * u]); } };
          const x0 = i * cell, y0 = j * cell, x1 = x0 + cell, y1 = y0 + cell;
          ed(v00, v10, x0, y0, x1, y0); ed(v10, v11, x1, y0, x1, y1); ed(v11, v01, x1, y1, x0, y1); ed(v01, v00, x0, y1, x0, y0);
          if (pts.length >= 2) { o.moveTo(pts[0][0], pts[0][1]); o.lineTo(pts[1][0], pts[1][1]); }
          if (pts.length === 4) { o.moveTo(pts[2][0], pts[2][1]); o.lineTo(pts[3][0], pts[3][1]); }
        }
        o.stroke();
      });
      return off;
    };

    S.step = (i, prev) => {
      if (i === 1 && prev === 0) { S.trail = []; S.running = false; }
      if (i === 2) { S.reset(); S.running = true; }
      if (i !== 2 && i !== 1) S.running = false;
    };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile, step = api.step;
      S.show2 = Lab.damp(S.show2, step >= 3 ? 1 : 0, 3.5, dt);
      const s1 = 1 - S.show2;
      if (S.running) { S.acc += dt; const every = step === 2 ? .32 : .26; while (S.acc > every) { S.acc -= every; S.stepOnce(); if (S.trail.length > 60) S.running = false; } }
      S.dx = Lab.damp(S.dx, S.x, 9, dt);

      // ===== 1D curve =====
      if (s1 > .01) {
        ctx.globalAlpha = s1;
        const V = Lab.view({ x: A.x + 30, y: A.y + 20, w: A.w - 40, h: A.h - 50 }, X0, X1, Y0, Y1);
        g.axes(ctx, V, { xt: [-3, -2, -1, 0, 1, 2, 3], yt: [], xl: '参数 x →', yl: '误差 f(x)' });
        // area under curve
        const grad = ctx.createLinearGradient(0, V.y, 0, V.y + V.h);
        grad.addColorStop(0, Lab.rgba(api.A, .18)); grad.addColorStop(1, Lab.rgba(api.A, 0));
        ctx.beginPath(); ctx.moveTo(V.X(X0), V.Y(0));
        for (let i = 0; i <= 200; i++) { const x = X0 + (X1 - X0) * i / 200; ctx.lineTo(V.X(x), V.Y(Math.min(Y1, f(x)))); }
        ctx.lineTo(V.X(X1), V.Y(0)); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
        ctx.beginPath();
        for (let i = 0; i <= 200; i++) { const x = X0 + (X1 - X0) * i / 200; const y = V.Y(Math.min(Y1, f(x))); i ? ctx.lineTo(V.X(x), y) : ctx.moveTo(V.X(x), y); }
        ctx.strokeStyle = Lab.rgba(api.A, .9); ctx.lineWidth = 2; ctx.stroke();

        // trail of previous steps
        S.trail.forEach((x, i) => {
          const nx = i + 1 < S.trail.length ? S.trail[i + 1] : S.x;
          const a = .25 + .55 * (i + 1) / S.trail.length;
          const x1 = V.X(x), y1 = V.Y(Math.min(Y1, f(x))), x2 = V.X(Lab.clamp(nx, X0, X1)), y2 = V.Y(Math.min(Y1, f(Lab.clamp(nx, X0, X1))));
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo((x1 + x2) / 2, Math.min(y1, y2) - 30, x2, y2);
          ctx.strokeStyle = `rgba(255,255,255,${a * .45})`; ctx.lineWidth = 1; ctx.setLineDash([3, 4]); ctx.stroke(); ctx.setLineDash([]);
          g.circle(ctx, x1, y1, 3, `rgba(255,255,255,${a})`);
        });

        // tangent + slope
        const x = Lab.clamp(S.dx, X0, X1), y = f(x), s = df(x);
        const bx = V.X(x), by = V.Y(Math.min(Y1, y));
        const L = 1.1, ux = 1 / Math.hypot(1, s * V.sy / V.sx);
        const tx1 = bx - L * 80 * ux, tx2 = bx + L * 80 * ux;
        const ty = px => by - (px - bx) * s * V.sy / V.sx;
        g.line(ctx, tx1, ty(tx1), tx2, ty(tx2), 'rgba(255,255,255,.55)', 1.3);
        // downhill arrow
        const dir = -Math.sign(s) || 1, ax = bx + dir * 56 * ux, ay = ty(ax);
        if (Math.abs(s) > .02) g.arrow(ctx, bx, by, ax, ay, C.mint, 2.2, 9);
        g.glow(ctx, bx, by, 34, api.A, .55);
        const bg = ctx.createRadialGradient(bx - 3, by - 4, 1, bx, by, 9); bg.addColorStop(0, '#fff'); bg.addColorStop(1, api.A);
        g.circle(ctx, bx, by - 0, 8, bg);
        // labels
        { const lab = `斜率 f'(x) = ${s.toFixed(2)}`; g.font(ctx, mob ? 12 : 13, 'mono'); const tw = ctx.measureText(lab).width + 20;
          g.rrect(ctx, bx - tw / 2, by - 58, tw, 26, 13); ctx.fillStyle = 'rgba(10,11,18,.85)'; ctx.fill(); ctx.strokeStyle = Lab.rgba(api.A, .35); ctx.lineWidth = 1; ctx.stroke();
          g.text(ctx, lab, bx, by - 45, { align: 'center', size: mob ? 12 : 13, font: 'mono', color: C.fg }); }
        if (Math.abs(s) > .02) g.text(ctx, '下坡', ax + dir * 8, ay, { align: dir > 0 ? 'left' : 'right', size: 12, color: C.mint });
        if (S.diverged) g.text(ctx, '发散了：步子太大，冲出了画面', V.x + V.w / 2, V.y + 20, { align: 'center', size: 15, color: C.rose });
        if (step >= 1) g.text(ctx, `第 ${S.trail.length} 步 · η = ${S.lr}`, V.x + V.w, V.y + 4, { align: 'right', size: 12, font: 'mono', color: C.fg3 });
        ctx.globalAlpha = 1;
        api.cap.textContent = `f(x) = ${f(x).toFixed(3)}   x = ${x.toFixed(3)}`;
      }

      // ===== 2D contour map =====
      if (S.show2 > .01) {
        ctx.globalAlpha = S.show2;
        const sz = Math.min(A.w, A.h) - 20;
        const V = Lab.view({ x: A.x + (A.w - sz) / 2, y: A.y + (A.h - sz) / 2, w: sz, h: sz }, -3.4, 3.4, -3.4, 3.4, true);
        // contour lines: marching squares, cached to an offscreen canvas per size
        const key = `${V.x}|${V.y}|${V.w}|${api.A}`;
        if (S.ckey !== key) { S.ckey = key; S.cont = buildContours(V, mob ? 70 : 110); }
        ctx.drawImage(S.cont, V.x - 2, V.y - 2, V.w + 4, V.h + 4);
        // descend
        if (step >= 3) {
          const [ga, gb] = G2(S.p[0], S.p[1]);
          if (Math.hypot(ga, gb) > .02) {
            S.p[0] -= .09 * ga * Math.min(1, dt * 60) * .5; S.p[1] -= .09 * gb * Math.min(1, dt * 60) * .5;
            const last = S.path[S.path.length - 1]; if (Math.hypot(last[0] - S.p[0], last[1] - S.p[1]) > .03) S.path.push(S.p.slice());
          }
        }
        ctx.beginPath(); S.path.forEach(([a, b], i) => i ? ctx.lineTo(V.X(a), V.Y(b)) : ctx.moveTo(V.X(a), V.Y(b)));
        ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.6; ctx.stroke();
        const [ga, gb] = G2(S.p[0], S.p[1]); const gm = Math.hypot(ga, gb) || 1;
        const px = V.X(S.p[0]), py = V.Y(S.p[1]);
        const len = Math.min(70, 18 + gm * 14);
        g.arrow(ctx, px, py, px + ga / gm * len, py - gb / gm * len, 'rgba(255,255,255,.4)', 1.4, 8);
        g.arrow(ctx, px, py, px - ga / gm * len, py + gb / gm * len, C.mint, 2.2, 9);
        if (!mob) {
          g.text(ctx, '∇L 上坡', px + ga / gm * (len + 14), py - gb / gm * (len + 14), { align: 'center', size: 12, color: C.fg3 });
          g.text(ctx, '−∇L 下山', px - ga / gm * (len + 16), py + gb / gm * (len + 16), { align: 'center', size: 12, color: C.mint });
        }
        g.glow(ctx, px, py, 30, api.A, .6); g.circle(ctx, px, py, 6.5, '#fff');
        g.glow(ctx, V.X(0), V.Y(0), 40, api.A, .25);
        g.text(ctx, '参数 θ₁ →', V.x + V.w, V.y + V.h + 16, { align: 'right', size: 12, color: C.fg3 });
        g.text(ctx, '参数 θ₂ ↑', V.x, V.y - 12, { size: 12, color: C.fg3 });
        ctx.globalAlpha = 1;
        api.cap.textContent = `L(θ) = ${F2(S.p[0], S.p[1]).toFixed(3)}   |∇L| = ${gm.toFixed(3)}`;
      }
    };
    return S;
  },
});
})();
