/* 大学 · 向量与矩阵 — one plane, two arrows, one grid that gets squeezed and folded */
(() => {
const PRESETS = {
  rot:   { label: '旋转 45°', m: [Math.SQRT1_2, -Math.SQRT1_2, Math.SQRT1_2, Math.SQRT1_2] },
  scale: { label: '拉伸', m: [1.6, 0, 0, .6] },
  shear: { label: '剪切', m: [1, 1, 0, 1] },
  flat:  { label: '压扁成一条线', m: [1, .5, 2, 1] },
  mix:   { label: '一层网络的 W', m: [1.1, -.8, .7, .9] },
};

Lab.chapter('matrix', {
  learn: ['向量 = 箭头', '点积 = 方向有多一致', '矩阵 = 揉捏空间', 'ReLU = 负数归零', '转一下，折一刀'],
  takeaway: '向量是空间里的点，矩阵把整个空间揉捏变形，非线性再把它折一下——神经网络的每一层，都在做这件事。',
  steps: [
    {
      title: '一串数字，就是一支箭头',
      body: `<p>${Lab.tex('[3,\\ 2]')} 可以看成“往右 3、往上 2”的一支箭头，也可以看成平面上的一个点。这就是 ${Lab.term('vector')}。</p>
             <p>拖动箭头的尖端。AI 里的向量常有几千个数字，画不出来，但道理一样：<b>一个向量 = 高维空间里的一个点</b>。</p>`,
      key: '文字、图片、声音，进入模型后都先变成向量。',
    },
    {
      title: '点积：两支箭头有多“同向”',
      body: `<p>对应位置相乘再相加：${Lab.tex('a\\cdot b = a_1b_1 + a_2b_2')}。这正是第 1 章的加权求和。</p>
             <p>拖动白色箭头 b 绕一圈：同向时点积最大，垂直时为 0，反向时为负。它等于 b 在 a 上的“影子”长度乘以 a 的长度。</p>`,
      key: `点积衡量“相似度”。第 ${Lab.byId.attention.n} 章的注意力，就是用点积判断两个词有多相关。`,
      ui(el, S) { S.ro = Lab.ui.readouts(el, [['dot', 'a · b'], ['ang', '夹角']]); },
    },
    {
      title: '矩阵：一次性揉捏整个空间',
      body: `<p>一个 2×2 的${Lab.term('matrix')}乘上每个点，整张网格就被旋转、拉伸或剪切了——但直线还是直线，原点不动。</p>
             <p>秘诀：矩阵的两列，就是两支基本箭头 ${Lab.tex('\\hat\\imath')}、${Lab.tex('\\hat\\jmath')} 变换后落在哪里。</p>`,
      key: '矩阵 = 一种对空间的线性变换。神经网络里的“权重”，大多就是这样的矩阵。',
      ui(el, S) {
        S.chips = Lab.ui.chips(el, { options: Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: v.label })), value: S.preset, onChange: v => S.apply(v) });
        S.mro = Lab.ui.readouts(el, [['m', '矩阵 W'], ['det', '面积缩放 det']]);
      },
    },
    {
      title: '再折一下：一层神经网络',
      body: `<p>只有矩阵还不够：两个矩阵连乘，结果还是一个矩阵。叠一百层，也只能把空间“压一压、转一转”。</p>
             <p>所以每层之后加一道弯折，比如 ${Lab.term('relu')}：所有负的坐标变成 0。看网格被沿着坐标轴折叠起来——空间从此可以弯曲。接下来三步，把这一折拆开慢慢看。</p>
             ${Lab.formula('h=\\mathrm{ReLU}(Wx+b)')}`,
      key: '一层 = 矩阵（线性）+ 弯折（非线性）。没有弯折，深度就没有意义。',
      real: 'Qwen3-8B 每层有 7 个大矩阵（注意力 4 个、前馈 3 个），最大的是 4096 × 12288，一共 36 层。',
      ui(el, S) {
        const r = Lab.ui.row(el);
        Lab.ui.button(r, { label: '▶ 重播：W 再 ReLU', primary: true, onClick: () => { S.fold = 0; S.lin = 0; S.playing = true; } });
      },
    },
    {
      title: 'ReLU 对一个点做了什么',
      body: `<p>规则只有一条：${Lab.tex('\\mathrm{ReLU}(x)=\\max(0,\\,x)')}。正数原样通过，负数变成 0。一个点有两个坐标，各自过一遍。</p>
             <p>拖动白点，或点下面的例子。平面被分成四块：右上角不动；左边那半贴到竖轴上；下边那半贴到横轴上；左下角缩成原点。</p>`,
      key: '这就是把一张纸沿两条坐标轴“折”起来：负的那几半，全被拍到轴上。',
      ui(el, S) {
        S.pChips = Lab.ui.chips(el, { options: [[2, 1], [2, -1], [-3, 1], [-1, -2]].map(p => ({ value: p.join(','), label: `(${p[0]}, ${p[1]})` })), value: S.P.join(','),
          onChange: v => { S.P = v.split(',').map(Number); S.pT = 0; } });
        S.pro = Lab.ui.readouts(el, [['p', '原来的点'], ['r', 'ReLU 之后'], ['what', '发生了什么']]);
      },
    },
    {
      title: '一条直线，被折出拐角',
      body: `<p>取一条直线 ${Lab.tex('y=kx+c')}，让线上每个点都过一次 ReLU。</p>
             <p>落在负区域的那一段被压平到轴上；一过轴，又照常往上走——笔直的线多出了<b>拐角</b>。拐角就是“弯曲”的来源。</p>`,
      key: '矩阵只会让直线保持笔直；ReLU 让它在穿过坐标轴的地方拐弯。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '斜率 k', min: -3, max: 3, step: .05, value: S.k, fmt: v => v.toFixed(2), onInput: v => { S.k = v; } });
        Lab.ui.slider(el, { label: '截距 c', min: -3, max: 3, step: .05, value: S.c, fmt: v => v.toFixed(2), onInput: v => { S.c = v; } });
        const r = Lab.ui.row(el);
        Lab.ui.button(r, { label: '▶ 折！', primary: true, onClick: () => { S.lf = 0; S.lfT = 1; } });
        Lab.ui.button(r, { label: '展开', onClick: () => { S.lfT = 0; } });
      },
    },
    {
      title: '转一下，折一刀，再来一遍',
      body: `<p>ReLU 只会沿坐标轴折。所以先用矩阵 ${Lab.tex('W')} 和偏置 ${Lab.tex('b')} 把纸转个角度、挪个位置——它们决定<b>折痕落在哪</b>；再由 ReLU 折下去。</p>
             <p>右边是一个随机的小网络（每层 8 个神经元）。细线是折痕，白线是最终的分界线。加层数，看平面被切成多少块。</p>`,
      key: '一层 = 转一下 + 折一刀。折得越多，分界线由越多段短直线拼成，看起来就越像曲线。',
      real: `第 ${Lab.byId.network.n} 章能把两条螺旋线分开，靠的就是成百上千道折痕拼出的边界。`,
      ui(el, S) {
        Lab.ui.slider(el, { label: '层数', min: 1, max: 4, step: 1, value: S.L, fmt: v => `${v} 层`, onInput: v => { S.L = v; S.rebuild(); } });
        Lab.ui.button(Lab.ui.row(el), { label: '换一组随机权重', onClick: () => { S.seed++; S.rebuild(); } });
        S.nro = Lab.ui.readouts(el, [['n', '平面被切成'], ['f', '折痕数（神经元）']]);
      },
    },
  ],

  setup(api) {
    const { ctx } = api, C = Lab.C, g = Lab.g;
    const S = { v: [3, 2], a: [3, 1], b: [-1, 2.5], preset: 'mix', M: [1, 0, 0, 1], dM: [1, 0, 0, 1], lin: 0, fold: 0, playing: false,
      P: [2, -1], pT: 0, k: .8, c: -1, lf: 0, lfT: 1, L: 1, seed: 7 };
    S.apply = k => { S.preset = k; S.M = PRESETS[k].m.slice(); };
    S.step = (i, prev) => {
      if (i === 2) { S.apply(S.preset === 'mix' && prev !== 3 ? 'shear' : S.preset); S.chips && S.chips.set(S.preset); }
      if (i === 3) { S.apply('mix'); S.chips && S.chips.set('mix'); S.lin = 0; S.fold = 0; S.playing = true; }
      if (i < 2) S.M = [1, 0, 0, 1];
      if (i === 4) S.pT = 0;
      if (i === 5) { S.lf = 0; S.lfT = 1; }
      if (i === 6) S.rebuild();
    };
    // points: a small "creature" made of dots — a ring + two eyes — to watch get deformed
    const pts = [];
    for (let i = 0; i < 64; i++) { const a = i / 64 * 6.283; pts.push([1.6 + Math.cos(a) * 1.1, 1.4 + Math.sin(a) * 1.1, 0]); }
    for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; pts.push([-1.8 + Math.cos(a) * .9, -1.2 + Math.sin(a) * .9, 1]); }

    let V = null, drag = null;
    const local = e => { const r = api.el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const down = e => {
      if (!V || (api.step > 1 && api.step !== 4)) return; const [x, y] = local(e);
      const cands = api.step === 0 ? [['v', S.v]] : api.step === 4 ? [['P', S.P]] : [['b', S.b], ['a', S.a]];
      for (const [k, p] of cands) if (Math.hypot(V.X(p[0]) - x, V.Y(p[1]) - y) < 28) { drag = k; api.el.setPointerCapture(e.pointerId); return; }
    };
    const move = e => {
      if (!V) return; const [x, y] = local(e);
      if (drag) {
        const p = S[drag], q = drag === 'P' ? 2 : 4; p[0] = Lab.clamp(Math.round(V.ix(x) * q) / q, -4.5, 4.5); p[1] = Lab.clamp(Math.round(V.iy(y) * q) / q, -4.5, 4.5);
        if (drag === 'P') { S.pT = .55; S.pChips && S.pChips.set(''); } return;
      }
      const near = (api.step <= 1 && [S.v, S.a, S.b].some(p => Math.hypot(V.X(p[0]) - x, V.Y(p[1]) - y) < 28)) || (api.step === 4 && Math.hypot(V.X(S.P[0]) - x, V.Y(S.P[1]) - y) < 28);
      api.el.style.cursor = near ? 'grab' : '';
    };
    const up = () => { drag = null; };
    api.el.addEventListener('pointerdown', down); api.el.addEventListener('pointermove', move); api.el.addEventListener('pointerup', up);

    const T = (x, y) => {           // apply animated matrix + optional relu fold
      const M = S.dM; let nx = M[0] * x + M[1] * y, ny = M[2] * x + M[3] * y;
      if (api.step === 3) { nx = Lab.lerp(x, nx, S.lin); ny = Lab.lerp(y, ny, S.lin); nx = Lab.lerp(nx, Math.max(0, nx), S.fold); ny = Lab.lerp(ny, Math.max(0, ny), S.fold); }
      return [nx, ny];
    };


    /* ---------- ReLU deep dive (steps 4–6) ---------- */
    const relu = v => Math.max(0, v);
    const plane = (shade) => {
      ctx.save(); g.rrect(ctx, V.x, V.y, V.w, V.h, 24); ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,.015)'; ctx.fillRect(V.x, V.y, V.w, V.h);
      if (shade) {
        const q = [[0, 0, 5, 5, C.mint, .07], [-5, 0, 0, 5, C.cyan, .06], [0, -5, 5, 0, C.amber, .06], [-5, -5, 0, 0, C.rose, .07]];
        q.forEach(([x0, y0, x1, y1, col, a]) => { ctx.fillStyle = Lab.rgba(col, a * shade); ctx.fillRect(V.X(x0), V.Y(y1), V.X(x1) - V.X(x0), V.Y(y0) - V.Y(y1)); });
      }
      for (let k = -5; k <= 5; k++) { g.line(ctx, V.X(k), V.y, V.X(k), V.y + V.h, 'rgba(255,255,255,.05)', 1); g.line(ctx, V.x, V.Y(k), V.x + V.w, V.Y(k), 'rgba(255,255,255,.05)', 1); }
      ctx.restore();
      g.line(ctx, V.X(-5), V.Y(0), V.X(5), V.Y(0), 'rgba(255,255,255,.45)', 1.4);
      g.line(ctx, V.X(0), V.Y(-5), V.X(0), V.Y(5), 'rgba(255,255,255,.45)', 1.4);
      g.text(ctx, 'x', V.X(5) - 12, V.Y(0) - 12, { size: 15, font: 'serif', italic: true, color: C.fg3 });
      g.text(ctx, 'y', V.X(0) + 12, V.Y(5) + 14, { size: 15, font: 'serif', italic: true, color: C.fg3 });
    };

    // ---- step 6: a tiny random ReLU net, its creases cached offscreen
    let net = null, img = null, prevImg = null, xfade = 1;
    const H = 8;
    S.rebuild = () => {
      const rnd = Lab.rng(S.seed * 131 + 1), gs = () => Lab.gauss(rnd);
      const layers = []; let fin = 2;
      for (let l = 0; l < S.L; l++) {
        const sc = l === 0 ? .55 : 1.25 / Math.sqrt(fin);
        layers.push({ W: Array.from({ length: H }, () => Array.from({ length: fin }, () => gs() * sc)), b: Array.from({ length: H }, () => gs() * (l === 0 ? 1.4 : .5)) });
        fin = H;
      }
      net = { layers, out: { w: Array.from({ length: H }, () => gs() / Math.sqrt(H) * 1.6), b: gs() * .3 } };
      // offscreen render: region tint (by activation pattern), creases, decision boundary
      const N = Math.round(Lab.clamp((V ? V.w : 400) * Math.min(2, devicePixelRatio || 1), 220, api.mobile ? 340 : 520)), off = document.createElement('canvas'); off.width = off.height = N;
      const o = off.getContext('2d'), id = o.createImageData(N, N);
      const pat = new Float64Array(N * N), out = new Float32Array(N * N);
      const seen = new Set();
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        let h = [-5 + 10 * (i + .5) / N, 5 - 10 * (j + .5) / N], key = 0, mul = 1;
        for (const Ly of layers) {
          const nh = Ly.W.map((row, u) => { let z = Ly.b[u]; for (let q = 0; q < row.length; q++) z += row[q] * h[q]; if (z > 0) key += mul; mul *= 2; return relu(z); });
          h = nh;
        }
        let y = net.out.b; for (let u = 0; u < H; u++) y += net.out.w[u] * h[u];
        pat[j * N + i] = key; out[j * N + i] = y; seen.add(key);
      }
      // centre the output so the decision boundary always crosses the picture
      const med = Float32Array.from(out).sort()[(N * N) >> 1];
      for (let k = 0; k < N * N; k++) out[k] -= med; net.out.b -= med;
      const hueOf = k => { const x = Math.sin(k * 12.9898 + S.seed) * 43758.5453; return (x - Math.floor(x)) * 360; };
      const hsl = (hh, sat, li) => { const a = sat * Math.min(li, 1 - li), f = n => { const kk = (n + hh / 30) % 12; return li - a * Math.max(-1, Math.min(kk - 3, 9 - kk, 1)); }; return [f(0) * 255, f(8) * 255, f(4) * 255]; };
      const pos = [244, 184, 111], neg = [111, 227, 240], bg = [9, 10, 18];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const k = j * N + i, rc = hsl(hueOf(pat[k]), .6, .58), sc = out[k] > 0 ? pos : neg;
        const crease = (i < N - 1 && pat[k] !== pat[k + 1]) || (j < N - 1 && pat[k] !== pat[k + N]);
        const edge = (i < N - 1 && (out[k] > 0) !== (out[k + 1] > 0)) || (j < N - 1 && (out[k] > 0) !== (out[k + N] > 0));
        for (let c = 0; c < 3; c++) {
          let v = bg[c] + (rc[c] - bg[c]) * .07 + (sc[c] - bg[c]) * .17;
          if (crease) v += (255 - v) * .2;
          if (edge) v += (255 - v) * .92;
          id.data[k * 4 + c] = v;
        }
        id.data[k * 4 + 3] = 255;
      }
      o.putImageData(id, 0, 0);
      prevImg = img; img = off; xfade = prevImg ? 0 : 1;
      S.regions = seen.size;
      if (S.nro) { S.nro.set('n', `约 ${seen.size} 块`); S.nro.set('f', `${S.L * H} 道`); }
    };

    const deep = (dt, t, step, mob) => {
      if (step === 4) {
        plane(1);
        // quadrant captions
        const cap = (txt, x, y, col, al) => g.text(ctx, txt, V.X(x), V.Y(y), { size: mob ? 11 : 13, color: Lab.rgba(col, .9), align: al || 'center', font: 'sc' });
        cap('不动', 2.5, 4.3, C.mint); cap('x 归零 → 贴到竖轴', -2.5, 4.3, C.cyan); cap('y 归零 → 贴到横轴', 2.5, -4.4, C.amber); cap('全归零 → 原点', -2.5, -4.4, C.rose);
        // the move: P -> ReLU(P), looping
        S.pT += dt * .55; const ph = S.pT % 2.2, u = Lab.ease.inOut(Lab.clamp((ph - .5) / 1, 0, 1));
        const [px, py] = S.P, rx = relu(px), ry = relu(py), mx = Lab.lerp(px, rx, u), my = Lab.lerp(py, ry, u);
        const moved = rx !== px || ry !== py;
        if (moved) {
          g.line(ctx, V.X(px), V.Y(py), V.X(rx), V.Y(ry), 'rgba(255,255,255,.35)', 1.2, [4, 5]);
          g.glow(ctx, V.X(rx), V.Y(ry), 34, api.A, .45);
          g.circle(ctx, V.X(rx), V.Y(ry), 7, Lab.rgba(api.A, .25), api.A, 1.6);
          g.text(ctx, `ReLU → (${+rx.toFixed(2)}, ${+ry.toFixed(2)})`, V.X(rx) + (rx > 3 ? -12 : 12), V.Y(ry) + (ry < .5 ? -16 : 18), { size: mob ? 12 : 14, font: 'mono', color: api.A, align: rx > 3 ? 'right' : 'left' });
          g.circle(ctx, V.X(mx), V.Y(my), 5, '#fff');
        } else g.glow(ctx, V.X(px), V.Y(py), 40, C.mint, .4);
        g.circle(ctx, V.X(px), V.Y(py), 8, 'rgba(255,255,255,.12)', '#fff', 1.6);
        g.text(ctx, `P (${+px.toFixed(2)}, ${+py.toFixed(2)})`, V.X(px) + (px > 3 ? -12 : 12), V.Y(py) + (py < 0 ? 20 : -16), { size: mob ? 12 : 14, font: 'mono', color: '#fff', align: px > 3 ? 'right' : 'left' });
        if (S.pro) {
          S.pro.set('p', `(${+px.toFixed(2)}, ${+py.toFixed(2)})`); S.pro.set('r', `(${+rx.toFixed(2)}, ${+ry.toFixed(2)})`, moved ? 'good' : '');
          S.pro.set('what', px >= 0 && py >= 0 ? '都非负，不动' : px < 0 && py < 0 ? '都是负数 → 原点' : px < 0 ? 'x 被压成 0' : 'y 被压成 0');
        }
        api.cap.textContent = '拖动白点 P';
      }

      if (step === 5) {
        S.lf = Lab.damp(S.lf, S.lfT, 2.6, dt);
        const f = S.lf, k = S.k, c = S.c;
        plane(f);
        const X0 = -6, X1 = 6, n = 240, lineP = x => [x, k * x + c];
        // original line, dashed
        ctx.save(); g.rrect(ctx, V.x, V.y, V.w, V.h, 24); ctx.clip();
        const [a0, a1] = [lineP(X0), lineP(X1)];
        g.line(ctx, V.X(a0[0]), V.Y(a0[1]), V.X(a1[0]), V.Y(a1[1]), 'rgba(255,255,255,.28)', 1.2, [5, 6]);
        // folded image, segment colored by which region the source point came from
        let last = null;
        for (let s2 = 0; s2 <= n; s2++) {
          const x = X0 + (X1 - X0) * s2 / n, [sx, sy] = lineP(x);
          const tx = Lab.lerp(sx, relu(sx), f), ty = Lab.lerp(sy, relu(sy), f);
          const col = sx >= 0 && sy >= 0 ? api.A : sx < 0 && sy < 0 ? C.rose : sx < 0 ? C.cyan : C.amber;
          if (last) { ctx.lineCap = 'round'; g.line(ctx, V.X(last[0]), V.Y(last[1]), V.X(tx), V.Y(ty), col, 3.2); }
          last = [tx, ty];
        }
        ctx.restore();
        // sample points travelling
        [-2, -.5, 1, 2.5].forEach(x => { const [sx, sy] = lineP(x); g.circle(ctx, V.X(Lab.lerp(sx, relu(sx), f)), V.Y(Lab.lerp(sy, relu(sy), f)), 3.4, '#fff'); });
        // kinks = where the line crosses an axis
        const kinks = [];
        if (Math.abs(c) > .02) kinks.push([0, c]);
        if (Math.abs(k) > .02) { const xr = -c / k; if (Math.abs(xr) < 5) kinks.push([xr, 0]); }
        let shown = 0;
        kinks.forEach(([kx, ky]) => {
          const tx = relu(kx), ty = relu(ky);
          if (Math.abs(ty) > 5) return;
          shown++;
          g.glow(ctx, V.X(tx), V.Y(ty), 30, '#fff', .35 * f);
          g.circle(ctx, V.X(tx), V.Y(ty), 6, 'rgba(255,255,255,.1)', Lab.rgba('#ffffff', .9 * f), 1.4);
          if (f > .6) g.text(ctx, '拐角', V.X(tx) + (shown === 1 ? -10 : 10), V.Y(ty) + (shown === 1 ? -14 : 18), { size: 12, font: 'sc', color: C.fg, alpha: f, align: shown === 1 ? 'right' : 'left' });
        });
        g.text(ctx, `y = ${k.toFixed(2)}x ${c >= 0 ? '+' : '−'} ${Math.abs(c).toFixed(2)}`, V.x + 16, V.y + 22, { size: mob ? 12 : 14, font: 'mono', color: C.fg2 });
        g.text(ctx, f > .5 ? `ReLU 之后 · ${shown} 个拐角` : '原来的直线', V.x + V.w - 16, V.y + 22, { size: mob ? 12 : 14, font: 'sc', color: f > .5 ? api.A : C.fg3, align: 'right' });
        api.cap.textContent = '调斜率和截距，按“折！”';
      }

      if (step === 6) {
        if (!img) S.rebuild();
        xfade = Math.min(1, xfade + dt * 2.2);
        ctx.save(); g.rrect(ctx, V.x, V.y, V.w, V.h, 24); ctx.clip(); ctx.imageSmoothingEnabled = true;
        if (prevImg && xfade < 1) { ctx.globalAlpha = 1 - xfade; ctx.drawImage(prevImg, V.x, V.y, V.w, V.h); }
        ctx.globalAlpha = xfade; ctx.drawImage(img, V.x, V.y, V.w, V.h); ctx.globalAlpha = 1;
        // slow light sweep over the creases
        const sw = (t * .12) % 1.4 - .2, gx = V.x + V.w * sw;
        const lg = ctx.createLinearGradient(gx - 80, 0, gx + 80, 0); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(.5, 'rgba(255,255,255,.05)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = lg; ctx.fillRect(V.x, V.y, V.w, V.h);
        ctx.restore();
        g.rrect(ctx, V.x, V.y, V.w, V.h, 24); ctx.strokeStyle = C.hair; ctx.lineWidth = 1; ctx.stroke();
        // legend
        const ly = V.y + V.h + (mob ? 14 : 22);
        if (ly < api.H - 10) {
          g.circle(ctx, V.x + 8, ly, 4, C.amber); g.text(ctx, '输出 > 0', V.x + 18, ly, { size: 11.5, color: C.fg3 });
          g.circle(ctx, V.x + 92, ly, 4, C.cyan); g.text(ctx, '输出 < 0', V.x + 102, ly, { size: 11.5, color: C.fg3 });
          g.line(ctx, V.x + 176, ly, V.x + 196, ly, '#fff', 2); g.text(ctx, '分界线', V.x + 202, ly, { size: 11.5, color: C.fg3 });
        }
        g.text(ctx, `${S.L} 层 · 约 ${S.regions} 块`, V.x + V.w - 16, V.y + 22, { size: mob ? 12 : 14, font: 'mono', color: C.fg, align: 'right' });
        api.cap.textContent = '每一块里，网络都只是一个普通的线性函数';
      }
    };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile, step = api.step;
      for (let i = 0; i < 4; i++) S.dM[i] = Lab.damp(S.dM[i], S.M[i], 4.5, dt);
      if (S.playing) { if (S.lin < 1) S.lin = Math.min(1, S.lin + dt * .7); else if (S.fold < 1) S.fold = Math.min(1, S.fold + dt * .55); else S.playing = false; }
      V = Lab.view({ x: A.x, y: A.y, w: A.w, h: A.h }, -5, 5, -5, 5, true);
      if (step >= 4) { deep(dt, t, step, mob); return; }

      // ---- grid (transformed)
      ctx.save(); ctx.beginPath(); g.rrect(ctx, V.x, V.y, V.w, V.h, 24); ctx.clip();
      const R = 9;
      for (let k = -R; k <= R; k++) {
        const major = k === 0;
        for (const dir of [0, 1]) {
          ctx.beginPath();
          for (let s = 0; s <= 48; s++) {
            const u = -R + 2 * R * s / 48; const [x, y] = dir ? T(k, u) : T(u, k);
            s ? ctx.lineTo(V.X(x), V.Y(y)) : ctx.moveTo(V.X(x), V.Y(y));
          }
          ctx.strokeStyle = major ? 'rgba(255,255,255,.35)' : (dir ? Lab.rgba(api.A2, .16) : Lab.rgba(api.A, .16)); ctx.lineWidth = major ? 1.2 : 1; ctx.stroke();
        }
      }
      // faint original grid for reference when transformed
      if (step >= 2) for (let k = -5; k <= 5; k++) { g.line(ctx, V.X(k), V.y, V.X(k), V.y + V.h, 'rgba(255,255,255,.035)', 1); g.line(ctx, V.x, V.Y(k), V.x + V.w, V.Y(k), 'rgba(255,255,255,.035)', 1); }
      ctx.restore();

      if (step >= 2) {
        // creature
        pts.forEach(([x, y, c]) => { const [nx, ny] = T(x, y); g.circle(ctx, V.X(nx), V.Y(ny), 2.4, c ? Lab.rgba(C.cyan, .9) : Lab.rgba(C.rose, .9)); });
        // basis vectors
        const [ix, iy] = T(1, 0), [jx, jy] = T(0, 1);
        g.arrow(ctx, V.X(0), V.Y(0), V.X(ix), V.Y(iy), api.A, 2.6, 11);
        g.arrow(ctx, V.X(0), V.Y(0), V.X(jx), V.Y(jy), C.mint, 2.6, 11);
        g.text(ctx, 'î', V.X(ix) + 10, V.Y(iy) + 12, { size: 18, font: 'serif', italic: true, color: api.A });
        g.text(ctx, 'ĵ', V.X(jx) - 16, V.Y(jy) - 8, { size: 18, font: 'serif', italic: true, color: C.mint });
        // unit square image
        const q = [T(0, 0), T(1, 0), T(1, 1), T(0, 1)];
        ctx.beginPath(); q.forEach(([x, y], i) => i ? ctx.lineTo(V.X(x), V.Y(y)) : ctx.moveTo(V.X(x), V.Y(y))); ctx.closePath();
        ctx.fillStyle = Lab.rgba(api.A, .14); ctx.fill();
        const M = S.dM;
        if (S.mro) { S.mro.set('m', `[${M[0].toFixed(1)} ${M[1].toFixed(1)}; ${M[2].toFixed(1)} ${M[3].toFixed(1)}]`); S.mro.set('det', (M[0] * M[3] - M[1] * M[2]).toFixed(2)); }
        if (step >= 3) {
          const phase = S.fold > 0 ? `ReLU 折叠 ${(S.fold * 100).toFixed(0)}%` : `乘以 W ${(S.lin * 100).toFixed(0)}%`;
          g.text(ctx, phase, V.x + V.w - 12, V.y + 18, { align: 'right', size: 13, font: 'mono', color: C.fg2 });
        }
        api.cap.textContent = `W = [${M.map(v => v.toFixed(2)).join(', ')}]`;
      }

      if (step === 0) {
        const [x, y] = S.v;
        g.line(ctx, V.X(x), V.Y(0), V.X(x), V.Y(y), 'rgba(255,255,255,.3)', 1, [3, 4]);
        g.line(ctx, V.X(0), V.Y(y), V.X(x), V.Y(y), 'rgba(255,255,255,.3)', 1, [3, 4]);
        g.glow(ctx, V.X(x), V.Y(y), 40, api.A, .35);
        g.arrow(ctx, V.X(0), V.Y(0), V.X(x), V.Y(y), api.A, 3, 13);
        g.circle(ctx, V.X(x), V.Y(y), 7, 'rgba(255,255,255,.12)', '#fff', 1.4);
        g.text(ctx, `[${x}, ${y}]`, V.X(x) + 14, V.Y(y) - 16, { size: 17, font: 'mono', color: C.fg });
        g.text(ctx, String(x), V.X(x), V.Y(0) + (y >= 0 ? 16 : -14), { align: 'center', size: 12, font: 'mono', color: C.fg3 });
        g.text(ctx, String(y), V.X(0) + (x >= 0 ? -10 : 10), V.Y(y), { align: x >= 0 ? 'right' : 'left', size: 12, font: 'mono', color: C.fg3 });
        api.cap.textContent = '拖动箭头尖端';
      }

      if (step === 1) {
        const a = S.a, b = S.b, dot = a[0] * b[0] + a[1] * b[1], la = Math.hypot(...a) || 1;
        const proj = dot / (la * la); const px = a[0] * proj, py = a[1] * proj;
        const col = dot > .3 ? C.mint : dot < -.3 ? C.rose : C.fg2;
        // extended line of a
        g.line(ctx, V.X(-a[0] * 3), V.Y(-a[1] * 3), V.X(a[0] * 3), V.Y(a[1] * 3), 'rgba(255,255,255,.08)', 1);
        // shadow (projection)
        g.line(ctx, V.X(b[0]), V.Y(b[1]), V.X(px), V.Y(py), 'rgba(255,255,255,.3)', 1, [3, 4]);
        ctx.lineCap = 'round'; g.line(ctx, V.X(0), V.Y(0), V.X(px), V.Y(py), Lab.rgba(col, .85), 7); ctx.lineCap = 'butt';
        // angle arc
        const aa = Math.atan2(a[1], a[0]), ab = Math.atan2(b[1], b[0]);
        let d = ab - aa; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        ctx.beginPath(); ctx.arc(V.X(0), V.Y(0), 34, -aa, -aa - d, d > 0); ctx.strokeStyle = Lab.rgba(col, .7); ctx.lineWidth = 1.5; ctx.stroke();
        g.glow(ctx, V.X(a[0]), V.Y(a[1]), 34, api.A, .3);
        g.arrow(ctx, V.X(0), V.Y(0), V.X(a[0]), V.Y(a[1]), api.A, 3, 13);
        g.arrow(ctx, V.X(0), V.Y(0), V.X(b[0]), V.Y(b[1]), '#ffffff', 3, 13);
        [a, b].forEach(p => g.circle(ctx, V.X(p[0]), V.Y(p[1]), 7, 'rgba(255,255,255,.1)', '#fff', 1.2));
        g.text(ctx, 'a', V.X(a[0]) + 12, V.Y(a[1]) + 14, { size: 20, font: 'serif', italic: true, color: api.A });
        g.text(ctx, 'b', V.X(b[0]) + 12, V.Y(b[1]) - 12, { size: 20, font: 'serif', italic: true, color: '#fff' });
        g.text(ctx, `a·b = ${a[0]}×${b[0]} + ${a[1]}×${b[1]} = ${dot.toFixed(2)}`, V.x + V.w / 2, V.y + V.h - 18, { align: 'center', size: mob ? 12 : 15, font: 'mono', color: col });
        if (S.ro) { S.ro.set('dot', dot.toFixed(2), dot > .3 ? 'good' : dot < -.3 ? 'bad' : ''); S.ro.set('ang', Math.abs(d * 180 / Math.PI).toFixed(0) + '°'); }
        api.cap.textContent = '拖动 a 或 b 的尖端';
      }
    };
    S.destroy = () => { api.el.removeEventListener('pointerdown', down); api.el.removeEventListener('pointermove', move); api.el.removeEventListener('pointerup', up); };
    return S;
  },
});
})();
