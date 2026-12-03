/* 进阶 · 多元微分与梯度 — one loss landscape f(w, b): partial derivatives, the gradient arrow, directional derivative, gradient descent paths, why backprop is cheap */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  partial:  { name: '偏导数', def: '多个变量的函数里，固定其他变量、只动其中一个时的斜率。写作 ∂f/∂w。', ch: 'multivar' },
  gradvec:  { name: '梯度向量', def: '把所有偏导数排成一个向量 ∇f。它指向函数上升最快的方向，长度就是那个方向的坡度。', ch: 'multivar' },
  dirderiv: { name: '方向导数', def: '沿某个方向走一小步，函数变化多少。等于梯度和这个方向（单位向量）的点积。', ch: 'multivar' },
  contour:  { name: '等高线', def: '把函数值相同的点连成的线，像地图上的等高线。梯度永远垂直于等高线。', ch: 'multivar' },
});

// a slightly stretched, slightly tilted bowl: easy to see but not trivial
const A0 = 1, B0 = 4, Cc = 1.2;
const f = (w, b) => A0 * (w - .5) ** 2 + B0 * (b + .2) ** 2 + Cc * (w - .5) * (b + .2);
const gr = (w, b) => [2 * A0 * (w - .5) + Cc * (b + .2), 2 * B0 * (b + .2) + Cc * (w - .5)];
const R = 2;   // view: w, b ∈ [−R, R]

