/* 进阶 · 低秩与矩阵分解 — a picture as a matrix, rank-1 = column × row, SVD approximation (computed in the browser), LoRA's parameter count, why fine-tuning updates are low-rank (computed spectrum) */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  rank:    { name: '秩', def: '一个矩阵里“真正独立的方向”有几个。秩为 r 的矩阵，可以写成 r 个“一列 × 一行”的和。', ch: 'low-rank' },
  svd:     { name: 'SVD 奇异值分解', def: '把任何矩阵拆成一串“一列 × 一行”，按重要程度（奇异值）从大到小排好。只留前 k 个，就是这个矩阵最好的 k 秩近似。', ch: 'low-rank' },
  lorat:   { name: 'LoRA', def: '微调时不改原来的大矩阵 W，而是加一个“细长 × 扁平”的两个小矩阵乘积 B·A。只训练 B 和 A，参数量常常不到原来的 1%。', ch: 'low-rank' },
});

const N = 48;
// a 48×48 grayscale picture: soft shapes and gradients (values in [0,1])
const IMG = (() => { const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, N, N); gr.addColorStop(0, '#222'); gr.addColorStop(1, '#bbb'); x.fillStyle = gr; x.fillRect(0, 0, N, N); x.fillStyle = '#fff'; x.beginPath(); x.arc(N * .32, N * .36, N * .16, 0, 6.283); x.fill(); x.fillStyle = '#111'; x.fillRect(N * .55, N * .5, N * .3, N * .32); x.strokeStyle = '#eee'; x.lineWidth = 2; x.beginPath(); x.moveTo(N * .1, N * .9); x.lineTo(N * .9, N * .15); x.stroke(); const d = x.getImageData(0, 0, N, N).data; const M = []; for (let i = 0; i < N; i++) { const r = []; for (let j = 0; j < N; j++) r.push(d[(i * N + j) * 4] / 255); M.push(r); } return M; })();
// top-k SVD by power iteration with deflation
function svd(M0, k, iters = 80) {
  const n = M0.length, m = M0[0].length, M = M0.map(r => r.slice()), out = [], r = L.rng(3);
  for (let c = 0; c < k; c++) {
    let v = Array.from({ length: m }, () => r() - .5), u = new Array(n).fill(0), s = 0;
    for (let it = 0; it < iters; it++) {
      for (let i = 0; i < n; i++) { let t = 0; for (let j = 0; j < m; j++) t += M[i][j] * v[j]; u[i] = t; }
      s = Math.hypot(...u) || 1e-12; u = u.map(x => x / s);
      for (let j = 0; j < m; j++) { let t = 0; for (let i = 0; i < n; i++) t += M[i][j] * u[i]; v[j] = t; }
      const vn = Math.hypot(...v) || 1e-12; v = v.map(x => x / vn);
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) M[i][j] -= s * u[i] * v[j];
    out.push({ s, u: u.slice(), v: v.slice() });
  }
  return out;
}
const SV = svd(IMG, 24);
const recon = k => { const R = IMG.map(r => r.map(() => 0)); for (let c = 0; c < k; c++) { const { s, u, v } = SV[c]; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) R[i][j] += s * u[i] * v[j]; } return R; };
// a "fine-tuning update" ΔW: rank-4 structure + small noise; and a fully random matrix for contrast
const DW = (() => { const r = L.rng(9), n = 40, U = Array.from({ length: n }, () => Array.from({ length: 4 }, () => L.gauss(r))), V = Array.from({ length: n }, () => Array.from({ length: 4 }, () => L.gauss(r))); return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => U[i].reduce((s, x, k) => s + x * V[j][k] * [1, .7, .5, .35][k], 0) * .35 + L.gauss(r) * .12)); })();
const RND = (() => { const r = L.rng(10), n = 40; return Array.from({ length: n }, () => Array.from({ length: n }, () => L.gauss(r))); })();
const SDW = svd(DW, 16, 60).map(x => x.s), SRND = svd(RND, 16, 60).map(x => x.s);

