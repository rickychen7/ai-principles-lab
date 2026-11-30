/* 02 · 初中 · 函数与误差 — one example: weekly study hours → exam score, fit y = kx + b */
(() => {
const DATA = [[1, 48], [1.5, 53], [2, 52], [3, 59], [3.5, 57], [4, 66], [5, 66], [5.5, 72], [6, 75], [7, 76], [7.5, 85], [8, 84], [9, 91]];
const mse = (k, b) => DATA.reduce((s, [x, y]) => s + (k * x + b - y) ** 2, 0) / DATA.length;
// landscape window
const K0 = -2, K1 = 12, B0 = 0, B1 = 100;

Lab.chapter('line-fit', {
  learn: ['函数 = 带旋钮的机器', '误差的平方', '误差地形', '训练 = 找碗底'],
  takeaway: '模型是带旋钮的函数，误差告诉你它错得多离谱，训练就是自动把旋钮拧到误差最小的位置。',
  steps: [
    {
      title: '一条直线，就是一个最小的模型',
      body: `<p>每个点是一位同学：横轴是每周学习几小时，纵轴是考试分数。</p>
             <p>我们想用一条直线 ${Lab.tex('y = kx + b')} 来概括它们。${Lab.tex('k')} 决定斜率，${Lab.tex('b')} 决定起点——这两个数，就是模型的 ${Lab.term('param')}。</p>`,
      key: '模型 = 一个函数 + 几个可以调的旋钮。',
      ui(el, S) {
        S.kS = Lab.ui.slider(el, { label: '斜率 k（每多学 1 小时多几分）', min: K0, max: K1, step: .1, value: S.k, fmt: v => v.toFixed(1), onInput: v => { S.k = v; S.training = false; } });
        S.bS = Lab.ui.slider(el, { label: '截距 b（完全不学能考几分）', min: B0, max: B1, step: .5, value: S.b, fmt: v => v.toFixed(1), onInput: v => { S.b = v; S.training = false; } });
      },
    },
    {
      title: '错多少？把误差画成正方形',
      body: `<p>每个点到直线的竖直距离，就是这条直线对那位同学“猜错了多少”。</p>
             <p>把每段误差平方，正好是一个正方形的面积。所有正方形面积的平均值，就是 ${Lab.term('loss')}（均方误差）。</p>
             ${Lab.formula('L(k,b)=\\frac{1}{n}\\sum_i \\big(kx_i+b-y_i\\big)^2')}`,
      key: '平方有两个好处：负的误差不会和正的抵消；大错被重罚。',
      ui(el, S) {
        S.ro = Lab.ui.readouts(el, [['loss', '平均误差²'], ['rmse', '平均错几分']]);
      },
    },
    {
      title: '每一组旋钮，都对应一个误差',
      body: `<p>右边这张图的每个位置，代表一组 ${Lab.tex('(k,\\,b)')}。<b>越亮，误差越小</b>；越暗，误差越大。那条发光的亮带，就是碗底。</p>
             <p>在碗上直接拖动小光点，左边的直线会跟着变。试着找到碗底。</p>`,
      key: '训练的目标，用几何的话说：在误差地形里找到最低点。',
    },
    {
      title: '训练：让机器自己找碗底',
      body: `<p>我们知道想要什么结果，反过来求让误差最小的参数——这就是“训练”。</p>
             <p>按下训练，看光点沿着坡一步步滑到碗底。它怎么知道往哪边是下坡？那是下一章的${Lab.term('gradient', '导数')}。</p>`,
      key: '参数从 2 个变成几十亿个，方法完全一样：顺着误差下降的方向，一点点挪。',
      real: 'GPT 类模型的“误差地形”有几十亿个维度，没法画出来，但训练过程就是在这个地形里往下走。',
      ui(el, S) {
        const r = Lab.ui.row(el);
        Lab.ui.button(r, { label: '▶ 训练', primary: true, onClick: () => { S.training = true; S.trail = [[S.k, S.b]]; } });
        Lab.ui.button(r, { label: '随机放一个起点', onClick: () => { S.k = K0 + Math.random() * (K1 - K0); S.b = B0 + Math.random() * 40; S.training = false; S.trail = []; S.sync(); } });
        S.ro2 = Lab.ui.readouts(el, [['it', '步数'], ['loss', '平均误差²']]);
      },
    },
  ],

  setup(api) {
    const { ctx } = api, C = Lab.C, g = Lab.g;
    const S = { k: 1.2, b: 70, dk: 1.2, db: 70, training: false, it: 0, trail: [], showSq: 0, showLand: 0 };
    S.sync = () => { S.kS && S.kS.set(S.k); S.bS && S.bS.set(S.b); };

    // precompute the landscape as an image (log-scaled, colored)
    let land = null;
    const buildLand = () => {
      const N = 120; const off = document.createElement('canvas'); off.width = N; off.height = N;
      const o = off.getContext('2d'), img = o.createImageData(N, N);
      const ink = [9, 10, 18], hot = [244, 184, 111], rose = [255, 143, 163];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const k = K0 + (K1 - K0) * i / (N - 1), b = B1 - (B1 - B0) * j / (N - 1);
        const lv = Math.log(mse(k, b));
        const v = Lab.clamp((lv - 2) / 6.5, 0, 1);       // 0 = valley floor
        const glow = Math.pow(1 - v, 2.2);                // valley glows
        const band = Math.abs(((lv * 2.2) % 1) - .5) < .05 ? .16 * (1 - v * .6) : 0; // contour lines
        const p = (j * N + i) * 4;
        for (let q = 0; q < 3; q++) {
          const c = ink[q] + (Lab.lerp(rose[q], hot[q], glow) - ink[q]) * (glow * .85 + .06);
          img.data[p + q] = Math.min(255, c + band * 255);
        }
        img.data[p + 3] = 255;
      }
      o.putImageData(img, 0, 0); land = off;
    };
    buildLand();

    // pointer: drag inside the landscape
    let LV = null, drag = false;
    const pick = e => {
      if (!LV) return false; const r = api.el.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < LV.x - 10 || x > LV.x + LV.w + 10 || y < LV.y - 10 || y > LV.y + LV.h + 10) return false;
      S.k = Lab.clamp(LV.ix(x), K0, K1); S.b = Lab.clamp(LV.iy(y), B0, B1); S.training = false; S.sync(); return true;
    };
    const down = e => { if (api.step >= 2 && pick(e)) { drag = true; api.el.setPointerCapture(e.pointerId); } };
    const move = e => { if (drag) pick(e); api.el.style.cursor = (api.step >= 2 && LV && hit(e)) ? 'crosshair' : ''; };
    const hit = e => { const r = api.el.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top; return x > LV.x && x < LV.x + LV.w && y > LV.y && y < LV.y + LV.h; };
    const up = () => { drag = false; };
    api.el.addEventListener('pointerdown', down); api.el.addEventListener('pointermove', move); api.el.addEventListener('pointerup', up);

    S.step = i => { if (i < 3) S.training = false; };
    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile, step = api.step;
      // gradient descent in normalised units (x/10, y/100) for good conditioning
      if (S.training) {
        for (let r = 0; r < 3; r++) {
          let a = S.k / 10, c = S.b / 100; // y/100 = a·(x/10) + c
          let ga = 0, gc = 0;
          DATA.forEach(([x, y]) => { const e = a * (x / 10) + c - y / 100; ga += 2 * e * x / 10; gc += 2 * e; });
          ga /= DATA.length; gc /= DATA.length;
          a -= .7 * ga; c -= .7 * gc;
          S.k = Lab.clamp(a * 10, K0, K1); S.b = Lab.clamp(c * 100, B0, B1); S.it++;
        }
        S.trail.push([S.k, S.b]); if (S.trail.length > 400) S.trail.shift();
        if (Math.hypot(S.k - S.dk, S.b - S.db) < 1e-3 && S.it > 50) S.training = false;
        S.sync();
      } else if (step < 3) S.it = 0;
      S.dk = Lab.damp(S.dk, S.k, 10, dt); S.db = Lab.damp(S.db, S.b, 10, dt);
      S.showSq = Lab.damp(S.showSq, step >= 1 ? 1 : 0, 5, dt);
      S.showLand = Lab.damp(S.showLand, step >= 2 ? 1 : 0, 4, dt);
      const L = mse(S.dk, S.db);

      // ---- layout: plot + (landscape)
      const landW = mob ? A.w * .38 : Math.min(A.w * .4, A.h * .8);
      const plotW = mob ? A.w : Lab.lerp(A.w * .82, A.w - landW - 56, S.showLand);
      const P = Lab.view({ x: A.x + 34, y: A.y + 24, w: plotW - 40, h: A.h - 60 }, 0, 10, 30, 100);
      g.axes(ctx, P, { xt: [0, 2, 4, 6, 8, 10], yt: [40, 60, 80, 100], grid: true, xl: '每周学习（小时）→', yl: '分数' });

      // squares of error
      ctx.save(); ctx.beginPath(); ctx.rect(P.x, P.y, P.w, P.h); ctx.clip();
      DATA.forEach(([x, y]) => {
        const yh = S.dk * x + S.db, e = yh - y;
        const px = P.X(x), py = P.Y(y), ph = P.Y(yh);
        if (S.showSq > .01) {
          const side = Math.abs(ph - py);
          ctx.globalAlpha = S.showSq;
          ctx.fillStyle = Lab.rgba(e > 0 ? api.A : C.rose, .13); ctx.strokeStyle = Lab.rgba(e > 0 ? api.A : C.rose, .45); ctx.lineWidth = 1;
          ctx.fillRect(px, Math.min(py, ph), side * S.showSq, side); ctx.strokeRect(px, Math.min(py, ph), side * S.showSq, side);
          ctx.globalAlpha = 1;
        }
        g.line(ctx, px, py, px, ph, Lab.rgba(e > 0 ? api.A : C.rose, .7), 1.2, [2, 3]);
      });
      ctx.restore();
      // the line (clipped)
      ctx.save(); ctx.beginPath(); ctx.rect(P.x, P.y, P.w, P.h); ctx.clip();
      const lg = ctx.createLinearGradient(P.x, 0, P.x + P.w, 0); lg.addColorStop(0, Lab.rgba(api.A, .4)); lg.addColorStop(1, api.A);
      ctx.beginPath(); ctx.moveTo(P.X(0), P.Y(S.db)); ctx.lineTo(P.X(10), P.Y(S.dk * 10 + S.db));
      ctx.strokeStyle = lg; ctx.lineWidth = 2.4; ctx.shadowColor = api.A; ctx.shadowBlur = 14; ctx.stroke(); ctx.shadowBlur = 0;
      ctx.restore();
      DATA.forEach(([x, y]) => { g.glow(ctx, P.X(x), P.Y(y), 12, '#ffffff', .25); g.circle(ctx, P.X(x), P.Y(y), 4, '#fff'); });
      // equation label
      g.text(ctx, `y = ${S.dk.toFixed(1)}x + ${S.db.toFixed(1)}`, P.x + P.w - 6, P.y + 6, { align: 'right', size: mob ? 13 : 16, font: 'mono', color: C.fg });

      // ---- landscape
      LV = null;
      if (S.showLand > .01) {
        const lx = mob ? A.x + A.w - landW : A.x + A.w - landW, ly = mob ? A.y : A.y + (A.h - landW) / 2;
        ctx.globalAlpha = S.showLand;
        LV = Lab.view({ x: lx, y: ly, w: landW, h: landW }, K0, K1, B0, B1);
        g.rrect(ctx, lx - 1, ly - 1, landW + 2, landW + 2, 16); ctx.save(); ctx.clip();
        ctx.imageSmoothingEnabled = true; ctx.drawImage(land, lx, ly, landW, landW); ctx.restore();
        g.rrect(ctx, lx - 1, ly - 1, landW + 2, landW + 2, 16); ctx.strokeStyle = C.hair; ctx.lineWidth = 1; ctx.stroke();
        if (!mob) {
          g.text(ctx, '误差地形 L(k, b)', lx, ly - 16, { size: 12, color: C.fg3 });
          g.text(ctx, 'k →', lx + landW, ly + landW + 14, { align: 'right', size: 11, color: C.fg3, font: 'mono' });
          g.text(ctx, 'b ↑', lx - 8, ly + 8, { align: 'right', size: 11, color: C.fg3, font: 'mono' });
          // legend: bright = small error
          const gy = ly + landW + 34, gw = Math.min(180, landW * .5), gx = lx;
          const lg = ctx.createLinearGradient(gx, 0, gx + gw, 0);
          lg.addColorStop(0, 'rgb(244,184,111)'); lg.addColorStop(.45, 'rgb(150,80,100)'); lg.addColorStop(1, 'rgb(14,15,24)');
          g.rrect(ctx, gx, gy - 3, gw, 6, 3); ctx.fillStyle = lg; ctx.fill(); ctx.strokeStyle = C.hair; ctx.stroke();
          g.text(ctx, '误差小', gx, gy + 16, { size: 11, color: C.fg3 });
          g.text(ctx, '误差大', gx + gw, gy + 16, { size: 11, color: C.fg3, align: 'right' });
        }
        // trail
        if (S.trail.length > 1) {
          ctx.beginPath(); S.trail.forEach(([k, b], i) => i ? ctx.lineTo(LV.X(k), LV.Y(b)) : ctx.moveTo(LV.X(k), LV.Y(b)));
          ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.4; ctx.stroke();
        }
        const mx = LV.X(Lab.clamp(S.dk, K0, K1)), my = LV.Y(Lab.clamp(S.db, B0, B1));
        g.glow(ctx, mx, my, 26, '#ffffff', .55 + .15 * Math.sin(t * 4));
        g.circle(ctx, mx, my, 5.5, '#fff', 'rgba(0,0,0,.5)', 1.5);
        ctx.globalAlpha = 1;
      }

      if (S.ro) { S.ro.set('loss', L.toFixed(1)); S.ro.set('rmse', '±' + Math.sqrt(L).toFixed(1)); }
      if (S.ro2) { S.ro2.set('it', String(S.it)); S.ro2.set('loss', L.toFixed(1), L < 9 ? 'good' : ''); }
      api.cap.textContent = `L(k,b) = ${L.toFixed(2)}  ·  k=${S.dk.toFixed(2)}  b=${S.db.toFixed(2)}`;
    };
    S.destroy = () => { api.el.removeEventListener('pointerdown', down); api.el.removeEventListener('pointermove', move); api.el.removeEventListener('pointerup', up); };
    return S;
  },
});
})();