L.chapter('multivar', {
  learn: ['偏导数', '梯度是一支箭头', '方向导数', '沿梯度下山', '反向传播为什么快'],
  takeaway: '模型的损失是成千上万个参数的函数。梯度把所有偏导数排成一支箭头，指向上坡最陡的方向；训练就是不停地朝它的反方向迈小步。反向传播让算这支箭头只需要大约两三次前向计算。',
  steps: [
    {
      title: '偏导数：固定一个，只动另一个',
      body: `<p>第 ${Lab.byId.gradient.n} 章只有一个旋钮。真实的模型有很多个：先看两个，w 和 b。损失 f(w, b) 是一张起伏的“地形图”，颜色越深越低。</p>
             <p>${Lab.term('partial')}：把 b 固定住，只沿 w 方向切一刀，切出来的那条曲线的斜率，就是 ∂f/∂w。换个方向切，就是 ∂f/∂b。</p>`,
      key: '偏导数就是“只看一个旋钮时的导数”。几十亿个参数，就有几十亿个偏导数。',
      ui(el, S) {
        S.slW = Lab.ui.slider(el, { label: 'w', min: -R + .2, max: R - .2, step: .01, value: S.p[0], fmt: v => v.toFixed(2), onInput: v => { S.p[0] = v; } });
        S.slB = Lab.ui.slider(el, { label: 'b', min: -R + .2, max: R - .2, step: .01, value: S.p[1], fmt: v => v.toFixed(2), onInput: v => { S.p[1] = v; } });
        S.roP = Lab.ui.readouts(el, [['w', '∂f/∂w'], ['b', '∂f/∂b']]);
      },
    },
    {
      title: '梯度：把偏导数拼成一支箭头',
      body: `<p>两个偏导数排在一起，(∂f/∂w, ∂f/∂b)，就是一个二维向量——${Lab.term('gradvec')}。把它画在地形图上，它指向<b>上坡最陡</b>的方向，而且永远<b>垂直于</b>${Lab.term('contour')}。</p>
             ${Lab.formula('\\nabla f = \\left(\\frac{\\partial f}{\\partial w},\\ \\frac{\\partial f}{\\partial b}\\right)')}
             <p>在地形图上拖动白点，看箭头怎么变：越靠近谷底，箭头越短。</p>`,
      key: '谷底处梯度为 0——这就是“训练收敛”的数学含义。',
    },
    {
      title: '方向导数：往任意方向走一步',
      body: `<p>站在一点上，往任意一个方向 u 走一小步，函数变多少？答案是梯度和这个方向的点积——${Lab.term('dirderiv')}：</p>
             ${Lab.formula('D_u f = \\nabla f \\cdot u = \\lVert\\nabla f\\rVert\\cos\\theta')}
             <p>转动方向：和梯度同向时上升最快，反向时下降最快，垂直时不变（正好沿着等高线走）。</p>`,
      key: '这就证明了：想让损失下降最快，就该沿着“负梯度”方向走。梯度下降不是拍脑袋，是点积算出来的。',
      ui(el, S) { Lab.ui.slider(el, { label: '走的方向', min: 0, max: 360, step: 1, value: S.ang, fmt: v => `${v}°`, onInput: v => { S.ang = v; } }); },
    },
    {
      title: '沿着负梯度，一步步下山',
      body: `<p>每一步：算梯度，朝反方向走一小步（步长 = 学习率 × 梯度）。右边是网页实时算出的下山路线。</p>
             <p>这个山谷一个方向陡、一个方向缓。学习率大了，会在陡的方向上来回<b>震荡</b>；小了，在缓的方向上走得很慢。</p>`,
      key: 'Adam 这类优化器给每个参数单独调步长，正是为了对付这种“一个方向陡、一个方向缓”的山谷。',
      ui(el, S) { Lab.ui.slider(el, { label: '学习率', min: .02, max: .26, step: .005, value: S.lr, fmt: v => v.toFixed(3), onInput: v => { S.lr = v; } }); },
    },
    {
      title: '反向传播为什么快',
      body: `<p>最笨的求梯度办法：每个参数挨个“轻轻推一下”，看损失变多少。N 个参数就要算 <b>N + 1 次</b>前向。一个 80 亿参数的模型，算一次梯度要跑 80 亿次前向——不可能。</p>
             <p>第 ${Lab.byId.backprop.n} 章的反向传播用链式法则从后往前一次算完<b>所有</b>偏导数，代价大约只有<b>两三次</b>前向。拖动参数量，比一比。</p>`,
      key: '这就是深度学习能成立的数学前提：不管多少参数，梯度的代价都只是前向的常数倍。',
      ui(el, S) { Lab.ui.slider(el, { label: '参数量', min: 3, max: 12, step: .1, value: S.lgN, fmt: v => { const n = 10 ** v; return n >= 1e8 ? `${+(n / 1e8).toPrecision(2)} 亿` : n >= 1e4 ? `${+(n / 1e4).toPrecision(2)} 万` : String(Math.round(n)); }, onInput: v => { S.lgN = v; } }); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { p: [-1.3, .9], ang: 30, lr: .12, lgN: 9.9, drag: false, map: null, vis: [1, 0, 0, 0, 0] };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };

    const mapGeom = (A, mob, frac = .62) => { const s = Math.min(A.h - 40, A.w * (mob ? 1 : frac)); return { x: A.x, y: A.y + (A.h - s) / 2 - 10, s, X: w => A.x + (w + R) / (2 * R) * s, Y: b => A.y + (A.h - s) / 2 - 10 + (R - b) / (2 * R) * s }; };
    const drawMap = (M, cell = 6) => {
      const n = Math.ceil(M.s / cell);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const w = -R + (i + .5) / n * 2 * R, b = R - (j + .5) / n * 2 * R, v = f(w, b), k = Math.min(1, Math.sqrt(v) / 4.2);
        const band = Math.abs(((Math.sqrt(v) * 3) % 1) - .5) < .07;
        ctx.fillStyle = `rgba(${Math.round(L.lerp(40, 255, k))},${Math.round(L.lerp(70, 170, k))},${Math.round(L.lerp(150, 110, k))},${band ? .95 : .7})`;
        ctx.fillRect(M.x + i * cell, M.y + j * cell, cell + .5, cell + .5);
      }
      const mx = M.X(.5 - .0), my = M.Y(-.2); g.circle(ctx, mx, my, 4, null, '#fff', 1.2);
    };
    // drag the point on the map (steps 1–3)
    const pick = e => { if (!S.map || api.step > 2) return false; const r = api.el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, M = S.map; if (x < M.x || x > M.x + M.s || y < M.y || y > M.y + M.s) return false; S.p = [L.clamp((x - M.x) / M.s * 2 * R - R, -R + .2, R - .2), L.clamp(R - (y - M.y) / M.s * 2 * R, -R + .2, R - .2)]; S.slW && S.slW.set(S.p[0]); S.slB && S.slB.set(S.p[1]); return true; };
    const onDown = e => { if (pick(e)) S.drag = true; }, onMove = e => { if (S.drag) pick(e); }, onUp = () => { S.drag = false; };
    api.el.addEventListener('pointerdown', onDown); addEventListener('pointermove', onMove); addEventListener('pointerup', onUp);
    S.destroy = () => { api.el.removeEventListener('pointerdown', onDown); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      if (S.roP) { const gg = gr(...S.p); S.roP.set('w', gg[0].toFixed(2)); S.roP.set('b', gg[1].toFixed(2)); }
      [d0, d1, d2, d3, d4].forEach((fn, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; fn(A, t, mob); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['损失地形图 · 越深越低', '白点可以拖动 · 箭头 = 梯度', '方向导数 = 梯度 · 方向', `学习率 ${S.lr.toFixed(3)} · 路线由网页实时计算`, '求一次梯度要几次前向'][api.step] || '';
    };

    function d0(A, t, mob) {
      const M = mapGeom(A, mob, .5); S.map = M; drawMap(M, mob ? 5 : 6);
      const [w, b] = S.p, px = M.X(w), py = M.Y(b);
      g.line(ctx, M.x, py, M.x + M.s, py, L.rgba(C.gold, .8), 1.5, [5, 4]); g.line(ctx, px, M.y, px, M.y + M.s, L.rgba(C.cyan, .8), 1.5, [5, 4]);
      g.circle(ctx, px, py, 6, '#fff', '#000', 1);
      if (mob) return;
      // two slices
      const sx = A.x + M.s + 40, sw = A.x + A.w - sx, sh = (M.s - 40) / 2;
      [[0, C.gold, '固定 b，沿 w 切一刀', v => f(v, b), w, gr(w, b)[0]], [1, C.cyan, '固定 w，沿 b 切一刀', v => f(w, v), b, gr(w, b)[1]]].forEach(([i, col, nm, fn, cur, slope]) => {
        const V = L.view({ x: sx + 10, y: M.y + i * (sh + 40) + 20, w: sw - 20, h: sh - 20 }, -R, R, 0, 20);
        T(nm, sx, V.y - 12, { size: 12.5, color: col });
        ctx.beginPath(); for (let k = 0; k <= 80; k++) { const v = -R + k / 80 * 2 * R, y = V.Y(Math.min(20, fn(v))); k ? ctx.lineTo(V.X(v), y) : ctx.moveTo(V.X(v), y); } ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
        g.line(ctx, V.x, V.y + V.h, V.x + V.w, V.y + V.h, 'rgba(255,255,255,.15)', 1);
        const y0 = fn(cur), dx = .5; g.line(ctx, V.X(cur - dx), V.Y(y0 - slope * dx), V.X(cur + dx), V.Y(y0 + slope * dx), '#fff', 1.6);
        g.circle(ctx, V.X(cur), V.Y(Math.min(20, y0)), 4.5, '#fff');
        T(`斜率 = ${slope.toFixed(2)}`, V.x + V.w, V.y + 4, { align: 'right', size: 12, font: 'mono', color: col });
      });
    }
    function d1(A, t, mob) {
      const M = mapGeom(A, mob); S.map = M; drawMap(M, mob ? 5 : 6);
      for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) { const w = -R + i / 8 * 2 * R, b = R - j / 8 * 2 * R, gg = gr(w, b), l = Math.hypot(...gg), s = Math.min(1, l / 6) * 18 + 4; g.arrow(ctx, M.X(w), M.Y(b), M.X(w) + gg[0] / l * s, M.Y(b) - gg[1] / l * s, 'rgba(255,255,255,.35)', 1, 5); }
      const [w, b] = S.p, gg = gr(w, b), px = M.X(w), py = M.Y(b), sc = Math.min(M.s / (2 * R) * .25, M.s * .22 / (Math.hypot(...gg) || 1));
      g.arrow(ctx, px, py, px + gg[0] * sc, py - gg[1] * sc, C.gold, 2.6, 11);
      g.circle(ctx, px, py, 7, '#fff', '#000', 1);
      T(`∇f = (${gg[0].toFixed(2)}, ${gg[1].toFixed(2)})　长度 ${Math.hypot(...gg).toFixed(2)}`, M.x, M.y + M.s + 20, { size: mob ? 11 : 14, font: 'mono', color: C.gold });
    }
    function d2(A, t, mob) {
      const M = mapGeom(A, mob, .55); S.map = M; drawMap(M, mob ? 5 : 6);
      const [w, b] = S.p, gg = gr(w, b), px = M.X(w), py = M.Y(b), sc = M.s / (2 * R) * .22, a = S.ang * Math.PI / 180, u = [Math.cos(a), Math.sin(a)];
      const D = gg[0] * u[0] + gg[1] * u[1], gl = Math.hypot(...gg);
      g.arrow(ctx, px, py, px + gg[0] * sc, py - gg[1] * sc, L.rgba(C.gold, .55), 2, 9);
      const col = D > .05 ? C.red : D < -.05 ? C.mint : C.fg;
      g.arrow(ctx, px, py, px + u[0] * gl * sc, py - u[1] * gl * sc, col, 2.6, 11);
      g.circle(ctx, px, py, 7, '#fff', '#000', 1);
      if (mob) { T(`D = ${D.toFixed(2)}`, M.x, M.y + M.s + 20, { size: 12, font: 'mono', color: col }); return; }
      const x = A.x + M.s + 40, y = A.y + A.h * .25;
      T(`沿这个方向：变化率 ${D >= 0 ? '+' : ''}${D.toFixed(2)}`, x, y, { size: 18, font: 'serif', color: col });
      T(D > .05 ? '往上坡走' : D < -.05 ? '往下坡走' : '几乎不变：在沿等高线走', x, y + 30, { size: 13, color: C.fg2 });
      // cos curve
      const V = L.view({ x, y: y + 70, w: A.x + A.w - x - 10, h: 120 }, 0, 360, -gl * 1.1, gl * 1.1);
      g.line(ctx, V.x, V.Y(0), V.x + V.w, V.Y(0), 'rgba(255,255,255,.15)', 1);
      const ga = Math.atan2(gg[1], gg[0]) * 180 / Math.PI;
      ctx.beginPath(); for (let d = 0; d <= 360; d += 4) { const yy = V.Y(gl * Math.cos((d - ga) * Math.PI / 180)); d ? ctx.lineTo(V.X(d), yy) : ctx.moveTo(V.X(d), yy); } ctx.strokeStyle = C.gold; ctx.lineWidth = 1.6; ctx.stroke(); ctx.lineWidth = 1;
      g.circle(ctx, V.X(S.ang), V.Y(D), 5, col);
      T('0°', V.x, V.y + V.h + 14, { size: 10, font: 'mono', color: C.fg3 }); T('360°', V.x + V.w, V.y + V.h + 14, { align: 'right', size: 10, font: 'mono', color: C.fg3 });
    }
    function d3(A, t, mob) {
      const M = mapGeom(A, mob); S.map = null; drawMap(M, mob ? 5 : 6);
      let p = [-1.6, 1.4]; const path = [p];
      for (let i = 0; i < 60; i++) { const gg = gr(...p); p = [p[0] - S.lr * gg[0], p[1] - S.lr * gg[1]]; if (Math.abs(p[0]) > 6 || Math.abs(p[1]) > 6) break; path.push(p); }
      const k = Math.min(path.length, Math.floor((t * 12) % (path.length + 20)) + 1);
      ctx.beginPath(); for (let i = 0; i < k; i++) { const [w, b] = path[i]; i ? ctx.lineTo(M.X(w), M.Y(b)) : ctx.moveTo(M.X(w), M.Y(b)); } ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8; ctx.stroke(); ctx.lineWidth = 1;
      for (let i = 0; i < k; i++) g.circle(ctx, M.X(path[i][0]), M.Y(path[i][1]), 2.5, i === k - 1 ? C.gold : '#fff');
      const last = path[path.length - 1], fin = f(...last), div = !isFinite(fin) || fin > 30;
      T(div ? '学习率太大：越跳越远，发散了' : `60 步后损失 = ${fin.toFixed(4)}${S.lr > .16 ? '（在陡的方向上来回震荡）' : S.lr < .05 ? '（走得太慢）' : ''}`, M.x, M.y + M.s + 20, { size: mob ? 11 : 14, color: div ? C.red : C.fg });
    }
    function d4(A, t, mob) {
      const N = 10 ** S.lgN, lg = v => Math.log10(v) / 12.5, bw = A.w * (mob ? .6 : .55), x = A.x + (mob ? 90 : 150), y = A.y + A.h * .3;
      [['逐个参数推一下', N + 1, C.red], ['反向传播', 3, C.mint]].forEach(([nm, v, col], i) => {
        const yy = y + i * (mob ? 70 : 90);
        T(nm, A.x, yy + 10, { size: mob ? 12 : 15, color: C.fg });
        box(x, yy, bw, 20, 8, 'rgba(255,255,255,.04)'); box(x, yy, Math.max(4, bw * lg(v)), 20, 8, L.rgba(col, .8));
        const s = v >= 1e8 ? `${+(v / 1e8).toPrecision(3)} 亿次前向` : v >= 1e4 ? `${+(v / 1e4).toPrecision(3)} 万次前向` : `约 ${Math.round(v)} 次前向`;
        T(s, x + bw * lg(v) + 10, yy + 10, { size: mob ? 11 : 13, font: 'mono', color: col });
      });
      T(`差 ${(N / 3).toExponential(1).replace('e+', '×10^')} 倍（对数刻度）`, A.x, y + (mob ? 160 : 200), { size: mob ? 13 : 17, font: 'serif', color: C.gold });
    }

    return S;
  },
});
})();
