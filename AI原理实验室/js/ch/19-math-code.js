/* 编程 · 数学变成代码 — vectors are arrays, matrices are rows in memory, weighted sum is a loop, matmul is three loops, autograd */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  tensor:   { name: '张量 Tensor', def: '多维数组。0 维是一个数，1 维是向量，2 维是矩阵，3 维以上统称张量。PyTorch 里所有数据都是张量。', ch: 'math-code' },
  autograd: { name: '自动求导', def: '框架在前向计算时记下每一步，反向时自动用链式法则算出每个参数的梯度。你只写前向，梯度一行 .backward() 就有了。', ch: 'math-code' },
});

const X = [0.2, 0.5, 0.9], W = [0.4, -0.3, 0.8], B0 = 0.1;

L.chapter('math-code', {
  learn: ['向量 = 数组', '矩阵在内存里排成一行', '加权求和 = 一个循环', '矩阵乘法 = 三层循环', '求导交给框架'],
  takeaway: '纸上的公式，在电脑里就是数组和循环。PyTorch 把循环交给 GPU 并行去跑，把求导交给链式法则自动完成。',
  steps: [
    {
      title: '向量，就是一串挨着放的数',
      body: `<p>第 1 章的输入 [0.2, 0.5, 0.9]，在电脑里就是内存里<b>挨着放</b>的三个数。每个 FP32 占 4 个字节，所以地址依次是 0、4、8。</p>
             <p>在 PyTorch 里，这叫一个 ${Lab.term('tensor', '张量')}。它记得自己的形状（shape）和精度（dtype）。</p>`,
      key: '“向量有几维”，在代码里就是“数组有多长”。',
      ui(el) { Lab.ui.code(el, 'import torch\nx = torch.tensor([0.2, 0.5, 0.9])\nprint(x.shape)   # torch.Size([3])\nprint(x.dtype)   # torch.float32'); },
    },
    {
      title: '矩阵在内存里，排成一长条',
      body: `<p>内存只有一维：一个格子挨着一个格子。一个 3 行 4 列的矩阵，存的时候是<b>一行接一行</b>摊平成 12 个数。</p>
             <p>第 i 行第 j 列在第 <b>i × 4 + j</b> 个位置。“每往下一行，要跳过 4 个数”，这个 4 叫步长（stride）。</p>`,
      key: '同一块内存，换一种“形状”去读，就是 reshape / view——不用复制数据，所以几乎不花时间。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 0, label: '看成表格' }, { value: 1, label: '内存里的样子' }], value: S.flat, onChange: v => { S.flat = v; } });
        Lab.ui.code(el, 'A = torch.arange(12.).reshape(3, 4)\nprint(A[1, 2])     # 第 1 行第 2 列 = 6\nprint(A.stride())  # (4, 1)');
      },
    },
    {
      title: '加权求和，就是一个循环',
      body: `<p>第 1 章的公式 ${Lab.tex('y = w_1x_1 + w_2x_2 + w_3x_3 + b')}，写成代码就是：拿一个“累加器”，从 0 开始，每次乘一对、加上去。</p>
             <p>右边一步步演示。实际使用时没人写循环——一个 <b>@</b>（矩阵乘法符号）就够了，底层会交给高度优化的代码去算。</p>`,
      key: '循环写法讲清楚原理，@ 写法跑得快。两者结果完全一样。',
      ui(el) { Lab.ui.code(el, '# 循环写法\ny = b\nfor i in range(3):\n    y += w[i] * x[i]\n\n# 实际写法\ny = w @ x + b'); },
    },
    {
      title: '矩阵乘法：三层循环，GPU 一起算',
      body: `<p>矩阵乘法 C = A × B：C 里的每一格，都是 A 的一行和 B 的一列做一次加权求和。写成代码是三层循环。</p>
             <p>CPU 一格一格地算；GPU 有上万个核心，把 C 切成小块，<b>所有块同时算</b>。大模型里 90% 以上的计算都是矩阵乘法，这就是为什么要用 GPU。</p>`,
      key: '每一格的计算互不依赖——这种“可以拆开同时做”的问题，正是 GPU 最擅长的。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 'cpu', label: 'CPU：一格一格' }, { value: 'gpu', label: 'GPU：分块同时' }], value: S.dev, onChange: v => { S.dev = v; S.t3 = 0; } });
        Lab.ui.code(el, 'for i in range(n):\n    for j in range(m):\n        for k in range(d):\n            C[i, j] += A[i, k] * B[k, j]\n\nC = A @ B   # 同样的事，交给 GPU');
      },
    },
    {
      title: '求导，交给框架',
      body: `<p>第 6 章手算的链式法则，在 PyTorch 里一行就有了。框架在前向时<b>记下每一步运算</b>，组成一张计算图；调用 <b>backward()</b>，它沿着图从后往前，用链式法则算出每个参数的梯度。这叫 ${Lab.term('autograd')}。</p>
             <p>右边：w=2, x=3, b=1, 目标 t=10。先前向算出 loss = 9，再反向得到 w 的梯度 −18。</p>`,
      key: '你只需要写前向（模型怎么算），梯度永远是自动的。这就是深度学习框架最核心的价值。',
      ui(el) { Lab.ui.code(el, 'w = torch.tensor(2.0, requires_grad=True)\nx, b, t = 3.0, 1.0, 10.0\nloss = (w * x + b - t) ** 2   # 前向：9\nloss.backward()               # 反向\nprint(w.grad)                 # -18'); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { flat: 0, dev: 'cpu', t3: 0, vis: [1, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 6) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3, d4].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['内存 · FP32 每个数 4 字节', '行优先（row-major）存储', 'y = w · x + b', 'C = A × B', '计算图 · 前向与反向'][api.step] || '';
    };

    function d0(A, t, mob) {
      const cw = Math.min(mob ? 90 : 150, (A.w - 20) / 3), ch = mob ? 50 : 70, x0 = A.x + (A.w - cw * 3) / 2, y = A.y + A.h * .25;
      T('内存', x0, y - 30, { size: mob ? 11 : 13, color: C.fg3 });
      X.forEach((v, i) => {
        const x = x0 + i * cw, k = .5 + .5 * Math.sin(t * 2 - i);
        g.glow(ctx, x + cw / 2, y + ch / 2, cw * .5, api.A, .08 + .08 * k);
        box(x + 2, y, cw - 4, ch, 8, L.rgba(api.A, .12), L.rgba(api.A, .6));
        T(String(v), x + cw / 2, y + ch / 2, { align: 'center', size: mob ? 18 : 26, font: 'serif', color: C.fg });
        T(`地址 ${i * 4}`, x + cw / 2, y + ch + 16, { align: 'center', size: mob ? 10 : 12, font: 'mono', color: C.fg3 });
        T(`x[${i}]`, x + cw / 2, y - 12, { align: 'center', size: mob ? 10 : 12, font: 'mono', color: api.A });
      });
      // 32-bit zoom of first element
      const zy = y + ch + (mob ? 50 : 80), b = (() => { const dv = new DataView(new ArrayBuffer(4)); dv.setFloat32(0, X[0]); return dv.getUint32(0); })();
      const bs = Math.min(mob ? 9 : 16, (A.w - 20) / 34);
      const zx = A.x + (A.w - 32 * (bs + 1)) / 2;
      g.line(ctx, x0 + 2, y + ch + 26, zx, zy - 6, 'rgba(255,255,255,.15)', 1); g.line(ctx, x0 + cw - 2, y + ch + 26, zx + 32 * (bs + 1), zy - 6, 'rgba(255,255,255,.15)', 1);
      for (let i = 0; i < 32; i++) { const bit = (b >>> (31 - i)) & 1, col = i === 0 ? C.rose : i < 9 ? C.gold : C.cyan; box(zx + i * (bs + 1), zy, bs, bs * 1.5, 2, bit ? L.rgba(col, .85) : L.rgba(col, .12)); }
      T('0.2 在内存里：32 个比特（上一章讲过）', A.x + A.w / 2, zy + bs * 1.5 + 18, { align: 'center', size: mob ? 10.5 : 12.5, color: C.fg3 });
    }

    function d1(A, t, mob, dt) {
      const k = Lab.ease.inOut(L.clamp(dmp('flat', S.flat, dt, 4), 0, 1));
      const cs = Math.min(mob ? 26 : 50, (A.w - 20) / 12.5);
      const gx = A.x + (A.w - cs * 4) / 2, gy = A.y + A.h * .18, fx = A.x + (A.w - cs * 12) / 2, fy = A.y + A.h * .62;
      const hi = Math.floor(t * 1.2) % 12;
      for (let n = 0; n < 12; n++) {
        const i = Math.floor(n / 4), j = n % 4;
        const x = L.lerp(gx + j * cs, fx + n * cs, k), y = L.lerp(gy + i * cs * 1.1, fy, k);
        const rowCol = [C.ice, api.A, C.gold][i], on = n === hi;
        box(x + 2, y + 2, cs - 4, cs - 4, 6, L.rgba(rowCol, on ? .5 : .16), L.rgba(rowCol, on ? 1 : .5), on ? 1.6 : 1);
        T(String(n), x + cs / 2, y + cs / 2, { align: 'center', size: mob ? 11 : 15, font: 'mono', color: C.fg });
        if (k > .9) T(String(n * 4), fx + n * cs + cs / 2, fy + cs + 14, { align: 'center', size: 9.5, font: 'mono', color: C.fg4 });
      }
      const i = Math.floor(hi / 4), j = hi % 4;
      T(`A[${i}, ${j}]  →  第 ${i} × 4 + ${j} = ${hi} 个`, A.x + A.w / 2, A.y + A.h - 24, { align: 'center', size: mob ? 13 : 17, font: 'mono', color: C.fg });
      if (k < .1) T('3 行 × 4 列', gx + cs * 2, gy - 18, { align: 'center', size: 12, color: C.fg3 });
      if (k > .9 && !mob) T('内存地址（字节）', fx, fy + cs + 32, { size: 11, color: C.fg3 });
    }

    function d2(A, t, mob) {
      const cyc = 5.5, u = t % cyc, step = Math.min(4, Math.floor(u / 1.1));   // 0..3 = adding term i, 4 = done (+b)
      const cw = mob ? 54 : 84, rowY = [A.y + A.h * .18, A.y + A.h * .34], x0 = A.x + (A.w - cw * 3) / 2;
      T('w', x0 - 16, rowY[0] + 18, { align: 'right', size: 14, font: 'serif', color: C.fg3 });
      T('x', x0 - 16, rowY[1] + 18, { align: 'right', size: 14, font: 'serif', color: C.fg3 });
      let acc = B0;
      for (let i = 0; i < 3; i++) {
        const on = i === step, done = i < step;
        if (done) acc += W[i] * X[i];
        [W[i], X[i]].forEach((v, r) => box(x0 + i * cw + 3, rowY[r], cw - 6, 36, 8, L.rgba(on ? C.gold : api.A, on ? .35 : done ? .08 : .15), L.rgba(on ? C.gold : api.A, on ? 1 : .4)));
        T(String(W[i]), x0 + i * cw + cw / 2, rowY[0] + 18, { align: 'center', size: mob ? 13 : 17, font: 'mono', color: C.fg });
        T(String(X[i]), x0 + i * cw + cw / 2, rowY[1] + 18, { align: 'center', size: mob ? 13 : 17, font: 'mono', color: C.fg });
        if (on) T(`${W[i]} × ${X[i]} = ${(W[i] * X[i]).toFixed(2)}`, A.x + A.w / 2, rowY[1] + 70, { align: 'center', size: mob ? 13 : 16, font: 'mono', color: C.gold });
      }
      const ay = A.y + A.h * .66;
      box(A.x + A.w / 2 - (mob ? 80 : 120), ay - 30, mob ? 160 : 240, 60, 14, 'rgba(255,255,255,.03)', L.rgba(api.A, .6));
      T('累加器 y', A.x + A.w / 2, ay - 44, { align: 'center', size: 12, color: C.fg3 });
      T(acc.toFixed(2), A.x + A.w / 2, ay, { align: 'center', size: mob ? 24 : 34, font: 'serif', color: step === 4 ? C.mint : C.fg });
      T(step === 4 ? `完成：y = ${(B0 + W.reduce((s, w, i) => s + w * X[i], 0)).toFixed(2)}` : `从 b = ${B0} 开始，第 ${step + 1} 圈循环`, A.x + A.w / 2, ay + 50, { align: 'center', size: mob ? 11 : 13, color: C.fg2 });
    }

    function d3(A, t, mob, dt) {
      S.t3 += dt;
      const N = 12, cs = Math.min((A.w - 20) / N, (A.h - 90) / N), gx = A.x + (A.w - cs * N) / 2, gy = A.y + 40;
      const gpu = S.dev === 'gpu', total = N * N;
      const done = gpu ? Math.min(total, Math.floor(S.t3 * 1.2) * 16) : Math.min(total, Math.floor(S.t3 * 14));
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const n = gpu ? ((Math.floor(i / 3) * 4 + Math.floor(j / 3)) * 9 + (i % 3) * 3 + j % 3) : i * N + j;
        const blk = Math.floor(i / 3) * 4 + Math.floor(j / 3);
        const on = gpu ? (Math.floor(S.t3 * 1.2) >= 1) : n < done;
        const hue = gpu ? [C.ice, api.A, C.gold, C.violet][blk % 4] : api.A;
        box(gx + j * cs + 1, gy + i * cs + 1, cs - 2, cs - 2, 3, on ? L.rgba(hue, .55) : 'rgba(255,255,255,.04)');
      }
      if (gpu) for (let k = 0; k <= N; k += 3) { g.line(ctx, gx + k * cs, gy, gx + k * cs, gy + N * cs, 'rgba(255,255,255,.3)', 1); g.line(ctx, gx, gy + k * cs, gx + N * cs, gy + k * cs, 'rgba(255,255,255,.3)', 1); }
      const fin = gpu ? S.t3 * 1.2 >= 1 : done >= total;
      T(gpu ? (fin ? '16 个块同时算完：1 轮' : '分配到 16 组核心…') : `已经算了 ${done} / ${total} 格`, A.x, A.y + 12, { size: mob ? 12 : 15, color: fin ? C.mint : C.fg });
      if (fin && S.t3 > (gpu ? 3 : 14)) S.t3 = 0;
      T('真实的 GPU 有上万个核心，一个大矩阵会被切成成千上万块', A.x + A.w / 2, gy + N * cs + 22, { align: 'center', size: mob ? 10.5 : 12, color: C.fg3 });
    }

    function d4(A, t, mob) {
      const cyc = 6, u = t % cyc, back = u > 3;
      const nodes = [
        { id: 'w', x: .06, y: .2, label: 'w', v: '2', gr: '−18' }, { id: 'x', x: .06, y: .5, label: 'x', v: '3' },
        { id: 'mul', x: .3, y: .35, label: '×', v: '6', gr: '−6' }, { id: 'b', x: .3, y: .7, label: 'b', v: '1', gr: '−6' },
        { id: 'add', x: .52, y: .5, label: '+', v: '7', gr: '−6' }, { id: 't', x: .52, y: .85, label: 't', v: '10' },
        { id: 'sub', x: .72, y: .62, label: '−', v: '−3', gr: '−6' }, { id: 'sq', x: .92, y: .62, label: '( )²', v: '9', gr: '1' },
      ];
      const P = id => { const n = nodes.find(m => m.id === id); return [A.x + n.x * A.w, A.y + 20 + n.y * (A.h - 70)]; };
      const edges = [['w', 'mul'], ['x', 'mul'], ['mul', 'add'], ['b', 'add'], ['add', 'sub'], ['t', 'sub'], ['sub', 'sq']];
      const fwdK = L.clamp(u / 2.6, 0, 1) * edges.length, bwdK = L.clamp((u - 3) / 2.6, 0, 1) * edges.length;
      edges.forEach(([a, b], i) => {
        const [x1, y1] = P(a), [x2, y2] = P(b);
        const lit = back ? edges.length - 1 - i < bwdK : i < fwdK;
        g.line(ctx, x1, y1, x2, y2, lit ? L.rgba(back ? C.rose : api.A, .8) : 'rgba(255,255,255,.12)', lit ? 2 : 1);
        if (lit && back) { const k = (t * 1.5 + i * .2) % 1; g.circle(ctx, L.lerp(x2, x1, k), L.lerp(y2, y1, k), 2.5, C.rose); }
      });
      nodes.forEach(n => {
        const [x, y] = P(n.id), r = mob ? 16 : 24, op = ['mul', 'add', 'sub', 'sq'].includes(n.id);
        box(x - r, y - r, r * 2, r * 2, op ? r : 8, 'rgba(12,15,26,.95)', L.rgba(op ? C.fg : api.A, .6));
        T(n.label, x, y, { align: 'center', size: mob ? 12 : 16, font: op ? 'mono' : 'serif', color: C.fg });
        T(n.v, x, y - r - 10, { align: 'center', size: mob ? 10 : 12.5, font: 'mono', color: api.A });
        if (back && n.gr) T(`梯度 ${n.gr}`, x, y + r + 12, { align: 'center', size: mob ? 9.5 : 12, font: 'mono', color: C.rose });
      });
      T(back ? '反向：从 loss 往回，链式法则逐个相乘' : '前向：从左到右算出 loss', A.x, A.y + A.h - 16, { size: mob ? 11 : 14, color: back ? C.rose : api.A });
      if (back && !mob) T('∂loss/∂w = 2(wx+b−t) · x = 2 × (−3) × 3 = −18', A.x + A.w, A.y + A.h - 16, { align: 'right', size: 12, font: 'mono', color: C.fg2 });
    }

    return S;
  },
});
})();
