/* 原理 · 四种生成方法 — one 2-D spiral dataset generated four ways: autoregressive, GAN, VAE, diffusion/flow (real optimal-denoiser sampling) */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  autoreg: { name: '自回归', def: '把一个样本拆成一串小块，按顺序一块一块生成，每一块都以前面已经生成的为条件。GPT 写字就是这样。', ch: 'gen-methods' },
  gan:     { name: 'GAN 生成对抗网络', def: '两个网络对练：生成器造假，判别器鉴别真假。生成器一步就能出图，但训练不稳定，容易只学会画几种（模式崩塌）。', ch: 'gen-methods' },
  diffgen: { name: '扩散 / 流匹配', def: '从纯噪声出发，用一个网络一步步预测“往哪走能更像真数据”，几十步后得到样本。今天图像、视频生成的主流。', ch: 'gen-methods' },
  modecollapse: { name: '模式崩塌', def: 'GAN 的常见毛病：生成器发现画某一种东西最容易骗过判别器，于是只画这一种，丢掉了多样性。', ch: 'gen-methods' },
});

// the dataset: a two-armed spiral in [-1,1]²
const rng = L.rng(31);
const spiral = (u, arm) => { const th = u * 2.6 * Math.PI + arm * Math.PI, r = .12 + .78 * u; return [r * Math.cos(th), r * Math.sin(th)]; };
const DATA = Array.from({ length: 360 }, (_, i) => { const [x, y] = spiral(rng(), i % 2); return [x + L.gauss(rng) * .025, y + L.gauss(rng) * .025]; });
const NOISE = Array.from({ length: 180 }, () => [L.gauss(rng) * .45, L.gauss(rng) * .45]);
const ncdf = z => .5 * (1 + Math.tanh(.7978845608 * (z + .044715 * z * z * z)));

// real rectified-flow sampling with the optimal denoiser for this dataset
function flowSample(K) {
  return NOISE.map(([nx, ny]) => {
    let x = nx, y = ny; const path = [[x, y]];
    for (let k = 0; k < K; k++) {
      const t = 1 - k / K, t2 = 1 - (k + 1) / K;
      let sw = 0, ex = 0, ey = 0, best = -1e9; const lw = [];
      for (const [dx, dy] of DATA) { const ax = x - (1 - t) * dx, ay = y - (1 - t) * dy, l = -(ax * ax + ay * ay) / (2 * t * t * .2025); lw.push(l); if (l > best) best = l; }
      DATA.forEach(([dx, dy], i) => { const w = Math.exp(lw[i] - best); sw += w; ex += w * dx; ey += w * dy; });
      ex /= sw; ey /= sw;
      x = ex + (x - ex) * (t2 / t); y = ey + (y - ey) * (t2 / t);   // Euler step along the straight path toward E[x₀|x_t]
      path.push([x, y]);
    }
    return path;
  });
}

const METHODS = [
  { name: '自回归', col: C.gold,   s: [2, 5, 5, 5], ex: 'GPT · Claude · 早期 DALL·E · VAR' },
  { name: 'GAN',    col: C.rose,   s: [5, 4, 2, 1], ex: 'StyleGAN（以假乱真的人脸）' },
  { name: 'VAE',    col: C.violet, s: [5, 2, 4, 5], ex: '今天主要当扩散模型的压缩器' },
  { name: '扩散 / 流', col: '#7fe7d1', s: [2, 5, 5, 4], ex: 'Stable Diffusion · Flux · Sora · 可灵' },
];
const METRICS = ['生成速度', '质量', '多样性', '训练稳定'];

