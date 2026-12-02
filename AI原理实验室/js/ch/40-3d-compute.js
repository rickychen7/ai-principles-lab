/* AI+3D · 3D 生成的算力账 — where the seconds go (adjustable estimate), memory, why 3D is slower than images, training cost, running on a Mac */
(() => {
const L = window.Lab, C = L.C, g = L.g;

// illustrative timing model for one image-to-3D run on a single data-centre GPU (seconds, rough)
const timing = s => [
  ['预处理（抠图、编码）', 1, C.ice],
  [`形状去噪 × ${s.steps} 步`, s.steps * .15, C.gold],
  [`解码 + 提网格 ${s.res}³`, 1.5 * (s.res / 256) ** 3, C.coral],
  [`多视图贴图 × ${s.views}`, s.views * 2.2, C.violet],
  ['反投影、补洞、超分', 4 + (s.tex === 4096 ? 4 : s.tex === 2048 ? 1.5 : 0), C.rose],
  ['后处理（减面、导出）', 2, C.mint],
];

L.chapter('3d-compute', {
  learn: ['时间花在哪', '显存', '为什么比生图慢', '训练要多少', '能不能在 M5 上跑'],
  takeaway: '一次 3D 生成 = 一次形状扩散 + 一次贴图扩散 + 一堆 3D 几何处理。步数、解码分辨率、视角数、贴图尺寸，每一个旋钮都在拿时间换质量。',
  steps: [
    {
      title: '一次生成，时间花在哪',
      body: `<p>把上两章的流程放在一张数据中心 GPU 上跑，一次图生 3D 大约几十秒。右边是按各阶段拆开的时间（<b>估算</b>，不同模型差别很大）。</p>
             <p>拖动下面的旋钮，看总时间怎么变：形状去噪步数、解码分辨率、贴图视角数、贴图尺寸。</p>`,
      key: '解码分辨率是“立方”关系：从 256³ 到 512³，那一段时间直接乘 8。',
      real: '这里的秒数是按常见公开模型的量级粗略估的示意值，用来比较各阶段的相对开销。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '形状去噪步数', min: 10, max: 100, step: 5, value: S.steps, fmt: v => `${v} 步`, onInput: v => { S.steps = v; } });
        Lab.ui.seg(el, { options: [128, 256, 384, 512].map(v => ({ value: v, label: `${v}³` })), value: S.res, onChange: v => { S.res = v; } });
        Lab.ui.slider(el, { label: '贴图视角数', min: 2, max: 8, step: 1, value: S.views, fmt: v => `${v} 个`, onInput: v => { S.views = v; } });
        Lab.ui.seg(el, { options: [1024, 2048, 4096].map(v => ({ value: v, label: `${v / 1024}K 贴图` })), value: S.tex, onChange: v => { S.tex = v; } });
      },
    },
    {
      title: '显存：一次生成占多少',
      body: `<p>形状模型和贴图模型通常是两个独立的大模型（各几亿到几十亿参数），再加上图像编码器、VAE、解码时的 3D 网格。</p>
             <p>其中解码网格最“吃”显存：512³ 个点，每个存一个 FP32 距离，就是 512 MB——还不算中间结果，所以实际会分块解码。</p>`,
      key: '大致在 10~24 GB 之间（估算）：一张消费级 24 GB 显卡通常能跑，8 GB 就很紧张。',
    },
    {
      title: '为什么 3D 比生成一张图慢',
      body: `<p>生成一张图：一个扩散模型，跑几十步，结束。生成一个 3D 模型：<b>形状扩散 + 贴图扩散（一次要画好几张图）+ 3D 解码 + 网格处理</b>，至少两个大模型、外加一堆几何计算。</p>
             <p>而且 3D 的“分辨率”是立方增长的。</p>`,
      key: '所以 3D 生成的工程优化（蒸馏减步数、稀疏解码、并行生成多视角）和模型本身一样重要。',
    },
    {
      title: '训练一个 3D 生成模型要多少',
      body: `<p>粗略的量级（估算）：</p>
             <p>数据准备：几十万个模型 × 每个渲染上百张图 = <b>几千万张图</b>，再加上每个模型几十万个距离采样点。训练：3D VAE 和扩散模型分别训练，通常要<b>几十到上百张数据中心 GPU、几周时间</b>。贴图模型往往从现成的图像扩散模型微调而来。</p>`,
      key: '和大语言模型动辄上万张卡比，3D 生成的训练规模小得多——瓶颈在数据，而不在算力。',
    },
    {
      title: '能不能在你的 M5 上跑？',
      body: `<p>分两部分看：<b>网格处理</b>（修复、减面、格式转换）在 CPU 上就能跑，Mac 完全没问题。<b>生成模型本身</b>：很多开源 3D 生成项目依赖只支持 NVIDIA 的专用库（比如可微光栅化、稀疏卷积、特定的注意力加速），在 Mac 上直接跑不了，或需要改代码。</p>
             <p>比较现实的做法：在云 GPU 上跑生成，在 Mac 上做查看、编辑和后处理。</p>`,
      key: `第 ${Lab.byId['mac-train'].n} 章的结论在这里同样适用：决定能不能跑的，常常是代码有没有绑死 CUDA。`,
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { steps: 50, res: 256, views: 6, tex: 2048, vis: [1, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 6) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3, d4].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['估算 · 单张数据中心 GPU', '估算 · 显存组成', '示意 · 流程对比', '估算 · 训练规模', 'Mac 上的可行性'][api.step] || '';
    };

    function d0(A, t, mob, dt) {
      const parts = timing(S), tot = parts.reduce((s, p) => s + p[1], 0);
      T(`合计 ≈ ${tot.toFixed(0)} 秒`, A.x, A.y + 14, { size: mob ? 18 : 26, font: 'serif', color: C.fg });
      const by = A.y + (mob ? 44 : 60), bh = mob ? 26 : 38, scale = A.w / Math.max(60, tot * 1.05);
      let x = A.x;
      parts.forEach(([nm, s, col], i) => { const w = dmp(`w${i}`, s * scale, dt, 8); box(x, by, Math.max(1, w - 2), bh, 4, L.rgba(col, .75)); x += w; });
      const rh = mob ? 24 : 32;
      parts.forEach(([nm, s, col], i) => {
        const y = by + bh + (mob ? 22 : 32) + i * rh;
        box(A.x, y - 6, 12, 12, 3, col); T(nm, A.x + 20, y, { size: mob ? 11 : 13.5, color: C.fg });
        T(`${s.toFixed(1)} 秒`, A.x + A.w * (mob ? .7 : .55), y, { size: mob ? 11 : 13.5, font: 'mono', color: col });
        T(`${(s / tot * 100).toFixed(0)}%`, A.x + A.w * (mob ? .88 : .7), y, { size: mob ? 10.5 : 12.5, font: 'mono', color: C.fg3 });
      });
    }

    function d1(A, t, mob, dt) {
      const parts = [['形状扩散模型（约 1B 参数，BF16）', 2.2, C.gold], ['贴图扩散模型（约 2B 参数，BF16）', 4.5, C.violet], ['图像编码器 + VAE', 1.5, C.ice], ['解码网格与中间结果（分块）', 3, C.coral], ['多视图生成的激活值', 4, C.rose], ['框架开销', 1.5, '#8a90a6']];
      const tot = parts.reduce((s, p) => s + p[1], 0), bw = A.w * (mob ? .9 : .7), by = A.y + 40, bh = mob ? 28 : 40;
      let x = A.x; parts.forEach(([nm, v, col], i) => { const w = dmp(`m${i}`, v / 24 * bw, dt); box(x, by, Math.max(1, w - 2), bh, 4, L.rgba(col, .75)); x += w; });
      const x24 = A.x + bw, x8 = A.x + 8 / 24 * bw;
      g.line(ctx, x24, by - 12, x24, by + bh + 12, C.mint, 1.5, [4, 3]); T('24 GB', x24, by - 20, { align: 'center', size: 11, font: 'mono', color: C.mint });
      g.line(ctx, x8, by - 12, x8, by + bh + 12, C.red, 1.5, [4, 3]); T('8 GB', x8, by - 20, { align: 'center', size: 11, font: 'mono', color: C.red });
      parts.forEach(([nm, v, col], i) => { const y = by + bh + (mob ? 26 : 40) + i * (mob ? 22 : 30); box(A.x, y - 6, 12, 12, 3, col); T(nm, A.x + 20, y, { size: mob ? 10.5 : 13, color: C.fg }); T(`≈ ${v} GB`, A.x + A.w * (mob ? .78 : .62), y, { size: mob ? 10.5 : 13, font: 'mono', color: col }); });
      T(`合计 ≈ ${tot.toFixed(0)} GB（估算，两个模型同时常驻显存时）`, A.x, A.y + A.h - 16, { size: mob ? 11 : 13.5, color: C.fg2 });
    }

    function d2(A, t, mob) {
      const rows = [['生成一张图', [['图像扩散 · 30 步', 4, C.violet]]], ['生成一个 3D 模型', [['形状扩散 · 50 步', 7.5, C.gold], ['3D 解码', 1.5, C.coral], ['多视图贴图 · 6 张', 13, C.violet], ['几何处理', 6, C.mint]]]];
      const scale = A.w * .9 / 30, rh = mob ? 70 : 110;
      rows.forEach(([nm, segs], r) => {
        const y = A.y + 30 + r * rh;
        T(nm, A.x, y, { size: mob ? 13 : 16, color: C.fg });
        let x = A.x; const ph = (t * .25) % 1;
        segs.forEach(([s, v, col]) => { const w = v * scale; box(x, y + 16, w - 3, mob ? 24 : 32, 5, L.rgba(col, .7)); if (w > 70) T(s, x + 8, y + 16 + (mob ? 12 : 16), { size: mob ? 9.5 : 11.5, color: '#0b0d14' }); x += w; });
        T(`≈ ${segs.reduce((a, b) => a + b[1], 0)} 秒`, x + 8, y + 16 + (mob ? 12 : 16), { size: mob ? 11 : 13, font: 'mono', color: C.fg2 });
        void ph;
      });
      T('示意：同一张 GPU 上的大致比例', A.x, A.y + 30 + 2 * rh, { size: mob ? 10.5 : 12.5, color: C.fg3 });
    }

    function d3(A, t, mob) {
      const items = [['3D 模型', '几十万 ~ 一两百万个', C.gold], ['渲染图片', '几千万张', C.ice], ['距离采样点', '每个模型几十万个', C.coral], ['训练用 GPU', '几十 ~ 上百张 × 数周', C.violet]];
      const cw = A.w / (mob ? 2 : 4), chh = mob ? 90 : 140;
      items.forEach(([a, b, col], i) => {
        const x = A.x + (mob ? (i % 2) * cw : i * cw) + 6, y = A.y + (mob ? Math.floor(i / 2) * (chh + 14) : A.h * .2), w = cw - 12;
        box(x, y, w, chh, 14, L.rgba(col, .08), L.rgba(col, .55));
        T(a, x + w / 2, y + chh * .32, { align: 'center', size: mob ? 13 : 16, color: col });
        T(b, x + w / 2, y + chh * .62, { align: 'center', size: mob ? 10.5 : 13, color: C.fg });
      });
      T('全部为量级估算 · 对比：大语言模型预训练常用上万张 GPU', A.x, A.y + A.h - 16, { size: mob ? 10.5 : 13, color: C.fg3 });
    }

    function d4(A, t, mob) {
      const rows = [['网格修复、减面、格式转换', '✓ CPU 即可', C.mint], ['查看、编辑、渲染预览', '✓ Mac 很擅长', C.mint], ['形状生成模型', '△ 部分可在 PyTorch MPS 上跑，常需改代码', C.amber], ['贴图生成（可微光栅化等）', '✗ 常依赖 NVIDIA 专用库', C.red], ['训练 3D 生成模型', '✗ 规模远超一台笔记本', C.red]];
      const rh = Math.min(mob ? 54 : 70, (A.h - 10) / rows.length);
      rows.forEach(([a, b, col], i) => { const y = A.y + 6 + i * rh; box(A.x, y, A.w, rh - 10, 10, L.rgba(col, .06), L.rgba(col, .45)); T(a, A.x + 16, y + (rh - 10) / 2 - (mob ? 8 : 0), { size: mob ? 12 : 15, color: C.fg }); T(b, mob ? A.x + 16 : A.x + A.w - 16, y + (rh - 10) / 2 + (mob ? 10 : 0), { align: mob ? 'left' : 'right', size: mob ? 10.5 : 13, color: col }); });
    }

    return S;
  },
});
})();
