/* 进阶 · 高斯噪声的数学 — adding noise blurs a distribution (sampled), Gaussians add (sampled vs formula), the variance-preserving forward process, noise schedules & SNR, one picture across t */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  fwdproc:  { name: '前向过程', def: '扩散模型训练时“弄脏”数据的规则：x_t = √ᾱ_t · x₀ + √(1−ᾱ_t) · ε。t 越大，原图的成分越少、噪声越多。', ch: 'gaussian-noise' },
  schedule: { name: '噪声调度', def: '规定每个时刻 t 原图保留多少（ᾱ_t）的那条曲线。常见的有线性调度和余弦调度。', ch: 'gaussian-noise' },
  snr:      { name: '信噪比 SNR', def: '信号的方差 ÷ 噪声的方差 = ᾱ / (1−ᾱ)。SNR 很大时几乎看得清原图，很小时几乎全是噪声。', ch: 'gaussian-noise' },
});

const rng = L.rng(17);
const DATA1 = Array.from({ length: 6000 }, () => (rng() < .55 ? -1.2 : 1.3) + L.gauss(rng) * .18);
const EPS1 = Array.from({ length: 6000 }, () => L.gauss(rng)), EPS2 = Array.from({ length: 6000 }, () => L.gauss(rng));
const spiral = (u, arm) => { const th = u * 2.6 * Math.PI + arm * Math.PI, r = .12 + .78 * u; return [r * Math.cos(th) * 1.4, r * Math.sin(th) * 1.4]; };
const DATA2 = Array.from({ length: 700 }, (_, i) => spiral(rng(), i % 2));
const NOISE2 = DATA2.map(() => [L.gauss(rng), L.gauss(rng)]);
// schedules: ᾱ(t) for t ∈ [0,1]
const ABAR = {
  linear: (() => { const T = 1000, a = [1]; let p = 1; for (let i = 0; i < T; i++) { const b = 1e-4 + (.02 - 1e-4) * i / (T - 1); p *= 1 - b; a.push(p); } return t => a[Math.round(L.clamp(t, 0, 1) * T)]; })(),
  cosine: (() => { const s = .008, f = t => Math.cos((t + s) / (1 + s) * Math.PI / 2) ** 2; return t => L.clamp(f(t) / f(0), 1e-5, 1); })(),
};