L.chapter('gen-methods', {
  learn: ['生成 = 学会数据的分布', '自回归', 'GAN', 'VAE', '扩散 / 流匹配', '四种对比'],
  takeaway: '生成模型都在学“数据长什么样”，再画出新的一份。自回归一块一块画，GAN 一步画完靠对抗，VAE 从潜空间解码，扩散从噪声一步步走回来——今天的文字靠自回归，图像和视频靠扩散。',
  steps: [
    {
      title: '生成，就是学会“数据长什么样”',
      body: `<p>右边灰色的点是训练数据：它们排成一条双臂螺旋。生成模型的任务：<b>画出新的点，让它看起来也像是从这条螺旋上来的</b>——但不能只是照抄某个旧点。</p>
             <p>换成图片也一样：每张图是高维空间里的一个点，所有“像猫的图”聚在某个形状上。下面用同一份螺旋数据，看四种方法各怎么画。</p>`,
      key: '判别模型回答“这是什么”，生成模型回答“再给我一个”。后者难得多：它得掌握整个分布。',
    },
    {
      title: '① 自回归：一次只决定一部分',
      body: `<p>${Lab.term('autoreg')}：先决定横坐标 x（按数据里 x 出现的多少来抽），<b>再看在这个 x 上，y 通常是多少</b>，再抽 y。一个点就分两步画完了。</p>
             <p>GPT 写一句话，就是把这件事重复几千次：每个字都以前面所有字为条件。图片也能这么做：把图切成小块，从左上角一块一块往下画。</p>`,
      key: '优点：概率算得准、质量高、什么都能生成。缺点：必须一步接一步，图片有几千块就要走几千步，慢。',
    },
    {
      title: '② GAN：造假者和鉴定师',
      body: `<p>${Lab.term('gan')} 有两个网络：<b>生成器</b>把随机噪声变成假样本；<b>判别器</b>判断真假（背景颜色：越蓝越像真的）。生成器不断改进，直到判别器分不出来。</p>
             <p>它一步就能出图、非常快，曾经画出过以假乱真的人脸。但训练像走钢丝，还容易${Lab.term('modecollapse')}：点一下下面的按钮看看。</p>`,
      key: '2014~2021 年 GAN 是图像生成的王者，之后被更稳定、更多样的扩散模型取代。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: '正常训练' }, { value: 1, label: '模式崩塌' }], value: S.collapse, onChange: v => { S.collapse = v; S.ganT = 0; } }); },
    },
    {
      title: '③ VAE：在潜空间取一点，解码出来',
      body: `<p>上一章的 VAE：在左边的圆形潜空间里随机取一点，解码器把它映射到右边的数据空间。</p>
             <p>又快又稳，但为了“铺满地图”，它对每个点都留了余地——画出来的点<b>散在螺旋周围，不够锐利</b>。放到图片上，就是偏模糊。</p>`,
      key: '所以今天 VAE 很少单独用来生成，而是专门负责压缩和还原，把真正的生成交给扩散。',
    },
    {
      title: '④ 扩散 / 流匹配：从噪声一步步走回来',
      body: `<p>${Lab.term('diffgen')}：每个点从一团纯噪声出发。网络在每一步预测“往哪边走更像真数据”，走一小步，再预测，再走……</p>
             <p>右边是<b>真实算出来</b>的：用这份数据的最优去噪器一步步采样。步数太少，点挤在中间（每一步都只能往“平均答案”走）；步数够多，就落回螺旋上。</p>`,
      key: '扩散又稳又多样、质量最高，代价是要走几十步。很多加速研究（蒸馏、流匹配、一致性模型）都在想办法把步数压到个位数。',
      ui(el, S) { Lab.ui.seg(el, { options: [1, 2, 4, 8, 32].map(k => ({ value: k, label: `${k} 步` })), value: S.K, onChange: v => { S.K = v; S.runFlow(); } }); },
    },
    {
      title: '四种方法，各有取舍',
      body: `<p>没有完美的方法，只有不同的取舍。今天的格局：<b>文字用自回归</b>（一个字一个字很自然），<b>图像和视频用扩散</b>（整张图一起精修），VAE 当压缩器，GAN 用在需要极快的地方（比如超分辨率）。</p>
             <p>新的模型越来越多地<b>混着用</b>：用自回归决定大结构，用扩散补细节。</p>`,
      key: '下一章：同样这几种方法，放到真正的图片和视频上是什么样子。',
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { collapse: 0, ganT: 0, K: 8, flow: null, flowT: 0, ar: [], arT: 0, vae: [], vaeT: 0, vis: [1, 0, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    S.runFlow = () => { S.flow = flowSample(S.K); S.flowT = 0; };
    S.runFlow();

    const plane = (A, mob, frac = 1, ox = 0) => { const s = Math.min(A.h - 30, A.w * frac) , x = A.x + ox + (A.w * frac - s) / 2, y = A.y + (A.h - s) / 2; return { x, y, s, X: v => x + (v + 1.05) / 2.1 * s, Y: v => y + (1.05 - v) / 2.1 * s }; };
    const drawData = (P, a = .35) => DATA.forEach(([x, y]) => g.circle(ctx, P.X(x), P.Y(y), 1.6, `rgba(238,240,247,${a})`));
    const frameBox = P => box(P.x, P.y, P.s, P.s, 12, 'rgba(255,255,255,.015)', 'rgba(255,255,255,.08)');
    const clip = P => { ctx.save(); g.rrect(ctx, P.x, P.y, P.s, P.s, 12); ctx.clip(); };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3, d4, d5].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['训练数据：360 个点', '先抽 x，再按 x 抽 y', '背景：判别器觉得“像真的”的程度（示意）', '左：潜空间 · 右：解码结果', `真实采样 · ${S.K} 步 · 最优去噪器`, '1~5 分，越高越好（大致印象）'][api.step] || '';
    };

    function d0(A, t, mob) {
      const P = plane(A, mob); frameBox(P); drawData(P, .55);
      for (let i = 0; i < 6; i++) { const k = (t * .6 + i / 6) % 1, idx = Math.floor((t * .6 + i / 6)) * 7 + i * 31; const [x, y] = spiral(((idx * .6180339) % 1), idx % 2); g.glow(ctx, P.X(x), P.Y(y), 16, C.gold, .6 * (1 - k)); g.circle(ctx, P.X(x), P.Y(y), 3, L.rgba(C.gold, 1 - k)); }
      T('灰点：训练数据 · 金点：理想的“新样本”', P.x, P.y - 12, { size: mob ? 10.5 : 12, color: C.fg3 });
    }

    function d1(A, t, mob, dt) {
      const P = plane(A, mob); frameBox(P); drawData(P, .25);
      const cyc = 1.3; S.arT += dt;
      const newPoint = () => { const d = DATA[Math.floor(Math.random() * DATA.length)], x0 = d[0]; const cand = DATA.filter(([x]) => Math.abs(x - x0) < .04); const y0 = cand[Math.floor(Math.random() * cand.length)][1] + L.gauss(Math.random) * .015; return [x0, y0, cand.map(c => c[1])]; };
      if (!S.arCur) S.arCur = newPoint();
      if (S.arT >= cyc) { S.arT -= cyc; S.ar.push(S.arCur); if (S.ar.length > 50) S.ar = []; S.arCur = newPoint(); }
      const ph = S.arT / cyc;
      // marginal histogram on x
      const bins = new Array(40).fill(0); DATA.forEach(([x]) => bins[L.clamp(Math.floor((x + 1.05) / 2.1 * 40), 0, 39)]++);
      const mb = Math.max(...bins); bins.forEach((c, i) => box(P.x + i * P.s / 40 + 1, P.y + P.s - c / mb * P.s * .15, P.s / 40 - 2, c / mb * P.s * .15, 1.5, L.rgba(C.gold, .25)));
      S.ar.forEach(([x, y]) => g.circle(ctx, P.X(x), P.Y(y), 3, L.rgba(C.gold, .85)));
      const [x0, y0, ys] = S.arCur, X0 = P.X(x0);
      if (ph > .1) { g.line(ctx, X0, P.y, X0, P.y + P.s, L.rgba(C.gold, .5), 1.2, [4, 4]); T(`① x = ${x0.toFixed(2)}`, X0 + 6, P.y + P.s - 12, { size: 11, font: 'mono', color: C.gold }); }
      if (ph > .4) { ys.forEach(y => box(X0 - 10, P.Y(y) - 2, 20, 4, 2, L.rgba(C.gold, .35))); }
      if (ph > .7) { g.glow(ctx, X0, P.Y(y0), 16, C.gold, .7); g.circle(ctx, X0, P.Y(y0), 4.5, C.fg); T(`② 在这个 x 上抽 y = ${y0.toFixed(2)}`, X0 + 10, P.Y(y0) - 14, { size: 11, font: 'mono', color: C.fg }); }
      T(`已生成 ${S.ar.length} 个点`, P.x, P.y - 12, { size: mob ? 10.5 : 12, color: C.fg3 });
    }

    function d2(A, t, mob, dt) {
      const P = plane(A, mob); frameBox(P);
      S.ganT += dt; const p = Lab.ease.inOut(L.clamp(S.ganT / 7, 0, 1)), wob = (1 - p) * .25 + .03;
      const gen = NOISE.map(([nx, ny], i) => {
        let tx, ty;
        if (S.collapse) { const u = .55 + ((i * .618) % 1) * .08; [tx, ty] = spiral(u, 0); }
        else [tx, ty] = DATA[(i * 2) % DATA.length];
        return [L.lerp(nx, tx, p) + Math.sin(S.ganT * 3 + i) * wob * .3, L.lerp(ny, ty, p) + Math.cos(S.ganT * 2.6 + i * 1.3) * wob * .3];
      });
      clip(P);
      // discriminator field: data density minus generator density, on a coarse grid
      const G = 24, dd = new Float32Array(G * G), gd = new Float32Array(G * G), cell = P.s / G;
      const bin = (x, y) => L.clamp(Math.floor((x + 1.05) / 2.1 * G), 0, G - 1) + L.clamp(Math.floor((1.05 - y) / 2.1 * G), 0, G - 1) * G;
      DATA.forEach(([x, y]) => dd[bin(x, y)] += 1 / DATA.length); gen.forEach(([x, y]) => gd[bin(x, y)] += 1 / gen.length);
      for (let i = 0; i < G * G; i++) { const v = L.clamp((dd[i] - gd[i]) * 40, -1, 1); if (Math.abs(v) < .05) continue; ctx.fillStyle = v > 0 ? L.rgba(C.ice, .25 * v) : L.rgba(C.rose, .25 * -v); ctx.fillRect(P.x + (i % G) * cell, P.y + Math.floor(i / G) * cell, cell, cell); }
      drawData(P, .35);
      gen.forEach(([x, y]) => g.circle(ctx, P.X(x), P.Y(y), 2.6, L.rgba(C.rose, .85)));
      ctx.restore();
      T(`训练进度 ${(p * 100).toFixed(0)}%`, P.x, P.y - 12, { size: mob ? 10.5 : 12, font: 'mono', color: C.fg3 });
      T(S.collapse ? '生成器只学会了画一小段：多样性没了' : '粉点：生成器画的 · 蓝底：判别器认为“真”', P.x + P.s, P.y - 12, { align: 'right', size: mob ? 10 : 12, color: S.collapse ? C.red : C.fg3 });
      if (S.ganT > 10) S.ganT = 0;
    }

    function d3(A, t, mob, dt) {
      const half = mob ? .48 : .46, Lp = plane(A, mob, half), Rp = plane(A, mob, half, A.w * (1 - half));
      frameBox(Lp); frameBox(Rp); drawData(Rp, .2);
      ctx.beginPath(); ctx.arc(Lp.X(0), Lp.Y(0), Lp.s * .4, 0, 6.283); ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.setLineDash([4, 4]); ctx.stroke(); ctx.setLineDash([]);
      S.vaeT += dt;
      if (S.vaeT > .25) { S.vaeT = 0; const z = [L.gauss(Math.random) * .4, L.gauss(Math.random) * .4]; const arm = z[1] > 0 ? 0 : 1, u = ncdf(z[0] / .4); const [x, y] = spiral(u, arm); S.vae.push({ z, x: x + L.gauss(Math.random) * .09, y: y + L.gauss(Math.random) * .09, age: 0 }); if (S.vae.length > 120) S.vae.shift(); }
      S.vae.forEach(v => { v.age += dt; g.circle(ctx, Lp.X(v.z[0] * 1.8), Lp.Y(v.z[1] * 1.8), 2.2, L.rgba(C.violet, .7)); g.circle(ctx, Rp.X(v.x), Rp.Y(v.y), 2.6, L.rgba(C.violet, .85)); });
      const last = S.vae[S.vae.length - 1];
      if (last) { const k = Math.min(1, last.age * 4); g.line(ctx, Lp.X(last.z[0] * 1.8), Lp.Y(last.z[1] * 1.8), L.lerp(Lp.X(last.z[0] * 1.8), Rp.X(last.x), k), L.lerp(Lp.Y(last.z[1] * 1.8), Rp.Y(last.y), k), L.rgba(C.violet, .5), 1.2); g.glow(ctx, Rp.X(last.x), Rp.Y(last.y), 14, C.violet, .6); }
      T('潜空间：随便取一点', Lp.x, Lp.y - 12, { size: mob ? 10 : 12, color: C.fg3 }); T('解码：大致在螺旋上，但散开了', Rp.x, Rp.y - 12, { size: mob ? 10 : 12, color: C.violet });
    }

    function d4(A, t, mob, dt) {
      const P = plane(A, mob); frameBox(P); drawData(P, .22);
      S.flowT += dt; const K = S.K, prog = L.clamp(S.flowT / 3, 0, 1) * K;
      const col = '#7fe7d1';
      clip(P);
      S.flow.forEach((path, i) => {
        const k = Math.min(K, Math.floor(prog)), f = prog - k;
        const [x, y] = k >= K ? path[K] : [L.lerp(path[k][0], path[k + 1][0], f), L.lerp(path[k][1], path[k + 1][1], f)];
        if (i % 3 === 0) { ctx.beginPath(); for (let j = 0; j <= k; j++) { const q = path[j]; j ? ctx.lineTo(P.X(q[0]), P.Y(q[1])) : ctx.moveTo(P.X(q[0]), P.Y(q[1])); } ctx.lineTo(P.X(x), P.Y(y)); ctx.strokeStyle = L.rgba(col, .15); ctx.stroke(); }
        g.circle(ctx, P.X(x), P.Y(y), 2.6, L.rgba(col, .9));
      });
      ctx.restore();
      if (S.flowT > 5.5) S.flowT = 0;
      T(prog >= K ? `${K} 步走完` : `第 ${Math.min(K, Math.floor(prog) + 1)} / ${K} 步`, P.x, P.y - 12, { size: mob ? 10.5 : 12, font: 'mono', color: C.fg3 });
      T(K <= 2 ? '步数太少：都挤在“平均答案”附近' : K >= 8 ? '落回了螺旋上' : '开始成形', P.x + P.s, P.y - 12, { align: 'right', size: mob ? 10.5 : 12, color: K <= 2 ? C.amber : C.mint });
    }

    function d5(A, t, mob) {
      const n = METHODS.length, cw = A.w / n, bh = mob ? 12 : 16, cardH = 60 + 4 * (bh + (mob ? 22 : 28)) + (mob ? 10 : 70), top = A.y + Math.max(10, (A.h - cardH) / 2);
      METHODS.forEach((m, i) => {
        const x = A.x + i * cw + 6, w = cw - 12;
        box(x, top, w, cardH, 12, L.rgba(m.col, .05), L.rgba(m.col, .4));
        T(m.name, x + w / 2, top + 24, { align: 'center', size: mob ? 12 : 17, font: 'serif', color: m.col });
        m.s.forEach((v, j) => {
          const y = top + 60 + j * (bh + (mob ? 22 : 28));
          T(METRICS[j], x + 10, y, { size: mob ? 9.5 : 11.5, color: C.fg3 });
          for (let k = 0; k < 5; k++) box(x + 10 + k * (w - 20) / 5, y + 10, (w - 20) / 5 - 3, bh * .6, 3, k < v ? L.rgba(m.col, .75) : 'rgba(255,255,255,.06)');
        });
        if (!mob) { const words = [...m.ex]; let line = '', ly = top + 60 + 4 * (bh + 28) + 10; g.font(ctx, 11.5); words.forEach(c => { if (ctx.measureText(line + c).width > w - 20) { T(line, x + 10, ly, { size: 11.5, color: C.fg2 }); line = ''; ly += 18; } line += c; }); if (line) T(line, x + 10, ly, { size: 11.5, color: C.fg2 }); }
      });
    }

    return S;
  },
});
})();
