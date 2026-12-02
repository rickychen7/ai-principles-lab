/* 原理 · 卷积与残差 — one 24×24 picture carried through: a sliding 3×3 kernel, feature hierarchy, pooling, residual shortcut */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  conv:     { name: '卷积', def: '用一个小窗口（卷积核，比如 3×3 个权重）在图上逐格滑动，每到一处做一次加权求和。同一组权重在整张图上反复使用。', ch: 'cnn' },
  cnn:      { name: 'CNN 卷积神经网络', def: '主要由卷积层叠起来的网络。浅层找边缘，深层找形状和物体。图像识别的经典结构。', ch: 'cnn' },
  residual: { name: '残差连接', def: '把一层的输入直接加到它的输出上：y = x + F(x)。给信号和梯度修了一条“近路”，几百层的网络也能训练。Transformer 里也到处都是。', ch: 'cnn' },
});

const N = 24;
const IMG = (() => {   // a small house, 0..1 brightness
  const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, N, N); x.fillStyle = '#fff';
  x.fillRect(5, 11, 14, 10); x.beginPath(); x.moveTo(3, 12); x.lineTo(12, 4); x.lineTo(21, 12); x.closePath(); x.fill();
  x.fillStyle = '#000'; x.fillRect(8, 14, 3, 3); x.fillRect(13, 15, 3, 6);
  const d = x.getImageData(0, 0, N, N).data; return Array.from({ length: N * N }, (_, i) => d[i * 4] / 255);
})();
const KERNELS = {
  v:     { label: '竖边', k: [-1, 0, 1, -2, 0, 2, -1, 0, 1] },
  h:     { label: '横边', k: [-1, -2, -1, 0, 0, 0, 1, 2, 1] },
  blur:  { label: '模糊', k: [1, 1, 1, 1, 1, 1, 1, 1, 1].map(v => v / 9) },
  sharp: { label: '锐化', k: [0, -1, 0, -1, 5, -1, 0, -1, 0] },
};
const conv = (img, k) => { const out = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const yy = L.clamp(y + j, 0, N - 1), xx = L.clamp(x + i, 0, N - 1); s += img[yy * N + xx] * k[(j + 1) * 3 + i + 1]; } out.push(s); } return out; };
const LEVELS = [
  { name: '输入图片', size: '224×224 × 3', w: 1, ch: 3, what: '红、绿、蓝三层像素' },
  { name: '第 1~2 层', size: '112×112 × 64', w: .78, ch: 6, what: '边缘、颜色块' },
  { name: '第 3~10 层', size: '56×56 × 128', w: .58, ch: 9, what: '角、纹理、圆弧' },
  { name: '第 11~30 层', size: '28×28 × 256', w: .42, ch: 12, what: '眼睛、轮子、毛发' },
  { name: '第 31~50 层', size: '7×7 × 512', w: .26, ch: 16, what: '猫脸、车身' },
];