L.chapter('gaussian-noise', {
  learn: ['加一次噪声', '高斯 + 高斯 = 高斯', '前向过程公式', '噪声调度与信噪比', '一张图的各个时刻'],
  takeaway: '扩散模型的“弄脏”过程只用两条性质：高斯噪声相加还是高斯、方差可以直接相加。于是任何时刻 t 的加噪结果都能一步算出来：x_t = √ᾱ_t·x₀ + √(1−ᾱ_t)·ε。',
  steps: [
    {
      title: '加噪声：把分布“抹开”',
      body: `<p>右边的数据有两堆：一堆在 −1.2 附近，一堆在 1.3 附近（像两类图片）。给每个数据点加上一份正态噪声 σ·ε，ε ~ N(0, 1)。</p>
             <p>拖动 σ：噪声小时两堆还分得清；噪声大到一定程度，两堆就糊成了一团钟形——<b>看不出原来的结构了</b>。扩散模型训练时，就是在学怎么把这个过程倒回去。</p>`,
      key: '加噪声不是破坏数据，而是在给模型出题：从被抹开的样子，猜原来是什么。',
      ui(el, S) { Lab.ui.slider(el, { label: '噪声大小 σ', min: 0, max: 3, step: .02, value: S.sig, fmt: v => v.toFixed(2), onInput: v => { S.sig = v; } }); },
    },
    {
      title: '两份高斯噪声相加，还是高斯',
      body: `<p>先加一份标准差 σ₁ 的噪声，再加一份 σ₂ 的，结果等于<b>只加一份</b>标准差为 √(σ₁² + σ₂²) 的噪声——方差相加。</p>
             ${Lab.formula('\\sigma_1\\varepsilon_1+\\sigma_2\\varepsilon_2 \\sim \\mathcal N\\!\\left(0,\\ \\sigma_1^2+\\sigma_2^2\\right)')}
             <p>右边：网页真的抽了 6000 次两份噪声相加（柱子），和公式算出来的钟形曲线（金线）几乎完全重合。</p>`,
      key: '这条性质意味着：加 1000 步小噪声，等于一步加一份大噪声。训练时可以直接跳到任意时刻 t，不用一步步模拟。',
      ui(el, S) {
        Lab.ui.slider(el, { label: 'σ₁', min: 0, max: 2, step: .05, value: S.s1, fmt: v => v.toFixed(2), onInput: v => { S.s1 = v; } });
        Lab.ui.slider(el, { label: 'σ₂', min: 0, max: 2, step: .05, value: S.s2, fmt: v => v.toFixed(2), onInput: v => { S.s2 = v; } });
      },
    },
    {
      title: '前向过程：任意时刻一步算出',
      body: `<p>扩散模型的${Lab.term('fwdproc')}：原图乘一个缩小系数，再加一份噪声。两个系数的平方和正好是 1，所以总的方差保持不变（叫“方差保持”）：</p>
             ${Lab.formula('x_t=\\sqrt{\\bar\\alpha_t}\\,x_0+\\sqrt{1-\\bar\\alpha_t}\\,\\varepsilon')}
             <p>流匹配用的是更简单的直线版本：x_t = (1−t)·x₀ + t·ε。拖动 t，看螺旋数据怎么一步步散成一团高斯。</p>`,
      key: '训练时每次随机挑一个 t、随机抽一份 ε，按这个公式一步造出 x_t，让网络去猜 ε（或 x₀）。就这么简单。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '时刻 t', min: 0, max: 1, step: .01, value: S.t, fmt: v => v.toFixed(2), onInput: v => { S.t = v; } });
        Lab.ui.seg(el, { options: [{ value: 'vp', label: '扩散（方差保持）' }, { value: 'fm', label: '流匹配（直线）' }], value: S.kind, onChange: v => { S.kind = v; } });
      },
    },
    {
      title: '噪声调度：噪声加得多快',
      body: `<p>ᾱ_t 随 t 怎么下降，叫${Lab.term('schedule')}。最早的 DDPM 用“线性”调度：前面一点点加，后面加很快——结果后半段几乎全是噪声，浪费了很多步。后来的“余弦”调度更均匀。</p>
             <p>看${Lab.term('snr')}（对数刻度）：它从很大一路降到很小，好的调度让它在中间段走得均匀。</p>
             ${Lab.formula('\\mathrm{SNR}(t)=\\frac{\\bar\\alpha_t}{1-\\bar\\alpha_t}')}`,
      key: '调度决定了模型把“精力”花在哪：大结构（低 SNR）还是细节（高 SNR）。很多改进其实就是换了一条更好的调度曲线。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 'linear', label: '线性调度' }, { value: 'cosine', label: '余弦调度' }], value: S.sch, onChange: v => { S.sch = v; } }); },
    },
    {
      title: '同一张图，在各个时刻',
      body: `<p>把一张小图按选中的调度，在 t = 0 到 1 之间均匀取 8 个时刻加噪。线性调度下，后几张已经完全看不出原图；余弦调度保留结构的时间更长。</p>
             <p>生成的时候，就是从最右边那张纯噪声出发，一步步往左走回来——下一章讲怎么走。</p>`,
      key: `这些噪声图就是训练数据：每张都配有“答案”（原图或加进去的噪声）。第 ${Lab.byId.diffusion.n} 章是它的直观版本。`,
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 'linear', label: '线性调度' }, { value: 'cosine', label: '余弦调度' }], value: S.sch, onChange: v => { S.sch = v; } }); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { sig: .6, s1: .8, s2: .6, t: .4, kind: 'vp', sch: 'cosine', vis: [1, 0, 0, 0, 0] };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const hist = (A, vals, lo, hi, col, fitFn) => {
      const bins = 70, cnt = new Array(bins).fill(0); vals.forEach(v => { const b = Math.floor((v - lo) / (hi - lo) * bins); if (b >= 0 && b < bins) cnt[b]++; });
      const mx = Math.max(...cnt, 1), V = L.view({ x: A.x + 10, y: A.y + 30, w: A.w - 20, h: A.h - 100 }, lo, hi, 0, mx * 1.1);
      cnt.forEach((c, i) => box(V.X(lo + i / bins * (hi - lo)) + .5, V.Y(c), V.w / bins - 1, V.Y(0) - V.Y(c), 1.5, L.rgba(col, .65)));
      if (fitFn) { ctx.beginPath(); for (let k = 0; k <= 160; k++) { const x = lo + k / 160 * (hi - lo), y = V.Y(fitFn(x) * vals.length * (hi - lo) / bins); k ? ctx.lineTo(V.X(x), y) : ctx.moveTo(V.X(x), y); } ctx.strokeStyle = C.gold; ctx.lineWidth = 2.2; ctx.stroke(); ctx.lineWidth = 1; }
      g.line(ctx, V.x, V.Y(0), V.x + V.w, V.Y(0), 'rgba(255,255,255,.2)', 1);
      return V;
    };
    const pdf = (x, s) => Math.exp(-x * x / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI));
    // a 24×24 picture for the strip
    const N = 24, IMG = (() => { const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); const sky = x.createLinearGradient(0, 0, 0, N * .6); sky.addColorStop(0, '#3b4b9a'); sky.addColorStop(1, '#ff9a8b'); x.fillStyle = sky; x.fillRect(0, 0, N, N); x.fillStyle = '#ffd36e'; x.beginPath(); x.arc(N * .68, N * .3, 3.5, 0, 6.283); x.fill(); x.fillStyle = '#3fae8f'; x.fillRect(0, N * .62, N, N); x.fillStyle = '#5a4f8a'; x.beginPath(); x.moveTo(0, N * .62); x.lineTo(N * .3, N * .38); x.lineTo(N * .6, N * .62); x.fill(); const d = x.getImageData(0, 0, N, N).data; return Array.from({ length: N * N * 3 }, (_, i) => d[Math.floor(i / 3) * 4 + i % 3] / 255 * 2 - 1); })();
    const NZ = (() => { const r = L.rng(5); return IMG.map(() => L.gauss(r)); })();
    const off = document.createElement('canvas'); off.width = off.height = N; const octx = off.getContext('2d'), idata = octx.createImageData(N, N);

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3, d4].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['6000 个数据点 · 真实加噪', '柱子：真实抽样 · 金线：公式', S.kind === 'vp' ? `ᾱ = ${ABAR.cosine(S.t).toFixed(2)}（余弦调度）` : `x_t = (1−t)x₀ + tε`, 'ᾱ_t 与 SNR', `${S.sch === 'cosine' ? '余弦' : '线性'}调度 · 8 个时刻`][api.step] || '';
    };

    function d0(A, t, mob) {
      hist(A, DATA1.map((x, i) => x + S.sig * EPS1[i]), -6, 6, api.A);
      T(S.sig < .4 ? '两堆还分得很清楚' : S.sig < 1.2 ? '两堆开始连在一起' : '几乎成了一个钟形：原来的结构看不出来了', A.x + 10, A.y + A.h - 34, { size: mob ? 12 : 15, color: C.fg });
    }
    function d1(A, t, mob) {
      const s = Math.sqrt(S.s1 ** 2 + S.s2 ** 2) || .01;
      hist(A, EPS1.map((e, i) => S.s1 * e + S.s2 * EPS2[i]), -6, 6, C.ice, x => pdf(x, s));
      T(`√(${S.s1.toFixed(2)}² + ${S.s2.toFixed(2)}²) = ${s.toFixed(2)}　注意：不是 ${S.s1.toFixed(2)} + ${S.s2.toFixed(2)} = ${(S.s1 + S.s2).toFixed(2)}`, A.x + 10, A.y + A.h - 34, { size: mob ? 11 : 14, font: 'mono', color: C.gold });
    }
    function d2(A, t, mob) {
      const ab = ABAR.cosine(S.t), a = S.kind === 'vp' ? Math.sqrt(ab) : 1 - S.t, b = S.kind === 'vp' ? Math.sqrt(1 - ab) : S.t;
      const s = Math.min(A.h - 90, A.w * (mob ? .9 : .55)), cx = A.x + (mob ? A.w / 2 : s / 2 + 10), cy = A.y + 20 + s / 2, sc = s / 7;
      box(cx - s / 2, cy - s / 2, s, s, 10, 'rgba(255,255,255,.02)', 'rgba(255,255,255,.1)');
      DATA2.forEach((p, i) => { const x = a * p[0] + b * NOISE2[i][0], y = a * p[1] + b * NOISE2[i][1]; if (Math.abs(x) < 3.4 && Math.abs(y) < 3.4) g.circle(ctx, cx + x * sc, cy - y * sc, 1.8, L.rgba(api.A, .8)); });
      if (mob) return;
      const bx = A.x + s + 50, by = A.y + A.h * .25, bw = A.x + A.w - bx - 20;
      [['原图的系数', a, api.A], ['噪声的系数', b, C.rose]].forEach(([nm, v, col], i) => { const y = by + i * 70; T(nm, bx, y, { size: 13, color: C.fg2 }); box(bx, y + 14, bw, 16, 6, 'rgba(255,255,255,.04)'); box(bx, y + 14, bw * v, 16, 6, L.rgba(col, .8)); T(v.toFixed(2), bx + bw * v + 8, y + 22, { size: 12, font: 'mono', color: col }); });
      T(S.kind === 'vp' ? `系数平方和 = ${(a * a + b * b).toFixed(2)}（方差保持）` : `系数之和 = ${(a + b).toFixed(2)}（直线插值）`, bx, by + 160, { size: 13, font: 'mono', color: C.gold });
    }
    function d3(A, t, mob) {
      const half = (A.h - 60) / 2;
      const V1 = L.view({ x: A.x + (mob ? 34 : 50), y: A.y + 24, w: A.w - (mob ? 44 : 140), h: half - 30 }, 0, 1, 0, 1);
      const V2 = L.view({ x: A.x + (mob ? 34 : 50), y: A.y + 24 + half + 10, w: A.w - (mob ? 44 : 140), h: half - 30 }, 0, 1, -8, 8);
      g.axes(ctx, V1, { xt: [0, .5, 1], yt: [0, 1], yl: 'ᾱ_t：原图还剩多少' }); g.axes(ctx, V2, { xt: [0, .5, 1], yt: [-8, 0, 8], fmty: v => `10^${v / 2}`, xl: '时刻 t', yl: 'SNR（对数）' });
      [['linear', C.gold, '线性'], ['cosine', C.mint, '余弦']].forEach(([k, col, nm]) => {
        const on = S.sch === k;
        ctx.beginPath(); for (let i = 0; i <= 100; i++) { const tt = i / 100, y = V1.Y(ABAR[k](tt)); i ? ctx.lineTo(V1.X(tt), y) : ctx.moveTo(V1.X(tt), y); } ctx.strokeStyle = L.rgba(col, on ? 1 : .3); ctx.lineWidth = on ? 2.4 : 1.4; ctx.stroke();
        ctx.beginPath(); for (let i = 1; i < 100; i++) { const tt = i / 100, ab = ABAR[k](tt), y = V2.Y(L.clamp(2 * Math.log10(ab / (1 - ab)), -8, 8)); i > 1 ? ctx.lineTo(V2.X(tt), y) : ctx.moveTo(V2.X(tt), y); } ctx.stroke(); ctx.lineWidth = 1;
        if (!mob) T(nm, V1.X(1) + 10, V1.Y(ABAR[k](.55)) + (k === 'linear' ? -10 : 10), { size: 12, color: col });
      });
    }
    function d4(A, t, mob) {
      const n = 8, gap = mob ? 4 : 10, s = Math.min((A.w - gap * (n - 1)) / n, A.h * .4), y = A.y + A.h * .3, x0 = A.x + (A.w - (s * n + gap * (n - 1))) / 2;
      for (let k = 0; k < n; k++) {
        const tt = k / (n - 1), ab = ABAR[S.sch](tt), a = Math.sqrt(ab), b = Math.sqrt(1 - ab);
        for (let i = 0; i < N * N; i++) for (let c = 0; c < 3; c++) { const v = a * IMG[i * 3 + c] + b * NZ[i * 3 + c]; idata.data[i * 4 + c] = L.clamp((v + 1) / 2 * 255, 0, 255); }
        for (let i = 0; i < N * N; i++) idata.data[i * 4 + 3] = 255;
        octx.putImageData(idata, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(off, x0 + k * (s + gap), y, s, s); ctx.imageSmoothingEnabled = true;
        T(`t=${tt.toFixed(2)}`, x0 + k * (s + gap) + s / 2, y + s + 14, { align: 'center', size: mob ? 8.5 : 11, font: 'mono', color: C.fg3 });
        if (!mob) T(`ᾱ=${ab.toFixed(2)}`, x0 + k * (s + gap) + s / 2, y + s + 30, { align: 'center', size: 10, font: 'mono', color: C.fg4 });
      }
      g.arrow(ctx, x0 + s * n + gap * (n - 1), y + s + 56, x0, y + s + 56, L.rgba(C.gold, .6), 1.4, 8);
      T('生成：从右往左走回来', A.x + A.w / 2, y + s + 74, { align: 'center', size: mob ? 11 : 13, color: C.gold });
    }

    return S;
  },
});
})();
