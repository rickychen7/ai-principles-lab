/* 07 · 神经网络 — one running example: two interleaved spirals, a tiny MLP trained live in the browser */
(() => {
const L = window.Lab;

/* ---------- a tiny MLP with backprop + Adam (plain JS) ---------- */
class Net {
  constructor(sizes, act, seed) {
    this.sizes = sizes; this.act = act; this.L = sizes.length - 1;
    const r = L.rng(seed);
    this.W = []; this.b = []; this.mW = []; this.vW = []; this.mb = []; this.vb = []; this.gW = []; this.gb = [];
    this.a = sizes.map(n => new Float64Array(n)); this.d = sizes.map(n => new Float64Array(n));
    for (let l = 0; l < this.L; l++) {
      const ni = sizes[l], no = sizes[l + 1], sc = act === 'relu' ? Math.sqrt(2 / ni) : Math.sqrt(1 / ni);
      const W = new Float64Array(ni * no); for (let k = 0; k < W.length; k++) W[k] = L.gauss(r) * sc;
      this.W.push(W); this.b.push(new Float64Array(no));
      this.mW.push(new Float64Array(ni * no)); this.vW.push(new Float64Array(ni * no)); this.gW.push(new Float64Array(ni * no));
      this.mb.push(new Float64Array(no)); this.vb.push(new Float64Array(no)); this.gb.push(new Float64Array(no));
    }
    this.t = 0;
  }
  fwd(x, y) {
    const a = this.a; a[0][0] = x; a[0][1] = y;
    for (let l = 0; l < this.L; l++) {
      const ni = this.sizes[l], no = this.sizes[l + 1], W = this.W[l], b = this.b[l], ai = a[l], ao = a[l + 1], last = l === this.L - 1;
      for (let j = 0; j < no; j++) {
        let s = b[j]; const o = j * ni; for (let i = 0; i < ni; i++) s += W[o + i] * ai[i];
        ao[j] = last ? 1 / (1 + Math.exp(-s)) : this.act === 'relu' ? (s > 0 ? s : 0) : this.act === 'tanh' ? Math.tanh(s) : s;
      }
    }
    return a[this.L][0];
  }
  loss(data) {
    let s = 0, ok = 0;
    for (const [x, y, c] of data) { const p = Math.min(1 - 1e-7, Math.max(1e-7, this.fwd(x, y))); s -= c ? Math.log(p) : Math.log(1 - p); if ((p > .5) === !!c) ok++; }
    return [s / data.length, ok / data.length];
  }
  step(data, lr) {
    const { L: NL, sizes, a, d } = this;
    this.gW.forEach(g => g.fill(0)); this.gb.forEach(g => g.fill(0));
    let loss = 0, ok = 0;
    for (const [x, y, c] of data) {
      const p = this.fwd(x, y), pc = Math.min(1 - 1e-7, Math.max(1e-7, p));
      loss -= c ? Math.log(pc) : Math.log(1 - pc); if ((p > .5) === !!c) ok++;
      d[NL][0] = p - c;                                  // dL/dz at sigmoid + BCE
      for (let l = NL - 1; l >= 0; l--) {
        const ni = sizes[l], no = sizes[l + 1], W = this.W[l], gW = this.gW[l], gb = this.gb[l], ai = a[l], dO = d[l + 1], dI = d[l];
        for (let j = 0; j < no; j++) { const dj = dO[j]; if (!dj) continue; gb[j] += dj; const o = j * ni; for (let i = 0; i < ni; i++) gW[o + i] += dj * ai[i]; }
        if (l > 0) for (let i = 0; i < ni; i++) {
          let s = 0; for (let j = 0; j < no; j++) s += W[j * ni + i] * dO[j];
          const av = ai[i]; dI[i] = this.act === 'relu' ? (av > 0 ? s : 0) : this.act === 'tanh' ? s * (1 - av * av) : s;
        }
      }
    }
    // Adam
    this.t++; const b1 = .9, b2 = .999, n = data.length, c1 = 1 - Math.pow(b1, this.t), c2 = 1 - Math.pow(b2, this.t);
    const upd = (P, G, M, V) => { for (let k = 0; k < P.length; k++) { const g = G[k] / n; M[k] = b1 * M[k] + (1 - b1) * g; V[k] = b2 * V[k] + (1 - b2) * g * g; P[k] -= lr * (M[k] / c1) / (Math.sqrt(V[k] / c2) + 1e-8); } };
    for (let l = 0; l < NL; l++) { upd(this.W[l], this.gW[l], this.mW[l], this.vW[l]); upd(this.b[l], this.gb[l], this.mb[l], this.vb[l]); }
    return [loss / n, ok / n];
  }
}

const spiral = (n, noise, seed) => {
  const r = L.rng(seed), pts = [];
  for (let c = 0; c < 2; c++) for (let i = 0; i < n; i++) {
    const t = .1 + .9 * Math.sqrt(r()), ang = t * 3.1 * Math.PI + c * Math.PI;
    pts.push([t * Math.cos(ang) + L.gauss(r) * noise, t * Math.sin(ang) + L.gauss(r) * noise, c]);
  }
  return pts;
};

L.chapter('network', {
  learn: ['一条直线不够用', '隐藏层 + 弯折', '看它自己学会', '背答案 vs 真学会'],
  takeaway: '神经元一层层叠起来，中间加上弯折，网络就能画出任意形状的边界——而这条边界是它自己从错误里学出来的。',
  steps: [
    {
      title: '一个神经元，只会画直线',
      body: `<p>右边两种颜色的点缠成两条螺旋。任务：给平面上每个位置涂色，猜它属于哪一条。</p>
             <p>先只用<b>一个神经元</b>——第 1 章那个加权求和。不管怎么训练，它能画出的分界只有一条直线，一半的点注定涂错。</p>`,
      key: '加权求和本质上是“直线（平面）”。单靠它，弯的问题解不开。',
      ui(el, S) { S.ros.push(Lab.ui.readouts(el, [['acc', '准确率'], ['loss', '损失']])); },
    },
    {
      title: '加两层神经元，再加一点弯折',
      body: `<p>在输入和输出之间插入两个 ${Lab.term('layer', '隐藏层')}，每层 16 个神经元，每个神经元后面接一个 ${Lab.term('relu')}：负数变 0。</p>
             <p>每个 ReLU 都在平面上折出一道折痕。几十道折痕拼在一起，边界就能弯成螺旋。</p>
             ${Lab.formula('h_{\\text{下一层}}=\\mathrm{ReLU}\\big(W\\,h_{\\text{上一层}}+b\\big)')}<p>每一层都是这一行：加权求和，再弯折。</p>`,
      key: '层数和神经元给了“折痕”的数量，非线性（弯折）让它们能拼出曲线。',
      ui(el, S) { S.ros.push(Lab.ui.readouts(el, [['acc', '准确率'], ['loss', '损失']])); },
    },
    {
      title: '现在，看它自己学',
      body: `<p>每一步：算出每个点猜错了多少（${Lab.term('loss')}）→ 用 ${Lab.term('backprop')} 求出每个参数的 ${Lab.term('gradient')} → 每个参数往下坡挪一点点。</p>
             <p>没有人告诉它螺旋长什么样。试试改变神经元数量、换掉弯折，或者调大学习率。</p>`,
      key: '把“激活”换成“无”：再深的网络也只能画直线——弯折才是关键。',
      ui(el, S) {
        Lab.ui.chips(el, { options: [4, 8, 16, 32].map(v => ({ value: v, label: `每层 ${v} 个` })), value: S.cfg.width, onChange: v => { S.cfg.width = v; S.reset(); } });
        Lab.ui.seg(el, { options: [{ value: 'relu', label: 'ReLU' }, { value: 'tanh', label: 'tanh' }, { value: 'none', label: '无（线性）' }], value: S.cfg.act, onChange: v => { S.cfg.act = v; S.reset(); } });
        Lab.ui.slider(el, { label: '学习率', min: -3, max: -0.7, step: .01, value: Math.log10(S.cfg.lr), fmt: v => Math.pow(10, v).toFixed(3), onInput: v => { S.cfg.lr = Math.pow(10, v); } });
        const row = Lab.ui.row(el);
        const pb = Lab.ui.button(row, { label: '暂停', onClick: () => { S.playing = !S.playing; pb.textContent = S.playing ? '暂停' : '继续'; } });
        Lab.ui.button(row, { label: '重新初始化', primary: true, onClick: () => { S.seed++; S.reset(); S.playing = true; pb.textContent = '暂停'; } });
        S.ros.push(Lab.ui.readouts(el, [['acc', '准确率'], ['steps', '训练步数']]));
      },
    },
    {
      title: '背答案，还是真学会？',
      body: `<p>现在只给它很少、还带噪声的训练点（实心），另外留一批它<b>从没见过</b>的点（空心）用来考试。</p>
             <p>网络很大，它会把每个训练点都绕进去，训练损失一路降到接近 0；可测试损失却越来越高。这就是 ${Lab.term('overfit')}。</p>`,
      key: '训练集上的分数只说明“背得多熟”。判断学没学会，永远看没见过的数据。',
      real: '大模型训练时会一直盯着验证集损失；数据越多、越干净，越不容易过拟合。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 'few', label: '少量带噪数据' }, { value: 'many', label: '多 6 倍的数据' }], value: S.ofData, onChange: v => { S.ofData = v; S.reset(); } });
        S.ros.push(Lab.ui.readouts(el, [['acc', '训练准确率'], ['tacc', '测试准确率']]));
      },
    },
  ],

  setup(api) {
    const { ctx } = api, C = L.C, g = L.g;
    const S = {
      ros: [], cfg: { width: 16, act: 'relu', lr: .02 }, seed: 1, playing: true, ofData: 'few',
      net: null, data: spiral(100, .025, 11), test: spiral(80, .06, 99), train: null,
      hist: [], thist: [], steps: 0, acc: 0, lossV: 0, tacc: 0, fieldFade: 0,
    };
    const colA = api.A, colB = C.cyan;
    const hexRGB = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
    const rgbA = hexRGB(colA), rgbB = hexRGB(colB);

    let G = 0, field = null, off = null, octx = null, img = null;
    const allocField = () => {
      G = api.mobile ? 44 : 60;
      field = new Float32Array((G + 1) * (G + 1));
      off = document.createElement('canvas'); off.width = off.height = G + 1; octx = off.getContext('2d'); img = octx.createImageData(G + 1, G + 1);
    };
    allocField();

    S.reset = () => {
      const st = api.step;
      let sizes, act = 'relu', lr = .02;
      if (st <= 0) { sizes = [2, 1]; lr = .03; }
      else if (st === 1) sizes = [2, 16, 16, 1];
      else if (st === 2) { sizes = [2, S.cfg.width, S.cfg.width, 1]; act = S.cfg.act; }
      else { sizes = [2, 48, 48, 1]; lr = .015; }
      S.lr = lr;
      S.train = st === 3 ? (S.ofData === 'few' ? spiral(18, .1, 5 + S.seed) : spiral(110, .1, 5 + S.seed)) : S.data;
      S.net = new Net(sizes, act, 1000 + S.seed * 7 + st);
      S.hist = []; S.thist = []; S.steps = 0; S.fieldFade = 0; S.stride = 2;
    };
    S.step = () => { S.playing = true; S.reset(); };

    const PH = () => api.mobile ? 50 : 78;
    const V = () => { const A = api.area; return L.view({ x: A.x, y: A.y, w: A.w, h: A.h - PH() - 14 }, -1.18, 1.18, -1.18, 1.18, true); };

    const computeField = v => {
      const net = S.net;
      for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) field[j * (G + 1) + i] = net.fwd(v.x0 + (i / G) * (v.x1 - v.x0), v.y1 - (j / G) * (v.y1 - v.y0));
      const d = img.data;
      for (let k = 0; k < field.length; k++) {
        const p = field[k], m = Math.abs(2 * p - 1), a = Math.pow(m, .6);
        const rgb = p > .5 ? rgbA : rgbB;
        d[k * 4] = rgb[0] * (.35 + .65 * a); d[k * 4 + 1] = rgb[1] * (.35 + .65 * a); d[k * 4 + 2] = rgb[2] * (.35 + .65 * a);
        d[k * 4 + 3] = 30 + 95 * a;
      }
      octx.putImageData(img, 0, 0);
    };

    // marching squares for the p = 0.5 contour
    const contour = (v, lev = .5) => {
      const segs = [], cw = (v.X(1.18) - v.X(-1.18)) / G, x0 = v.X(-1.18), y0 = v.Y(1.18);
      const f = (i, j) => field[j * (G + 1) + i] - lev;
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
        const a = f(i, j), b = f(i + 1, j), c = f(i + 1, j + 1), d = f(i, j + 1);
        const pts = [];
        if ((a > 0) !== (b > 0)) pts.push([i + a / (a - b), j]);
        if ((b > 0) !== (c > 0)) pts.push([i + 1, j + b / (b - c)]);
        if ((d > 0) !== (c > 0)) pts.push([i + d / (d - c), j + 1]);
        if ((a > 0) !== (d > 0)) pts.push([i, j + a / (a - d)]);
        for (let k = 0; k + 1 < pts.length; k += 2) segs.push([x0 + pts[k][0] * cw, y0 + pts[k][1] * cw, x0 + pts[k + 1][0] * cw, y0 + pts[k + 1][1] * cw]);
      }
      return segs;
    };

    let tick = 0;
    S.frame = (dt, t) => {
      if (!S.net) S.reset();
      const A = api.area, v = V();
      v.x0 = -1.18; v.x1 = 1.18; v.y0 = -1.18; v.y1 = 1.18;
      const net = S.net, step = api.step;

      // ---- train a few iterations per frame (budget scales with network size)
      if (S.playing) {
        const work = net.sizes.reduce((s, n, i) => i ? s + n * net.sizes[i - 1] : s, 0) * S.train.length;
        const iters = Math.max(1, Math.min(step === 2 ? 6 : 3, Math.floor(160000 / work)));
        const lr = step === 2 ? S.cfg.lr : S.lr;
        for (let k = 0; k < iters; k++) {
          const [l, a] = net.step(S.train, lr); S.lossV = l; S.acc = a; S.steps++;
          if (S.steps % S.stride === 0) {
            S.hist.push(l);
            if (step === 3) { const [tl, ta] = net.loss(S.test); S.thist.push(tl); S.tacc = ta; }
            if (S.hist.length >= 400) { // keep the whole run visible: halve resolution, double stride
              S.hist = S.hist.filter((_, i) => i % 2 === 0); S.thist = S.thist.filter((_, i) => i % 2 === 0); S.stride *= 2;
            }
          }
        }
        if (step === 3 && S.steps > 6000) S.playing = false; // test curve has told its story
      }
      computeField(v);
      S.fieldFade = L.damp(S.fieldFade, 1, 3, dt);

      // ---- field
      ctx.save();
      g.rrect(ctx, v.x, v.y, v.w, v.h, 26); ctx.clip();
      ctx.globalAlpha = S.fieldFade;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(off, 0, 0, G + 1, G + 1, v.x - v.w / G / 2, v.y - v.h / G / 2, v.w + v.w / G, v.h + v.h / G);
      ctx.globalAlpha = 1;
      g.dots(ctx, v.x, v.y, v.w, v.h, 24, 'rgba(255,255,255,.06)');
      // faint iso-lines (topographic feel), then the decision boundary
      ctx.beginPath(); for (const lev of [.12, .3, .7, .88]) for (const [x1, y1, x2, y2] of contour(v, lev)) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
      ctx.strokeStyle = 'rgba(255,255,255,.13)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.shadowColor = 'rgba(255,255,255,.7)'; ctx.shadowBlur = 8;
      ctx.beginPath(); for (const [x1, y1, x2, y2] of contour(v)) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.4; ctx.stroke(); ctx.shadowBlur = 0;
      ctx.restore();
      g.rrect(ctx, v.x, v.y, v.w, v.h, 26); ctx.strokeStyle = C.hair; ctx.lineWidth = 1; ctx.stroke();

      // ---- points
      const pr = api.mobile ? 3 : 4.2;
      if (step === 3) for (const [x, y, c] of S.test) g.circle(ctx, v.X(x), v.Y(y), pr * .85, null, L.rgba(c ? colA : colB, .75), 1.2);
      for (const [x, y, c] of S.train) {
        const p = net.fwd(x, y), wrong = (p > .5) !== !!c;
        g.circle(ctx, v.X(x), v.Y(y), pr + (step === 3 ? 1 : 0), c ? colA : colB, 'rgba(5,6,11,.9)', 1.4);
        if (wrong) g.circle(ctx, v.X(x), v.Y(y), pr + 3.5, null, 'rgba(255,255,255,.8)', 1);
      }

      // ---- label: architecture
      const arch = net.sizes.join(' → ') + (net.sizes.length > 2 ? ` · ${({ relu: 'ReLU', tanh: 'tanh', none: '无激活' })[net.act]}` : ' · 单个神经元');
      g.text(ctx, arch, v.x + 18, v.y + 22, { size: 12, font: 'mono', color: C.fg2 });
      g.text(ctx, `第 ${S.steps} 步`, v.x + v.w - 18, v.y + 22, { size: 12, font: 'mono', color: C.fg3, align: 'right' });

      // ---- loss sparkline panel (log scale)
      const pw = v.w, ph = PH();
      const px = v.x, py = v.y + v.h + 14;
      g.rrect(ctx, px, py, pw, ph, 12); ctx.fillStyle = 'rgba(8,9,16,.78)'; ctx.fill(); ctx.strokeStyle = C.hair; ctx.stroke();
      const lo = Math.log(.004), hi = Math.log(6), LX = api.mobile ? 96 : 150;
      const plot = (arr, col, dash) => {
        if (arr.length < 2) return;
        ctx.beginPath();
        arr.forEach((l, i) => { const xx = px + LX + (pw - LX - 14) * i / 400, yy = py + ph - 8 - (ph - 16) * L.clamp((Math.log(Math.max(l, 1e-6)) - lo) / (hi - lo), 0, 1); i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); });
        ctx.strokeStyle = col; ctx.lineWidth = 1.6; if (dash) ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]);
      };
      plot(S.hist, colA);
      if (step === 3) plot(S.thist, C.fg, [4, 3]);
      g.text(ctx, '损失（对数）', px + 14, py + ph / 2 - (step === 3 ? 9 : 0), { size: 11, color: C.fg2 });
      if (step === 3) g.text(ctx, '— 训练  ┄ 测试', px + 14, py + ph / 2 + 10, { size: 10.5, color: C.fg3 });

      // ---- readouts (throttled)
      if (++tick % 6 === 0) S.ros.forEach(r => {
        r.set('acc', (S.acc * 100).toFixed(0) + '%', S.acc > .95 ? 'good' : S.acc < .7 ? 'bad' : '');
        try { r.set('loss', S.lossV < .01 ? S.lossV.toExponential(1) : S.lossV.toFixed(3)); } catch (e) { /* not in this card */ }
        try { r.set('steps', String(S.steps)); } catch (e) { /* not in this card */ }
        try { r.set('tacc', (S.tacc * 100).toFixed(0) + '%', S.tacc > .9 ? 'good' : S.tacc < .8 ? 'bad' : ''); } catch (e) { /* not in this card */ }
      });
      api.cap.textContent = `Adam · 全批量 ${S.train.length} 个点 · 损失 ${S.lossV.toFixed(3)}`;
    };
    S.resize = () => { allocField(); };
    return S;
  },
});
})();