L.chapter('low-rank', {
  learn: ['矩阵就是一张数字表', '秩 1：一列 × 一行', 'SVD：最好的近似', 'LoRA', '为什么低秩够用'],
  takeaway: '很多大矩阵“看着大，其实信息不多”：用几个“一列 × 一行”就能近似得很好。LoRA 微调、DeepSeek 的 KV 压缩、模型压缩，用的都是这个想法。',
  steps: [
    {
      title: '一张图，就是一张数字表',
      body: `<p>第 ${Lab.byId.matrix.n} 章说矩阵是一张数字表格。一张 48×48 的灰度图，就是一个 48×48 的矩阵：2304 个数，每个数是一个像素的亮度。</p>
             <p>神经网络里的权重也一样，只是大得多：Llama 3 8B 里一个注意力矩阵就是 4096×4096，1677 万个数。</p>`,
      key: '问题是：这么多数，是不是每个都“必不可少”？',
    },
    {
      title: '秩 1：一列乘一行',
      body: `<p>拿一列数（48 个）和一行数（48 个），两两相乘，就能铺满一整张 48×48 的表——这叫“外积”，得到的是一个<b>秩为 1</b> 的矩阵。它只用了 96 个数，却有 2304 个格子。</p>
             <p>右边是这张图里“最重要”的那一对列和行，以及它们乘出来的样子：已经有了大致的明暗分布。</p>`,
      key: `${Lab.term('rank')}为 r 的矩阵，就是 r 个这样的“一列 × 一行”叠起来。`,
    },
    {
      title: 'SVD：用 k 对列和行，最好地近似',
      body: `<p>${Lab.term('svd')} 把整张图拆成一串“一列 × 一行”，按奇异值（重要程度）从大到小排好。只取前 k 对加起来，就是<b>误差最小</b>的 k 秩近似。</p>
             <p>拖动 k：网页在你的浏览器里真的算了 SVD。k = 8 时只用了约三分之一的数，图已经很清楚。</p>`,
      key: '奇异值掉得越快，说明矩阵里的信息越集中，低秩近似效果越好。',
      ui(el, S) { Lab.ui.slider(el, { label: '保留几对 k', min: 1, max: 24, step: 1, value: S.k, fmt: v => String(v), onInput: v => { S.k = v; S.R = recon(v); } }); S.roK = Lab.ui.readouts(el, [['n', '要存的数'], ['e', '误差']]); },
    },
    {
      title: 'LoRA：只训练两个瘦矩阵',
      body: `<p>微调一个大模型，最直接的办法是改所有权重。${Lab.term('lorat')} 换了个思路：原来的 W 冻住不动，旁边加一条支路 B·A，B 是 4096×r，A 是 r×4096，r 很小（比如 8、16）。</p>
             ${Lab.formula('W\\,x\\ \\to\\ W\\,x + B\\,A\\,x')}
             <p>拖动 r，看要训练的参数比原来少多少。</p>`,
      key: '参数少了几百倍，显存省下来，第 ' + Lab.byId['mac-train'].n + ' 章在 M5 上微调 Qwen3 用的就是 LoRA。',
      ui(el, S) { Lab.ui.slider(el, { label: '秩 r', min: 1, max: 256, step: 1, value: S.r, fmt: v => String(v), onInput: v => { S.r = v; } }); },
    },
    {
      title: '为什么低秩就够用',
      body: `<p>研究发现：微调时权重的<b>改动量</b> ΔW 本身就接近低秩——只在少数几个方向上有明显变化。右边对比两种矩阵的奇异值（网页实时计算）：随机矩阵的奇异值平平地降；一个“改动量”式的矩阵只有前几个很大，后面迅速掉到接近 0。</p>
             <p>同样的思路还用在：DeepSeek 的 MLA 把 K、V 压成低秩的小向量，让 KV cache 小了很多；以及各种模型压缩。</p>`,
      key: '一个矩阵“有多少个大奇异值”，就是它“真正有多少信息”。低秩方法就是只保留这些。',
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { k: 8, R: recon(8), r: 16, vis: [1, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 7) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));
    const off = document.createElement('canvas'); off.width = off.height = N; const octx = off.getContext('2d'), id = octx.createImageData(N, N);
    const drawM = (M, x, y, s, tint) => { for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const v = L.clamp(M[i][j], 0, 1) * 255, k = (i * N + j) * 4; id.data[k] = tint ? v * .9 : v; id.data[k + 1] = tint ? v * .75 : v; id.data[k + 2] = tint ? v * .6 : v; id.data[k + 3] = 255; } octx.putImageData(id, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(off, x, y, s, s); ctx.imageSmoothingEnabled = true; box(x, y, s, s, 2, null, 'rgba(255,255,255,.25)'); };
    const errOf = R => { let e = 0, t = 0; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { e += (R[i][j] - IMG[i][j]) ** 2; t += IMG[i][j] ** 2; } return Math.sqrt(e / t); };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      if (S.roK) { S.roK.set('n', `${S.k * (2 * N + 1)} / ${N * N}`); S.roK.set('e', `${(errOf(S.R) * 100).toFixed(1)}%`); }
      [d0, d1, d2, d3, d4].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['48 × 48 = 2304 个数', '外积：u · vᵀ', 'SVD 由网页实时计算', 'LoRA 参数量', '奇异值由网页实时计算'][api.step] || '';
    };

    function d0(A, t, mob) {
      const s = Math.min(A.w * (mob ? .7 : .42), A.h * .7), x = A.x + (mob ? (A.w - s) / 2 : 0), y = A.y + (A.h - s) / 2 - 10;
      drawM(IMG, x, y, s, false);
      if (mob) return;
      const tx = x + s + 40, k = Math.floor(Math.max(0, t) * 2) % (N * N), i = Math.floor(k / N), j = k % N;
      box(x + j * s / N, y + i * s / N, s / N, s / N, 1, null, C.gold, 1.5);
      T(`第 ${i} 行第 ${j} 列 = ${IMG[i][j].toFixed(2)}`, tx, y + 30, { size: 15, font: 'mono', color: C.gold });
      for (let r = 0; r < 10; r++) T(IMG[r].slice(0, 8).map(v => v.toFixed(2)).join(' '), tx, y + 70 + r * 20, { size: 11.5, font: 'mono', color: C.fg3 });
      T('……', tx, y + 70 + 10 * 20, { size: 12, color: C.fg4 });
    }

    function d1(A, t, mob) {
      const { s, u, v } = SV[0], sz = Math.min(A.w * (mob ? .55 : .36), A.h * .6), bar = mob ? 12 : 18;
      const x0 = A.x + (mob ? 20 : 40), y0 = A.y + 50;
      // column u
      for (let i = 0; i < N; i++) { const c = Math.abs(u[i]) * 6; ctx.fillStyle = `rgba(255,180,140,${Math.min(1, c)})`; ctx.fillRect(x0, y0 + bar + 8 + i * sz / N, bar, sz / N - .3); }
      // row v
      for (let j = 0; j < N; j++) { const c = Math.abs(v[j]) * 6; ctx.fillStyle = `rgba(160,210,255,${Math.min(1, c)})`; ctx.fillRect(x0 + bar + 8 + j * sz / N, y0, sz / N - .3, bar); }
      const R1 = IMG.map((r, i) => r.map((_, j) => s * u[i] * v[j]));
      drawM(R1, x0 + bar + 8, y0 + bar + 8, sz, true);
      T('一列 u（48 个数）', x0, y0 + bar + sz + 26, { size: mob ? 10 : 12, color: C.coral }); T('一行 v（48 个数）', x0 + bar + 8, y0 - 12, { size: mob ? 10 : 12, color: C.ice });
      if (mob) return;
      const ox = x0 + bar + 8 + sz + 50;
      T('原图', ox + sz * .3, y0 - 12, { align: 'center', size: 12, color: C.fg3 }); drawM(IMG, ox, y0 + bar + 8, sz * .6, false);
      T(`秩 1 近似只用了 96 个数（原图 2304 个）`, x0 + bar + 8, y0 + bar + sz + 50, { size: 13, color: C.fg2 });
    }

    function d2(A, t, mob) {
      const s = Math.min(A.w * (mob ? .44 : .3), A.h * .55), y = A.y + 40, x1 = A.x + (mob ? 4 : 0), x2 = x1 + s + (mob ? 12 : 40);
      drawM(IMG, x1, y, s, false); drawM(S.R, x2, y, s, false);
      T('原图', x1 + s / 2, y - 14, { align: 'center', size: 12, color: C.fg3 }); T(`前 ${S.k} 对加起来`, x2 + s / 2, y - 14, { align: 'center', size: 12, color: C.gold });
      // singular value bars
      const bx = mob ? A.x : x2 + s + 40, bw = mob ? A.w : A.x + A.w - bx, by = mob ? y + s + 40 : y, bh = mob ? 80 : s;
      const mx = SV[0].s; SV.forEach((c, i) => { const h = c.s / mx * bh * .9, x = bx + i * bw / SV.length; box(x + 1, by + bh - h, bw / SV.length - 2, h, 2, L.rgba(i < S.k ? C.gold : C.fg, i < S.k ? .8 : .2)); });
      T('奇异值（从大到小）', bx, by - 14, { size: 12, color: C.fg3 });
    }

    function d3(A, t, mob, dt) {
      const d = 4096, r = S.r, full = d * d, lora = 2 * d * r, cy = A.y + A.h * .4, sc = Math.min(A.h * .5, A.w * .3) / d;
      const W = d * sc, x0 = A.x + (mob ? 10 : 30);
      box(x0, cy - W / 2, W, W, 4, L.rgba(C.ice, .15), L.rgba(C.ice, .6)); T('W 4096×4096', x0 + W / 2, cy, { align: 'center', size: mob ? 11 : 14, font: 'mono', color: C.fg }); T('冻住不动', x0 + W / 2, cy + 20, { align: 'center', size: mob ? 10 : 12, color: C.ice });
      const rw = Math.max(2, r * sc * 6), bx = x0 + W + (mob ? 30 : 60);
      T('+', x0 + W + (mob ? 14 : 30), cy, { align: 'center', size: 22, color: C.fg });
      box(bx, cy - W / 2, rw, W, 2, L.rgba(C.gold, .5), C.gold); T('B', bx + rw / 2, cy - W / 2 - 12, { align: 'center', size: 13, font: 'mono', color: C.gold });
      box(bx + rw + 14, cy - rw / 2, W, rw, 2, L.rgba(C.gold, .5), C.gold); T('A', bx + rw + 14 + W / 2, cy - rw / 2 - 12, { align: 'center', size: 13, font: 'mono', color: C.gold });
      T(`4096×${r}`, bx + rw / 2, cy + W / 2 + 16, { align: 'center', size: 10.5, font: 'mono', color: C.fg3 }); T(`${r}×4096`, bx + rw + 14 + W / 2, cy + rw / 2 + 16, { align: 'center', size: 10.5, font: 'mono', color: C.fg3 });
      const ty = cy + W / 2 + (mob ? 50 : 70);
      T(`要训练的参数：${lora.toLocaleString()}（原来 ${full.toLocaleString()}）`, A.x, ty, { size: mob ? 11 : 14, font: 'mono', color: C.fg });
      T(`只有原来的 ${(lora / full * 100).toFixed(2)}%`, A.x, ty + (mob ? 24 : 32), { size: mob ? 15 : 20, font: 'serif', color: C.gold });
    }

    function d4(A, t, mob) {
      const V = L.view({ x: A.x + (mob ? 30 : 50), y: A.y + 40, w: A.w - (mob ? 40 : 70), h: A.h - (mob ? 110 : 130) }, 0, 16, 0, 1);
      g.axes(ctx, V, { xt: [1, 8, 16], yt: [0, .5, 1], xl: '第几个奇异值', yl: '相对大小' });
      [[SRND, C.fg2, '随机矩阵'], [SDW, C.gold, '“改动量”式的矩阵']].forEach(([sv, col, nm], k) => {
        const mx = sv[0]; sv.forEach((s, i) => box(V.X(i + .2 + k * .4), V.Y(s / mx), V.X(.35) - V.X(0), V.Y(0) - V.Y(s / mx), 2, L.rgba(col, .75)));
        T(nm, A.x + k * (mob ? 110 : 170), A.y + 12, { size: mob ? 11 : 13, color: col });
      });
      T('金色：前 4 个很大，之后几乎为 0 → 秩约为 4，用 LoRA 的 r = 4 就能抓住', A.x, A.y + A.h - 20, { size: mob ? 10.5 : 13, color: C.fg2 });
    }

    return S;
  },
});
})();