L.chapter('cnn', {
  learn: ['卷积核在图上滑动', '从边缘到物体', '池化', '残差连接'],
  takeaway: 'CNN 用同一个小窗口扫遍整张图，一层层把像素变成越来越抽象的特征；残差连接让网络可以叠到上百层。',
  steps: [
    {
      title: '卷积：一个在图上滑动的小窗口',
      body: `<p>第 1 章的加权求和，用在图片上：拿一个 3×3 的小窗口（<b>卷积核</b>，9 个权重），从左上角开始逐格滑过整张图，每到一处，就把窗口下的 9 个像素做一次加权求和，得到一个新像素。这叫 ${Lab.term('conv')}。</p>
             <p>换一组权重，就找不同的东西：竖边、横边、模糊、锐化。</p>`,
      key: '同一组 9 个权重扫遍整张图——无论房子在左边还是右边，都能被同一个“竖边探测器”找到。这让 CNN 参数少、学得快。',
      real: 'CNN 里的卷积核不是人设计的，是训练出来的：网络自己学会该找什么。',
      ui(el, S) { Lab.ui.chips(el, { options: Object.entries(KERNELS).map(([v, k]) => ({ value: v, label: k.label })), value: S.kern, onChange: v => { S.kern = v; S.sweep = 0; } }); },
    },
    {
      title: '一层一层：从边缘到物体',
      body: `<p>把卷积层一层层叠起来，就是 ${Lab.term('cnn')}。浅层只看得到 3×3 的小块，找的是边缘；越往深，每个位置“看到”的范围越大，找的东西越抽象：角 → 纹理 → 眼睛、轮子 → 整张猫脸。</p>
             <p>图片越来越小，但每个位置的特征（通道）越来越多。最后接一个分类器，输出“是猫的概率”。</p>`,
      key: `这和第 ${Lab.byId.network.n} 章“神经网络折出边界”是同一个道理，只是专门为图片设计了结构：局部连接 + 共享权重。`,
      ui(el, S) { Lab.ui.chips(el, { options: LEVELS.map((l, i) => ({ value: i, label: l.name })), value: S.lvl, onChange: v => { S.lvl = v; } }); },
    },
    {
      title: '池化：缩小一半，只留最显著的',
      body: `<p>每隔几层，就把图缩小一半：每个 2×2 的小格子只留下<b>最大的那个数</b>（最大池化）。</p>
             <p>这样既省计算，又让网络对“猫往左挪了一个像素”这种小变化不敏感。</p>`,
      key: '现在的网络也常用“步长为 2 的卷积”代替池化，效果相同：边看边缩小。',
    },
    {
      title: '残差连接：给信号修一条近路',
      body: `<p>网络越深越强？早期并不是：叠到 20 层以上，训练反而变差。反向传播时，梯度每过一层都要乘一次，<b>越乘越小</b>，前面的层几乎学不到东西。</p>
             <p>2015 年的 ResNet 加了一条近路：每一块的输出 = 输入 + 这一块算出来的东西。这就是 ${Lab.term('residual')}，梯度可以沿着近路直接传回去。</p>
             ${Lab.formula('y = x + F(x)')}`,
      key: '这一条加号改变了整个深度学习：ResNet 叠到了 152 层，今天的 Transformer、扩散模型的 U-Net，每一块都有残差连接。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: '没有近路' }, { value: 1, label: '加上残差连接' }], value: S.res, onChange: v => { S.res = v; } }); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { kern: 'v', sweep: 0, lvl: 1, res: 0, vis: [1, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 6) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['3×3 卷积 · 24×24 的小图', '典型的 ResNet-50（示意）', '2×2 最大池化', '50 层网络里，梯度传回到每一层的强度（示意）'][api.step] || '';
    };

    function d0(A, t, mob, dt) {
      S.sweep += dt * 90;
      const K = KERNELS[S.kern].k, out = conv(IMG, K), pos = Math.min(N * N - 1, Math.floor(S.sweep) % (N * N + 60));
      const cs = Math.min(mob ? 6.5 : 13, (A.w - (mob ? 40 : 120)) / (2 * N)), gw = cs * N;
      const ix = A.x + (A.w - gw * 2 - (mob ? 30 : 90)) / 2, iy = A.y + (mob ? 30 : 50), ox = ix + gw + (mob ? 30 : 90);
      T('输入', ix, iy - 14, { size: mob ? 11 : 13, color: C.fg3 }); T(`输出：${KERNELS[S.kern].label}`, ox, iy - 14, { size: mob ? 11 : 13, color: api.A });
      const mx = Math.max(...out.map(Math.abs)) || 1;
      for (let i = 0; i < N * N; i++) {
        const x = i % N, y = Math.floor(i / N), v = IMG[i];
        ctx.fillStyle = `rgba(238,240,247,${.06 + .8 * v})`; ctx.fillRect(ix + x * cs, iy + y * cs, cs - .5, cs - .5);
        if (i <= pos) { const o = out[i] / mx; ctx.fillStyle = o >= 0 ? L.rgba(api.A, .1 + .85 * o) : L.rgba(C.rose, .1 + .85 * -o); ctx.fillRect(ox + x * cs, iy + y * cs, cs - .5, cs - .5); }
      }
      const px = pos % N, py = Math.floor(pos / N);
      box(ix + (px - 1) * cs, iy + (py - 1) * cs, cs * 3, cs * 3, 2, null, C.gold, 1.6);
      box(ox + px * cs, iy + py * cs, cs, cs, 1, null, C.gold, 1.6);
      g.line(ctx, ix + (px + 2) * cs, iy + (py + .5) * cs, ox + px * cs, iy + (py + .5) * cs, L.rgba(C.gold, .35), 1, [3, 3]);
      // kernel weights
      const ky = iy + gw + (mob ? 24 : 40), kc = mob ? 22 : 34, kx = A.x + (A.w - kc * 3) / 2;
      T('卷积核的 9 个权重', A.x + A.w / 2, ky - 12, { align: 'center', size: mob ? 10.5 : 12, color: C.fg3 });
      K.forEach((w, i) => { const x = kx + (i % 3) * kc, y = ky + Math.floor(i / 3) * kc; box(x + 1, y + 1, kc - 2, kc - 2, 4, w > 0 ? L.rgba(api.A, .2 + .15 * Math.min(1, w)) : w < 0 ? L.rgba(C.rose, .25) : 'rgba(255,255,255,.04)'); T(Math.abs(w) < 1 && w ? w.toFixed(2).replace('0.', '.') : String(w), x + kc / 2, y + kc / 2, { align: 'center', size: mob ? 9.5 : 12, font: 'mono', color: C.fg }); });
    }

    function d1(A, t, mob) {
      const n = LEVELS.length, gap = A.w / n;
      LEVELS.forEach((l, i) => {
        const on = i === S.lvl, cx = A.x + gap * (i + .5), sz = Math.min(gap * .8, A.h * .4) * l.w, cy = A.y + A.h * .4;
        const k = L.clamp(S.vis[1] * 2.5 - i * .25, 0, 1);
        ctx.save(); ctx.globalAlpha *= k;
        const layers = Math.min(l.ch, 8);
        for (let c = layers - 1; c >= 0; c--) {
          const off = c * (mob ? 2 : 4), col = i === 0 ? [C.rose, C.mint, C.ice][c % 3] : api.A;
          box(cx - sz / 2 + off, cy - sz / 2 - off, sz, sz, 4, L.rgba(col, on ? .2 : .08), L.rgba(col, on ? .8 : .35));
        }
        if (on) g.glow(ctx, cx, cy, sz, api.A, .2);
        T(l.name, cx, cy + sz / 2 + (mob ? 16 : 24), { align: 'center', size: mob ? 9.5 : 12.5, color: on ? C.fg : C.fg2 });
        if (!mob) T(l.size, cx, cy + sz / 2 + 44, { align: 'center', size: 10.5, font: 'mono', color: C.fg3 });
        if (i < n - 1) g.arrow(ctx, cx + sz / 2 + 14, cy, cx + gap - Math.min(gap * .8, A.h * .4) * LEVELS[i + 1].w / 2 - 6, cy, L.rgba(C.fg, .25), 1.2, 6);
        ctx.restore();
      });
      const l = LEVELS[S.lvl];
      T(`这一层在找：${l.what}`, A.x + A.w / 2, A.y + A.h * .82, { align: 'center', size: mob ? 13 : 18, font: 'serif', color: api.A });
      T('→ 分类器 →  猫 92% · 狗 5% · 狐狸 2%', A.x + A.w / 2, A.y + A.h * .82 + (mob ? 26 : 36), { align: 'center', size: mob ? 10.5 : 13, font: 'mono', color: C.fg3 });
    }

    function d2(A, t, mob) {
      const r = L.rng(4), M = Array.from({ length: 16 }, () => Math.floor(r() * 9) + 1);
      const cs = Math.min(mob ? 40 : 64, A.w / 9), gx = A.x + (mob ? 0 : A.w * .08), gy = A.y + A.h * .2;
      const ph = Math.floor(t * .8) % 5;   // which 2×2 block is highlighted (4 = all done)
      const cols = [C.ice, api.A, C.gold, C.violet];
      for (let i = 0; i < 16; i++) {
        const x = i % 4, y = Math.floor(i / 4), b = Math.floor(y / 2) * 2 + Math.floor(x / 2);
        const inBlock = b === ph || ph === 4, blk = [0, 1, 4, 5].map(o => o + Math.floor(b / 2) * 8 + (b % 2) * 2), isMax = M[i] === Math.max(...blk.map(k => M[k]));
        box(gx + x * cs + 2, gy + y * cs + 2, cs - 4, cs - 4, 6, L.rgba(cols[b], inBlock ? (isMax ? .5 : .15) : .06), L.rgba(cols[b], inBlock ? .8 : .25));
        T(String(M[i]), gx + x * cs + cs / 2, gy + y * cs + cs / 2, { align: 'center', size: mob ? 14 : 20, font: 'mono', color: inBlock && isMax ? C.fg : C.fg3 });
      }
      const ox = gx + cs * 4 + (mob ? 40 : A.w * .14), oy = gy + cs;
      g.arrow(ctx, gx + cs * 4 + 10, gy + cs * 2, ox - 12, gy + cs * 2, L.rgba(C.fg, .35), 1.5, 8);
      for (let b = 0; b < 4; b++) {
        const blk = [0, 1, 4, 5].map(o => o + Math.floor(b / 2) * 8 + (b % 2) * 2), v = Math.max(...blk.map(k => M[k])), done = ph >= b;
        const x = ox + (b % 2) * cs, y = oy + Math.floor(b / 2) * cs;
        box(x + 2, y + 2, cs - 4, cs - 4, 6, L.rgba(cols[b], done ? .45 : .05), L.rgba(cols[b], done ? .9 : .2));
        if (done) T(String(v), x + cs / 2, y + cs / 2, { align: 'center', size: mob ? 14 : 20, font: 'mono', color: C.fg });
      }
      T('4×4 → 2×2：每格只留最大的', A.x + A.w / 2, gy + cs * 4 + (mob ? 30 : 46), { align: 'center', size: mob ? 12 : 15, color: C.fg2 });
    }

    function d3(A, t, mob, dt) {
      const n = 50, k = dmp('res', S.res, dt, 4);
      const bw = (A.w - 20) / n, base = A.y + A.h * .72, H = A.h * .55;
      for (let i = 0; i < n; i++) {
        const depthFromEnd = n - 1 - i, plain = Math.pow(.82, depthFromEnd), res = .75 + .25 * Math.pow(.97, depthFromEnd);
        const v = L.lerp(plain, res, k), x = A.x + 10 + i * bw, h = Math.max(1.5, v * H);
        const col = v < .05 ? C.red : v < .3 ? C.amber : api.A;
        box(x + 1, base - h, bw - 2, h, 2, L.rgba(col, .75));
      }
      g.line(ctx, A.x + 10, base, A.x + A.w - 10, base, 'rgba(255,255,255,.2)', 1);
      T('第 1 层', A.x + 10, base + 16, { size: 11, color: C.fg3 }); T('第 50 层', A.x + A.w - 10, base + 16, { align: 'right', size: 11, color: C.fg3 });
      T('← 梯度从输出往回传', A.x + A.w - 10, A.y + 14, { align: 'right', size: mob ? 11 : 13, color: C.fg2 });
      T(S.res ? '前面的层也收到了足够强的信号，都能学' : '传到前面几层时几乎为 0：学不动（梯度消失）', A.x + 10, base + (mob ? 38 : 50), { size: mob ? 11.5 : 14, color: S.res ? C.mint : C.red });
      // little block diagram
      if (!mob) {
        const bx = A.x + 10, by = A.y + 30;
        box(bx + 40, by, 90, 30, 8, 'rgba(12,15,26,.9)', L.rgba(api.A, .6)); T('F(x)', bx + 85, by + 15, { align: 'center', size: 13, font: 'mono', color: C.fg });
        g.arrow(ctx, bx, by + 15, bx + 38, by + 15, C.fg3, 1.2, 6); g.arrow(ctx, bx + 130, by + 15, bx + 176, by + 15, C.fg3, 1.2, 6);
        g.circle(ctx, bx + 186, by + 15, 10, null, C.fg2); T('+', bx + 186, by + 15, { align: 'center', size: 14, color: C.fg });
        if (k > .05) { ctx.globalAlpha *= k; ctx.beginPath(); ctx.moveTo(bx + 16, by + 15); ctx.bezierCurveTo(bx + 16, by + 60, bx + 186, by + 60, bx + 186, by + 25); ctx.strokeStyle = C.mint; ctx.lineWidth = 1.6; ctx.stroke(); ctx.lineWidth = 1; T('近路：x 直接加过去', bx + 100, by + 62, { align: 'center', size: 11, color: C.mint }); ctx.globalAlpha /= k; }
      }
    }

    return S;
  },
});
})();
