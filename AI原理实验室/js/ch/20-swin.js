/* 原理 · 视觉 Transformer：ViT 与 Swin — global attention cost, window attention, shifted windows (information spread computed), hierarchical stages, cost vs resolution */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  swin:      { name: 'Swin Transformer', def: '2021 年微软提出的视觉 Transformer：注意力只在小窗口里算（省计算），隔一层把窗口错开半格（让窗口之间交流），再像 CNN 一样逐级缩小图片。', ch: 'swin' },
  windowattn:{ name: '窗口注意力', def: '把图片的 token 分成不重叠的小窗口（比如 7×7），每个 token 只和同一窗口里的 token 做注意力。计算量从平方增长变成线性增长。', ch: 'swin' },
  shiftwin:  { name: '移位窗口', def: '相邻两层的窗口划分错开半个窗口。这样上一层被窗口边界隔开的 token，下一层会落进同一个窗口里，信息就能跨窗口传播。', ch: 'swin' },
});

const N = 16, WIN = 4;   // a 16×16 token grid, 4×4 windows (Swin uses 7×7; shrunk so it fits on screen)
// which window a cell belongs to, with or without the half-window shift
const winOf = (x, y, shift) => { const s = shift ? WIN / 2 : 0, wx = Math.floor((x + s) / WIN), wy = Math.floor((y + s) / WIN); return wy * 100 + wx; };
// spread of information from one cell after k layers that alternate regular / shifted windows
function spread(x0, y0, k) {
  let reached = new Set([y0 * N + x0]);
  for (let l = 0; l < k; l++) { const shift = l % 2 === 1, wins = new Set([...reached].map(i => winOf(i % N, Math.floor(i / N), shift))), next = new Set(); for (let i = 0; i < N * N; i++) if (wins.has(winOf(i % N, Math.floor(i / N), shift))) next.add(i); reached = next; }
  return reached;
}

L.chapter('swin', {
  learn: ['ViT：全局注意力', '窗口注意力', '移位窗口', '层级结构', '计算量对比'],
  takeaway: 'ViT 让每块和每块都比对，图越大越贵（平方增长）；Swin 只在小窗口里比对，再隔层错开窗口让信息流动，并像 CNN 一样逐级缩小——计算量变成线性增长，适合高分辨率的检测、分割和图像修复。',
  steps: [
    {
      title: 'ViT：每一块都和所有块比对',
      body: `<p>第 ${Lab.byId['seq-models'].n} 章提过 ViT：把图片切成 16×16 像素的小块，每块当成一个 token，直接送进 Transformer。</p>
             <p>问题在于注意力是<b>两两比对</b>：224×224 的图切成 196 块，要比对 196² ≈ 3.8 万对；换成 1024×1024 的图，是 4096 块、<b>1677 万对</b>。拖动分辨率看看。</p>`,
      key: '计算量随 token 数的平方增长。对分类这种只需要小图的任务没问题，可检测、分割、修图都需要大图。',
      ui(el, S) { Lab.ui.seg(el, { options: [224, 512, 1024].map(v => ({ value: v, label: `${v}×${v}` })), value: S.res, onChange: v => { S.res = v; S.syncC(); } }); S.roC = Lab.ui.readouts(el, [['n', 'token 数'], ['p', 'ViT 要比对的对数']]); S.syncC(); },
    },
    {
      title: 'Swin：只在小窗口里比对',
      body: `<p>${Lab.term('swin')} 的第一招：把 token 分成一个个不重叠的小窗口，每个 token 只和<b>同一个窗口</b>里的 token 做注意力——${Lab.term('windowattn')}。</p>
             <p>窗口大小固定（真实模型是 7×7，这里画成 4×4），所以每个 token 的计算量也固定，总量只随 token 数<b>线性</b>增长。点右边的格子，看它能看到谁。</p>`,
      key: '这和 CNN 的“局部感受野”是同一个思路：先看清附近，再逐步扩大范围。',
    },
    {
      title: '移位窗口：让窗口之间也能交流',
      body: `<p>只在窗口里看，窗口之间就永远不交流了。Swin 的第二招：${Lab.term('shiftwin')}——这一层按原样划分窗口，下一层把窗口<b>错开半格</b>。原本被边界隔开的 token，在下一层落进了同一个窗口。</p>
             <p>拖动层数：金色是一个 token 的信息经过几层之后能传到的范围。网页按真实的窗口划分一层层算出来。</p>`,
      key: '叠的层越多，信息传得越远；几层之后，任意两块之间都能间接“看到”对方。',
      ui(el, S) { Lab.ui.slider(el, { label: '经过几层', min: 1, max: 8, step: 1, value: S.k, fmt: v => `${v} 层`, onInput: v => { S.k = v; } }); },
    },
    {
      title: '层级结构：像 CNN 一样逐级缩小',
      body: `<p>第三招：每过一个阶段，把相邻 2×2 个 token 合并成一个（叫 patch merging），token 数变成 1/4，每个 token 的向量变宽一倍。</p>
             <p>于是 Swin 输出四个尺度的特征图：56×56、28×28、14×14、7×7——和第 ${Lab.byId.cnn.n} 章的 CNN 金字塔一模一样，可以直接接上检测、分割的“头”。</p>`,
      key: 'ViT 从头到尾都是同一个尺寸；Swin 有“多尺度”，所以一度成了视觉任务最通用的骨干网络。',
      ui(el, S) { Lab.ui.chips(el, { options: ['阶段 1', '阶段 2', '阶段 3', '阶段 4'].map((l, i) => ({ value: i, label: l })), value: S.stage, onChange: v => { S.stage = v; } }); },
    },
    {
      title: '计算量：平方 vs 线性',
      body: `<p>把两种注意力的计算量画在一起（对数刻度）：分辨率每翻一倍，token 数乘 4；ViT 的比对次数乘 16，Swin 只乘 4。</p>
             <p>Swin 及其思路被用在目标检测、语义分割、图像超分（SwinIR）、视频理解（Video Swin）里。而在需要“理解整张图”的多模态大模型里，全局注意力的 ViT 配上海量数据，仍然是主流的“眼睛”。</p>`,
      key: '没有绝对的赢家：要大图、要多尺度，用窗口；要全局理解、数据够多，用全局。也有很多模型把两者混着用。',
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { res: 224, k: 3, stage: 0, pick: [5, 6], vis: [1, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const cn = n => n >= 1e8 ? `${+(n / 1e8).toPrecision(3)} 亿` : n >= 1e4 ? `${+(n / 1e4).toPrecision(3)} 万` : String(n);
    S.syncC = () => { if (!S.roC) return; const n = (S.res / 16) ** 2; S.roC.set('n', String(n)); S.roC.set('p', cn(n * n), n > 1000 ? 'bad' : ''); };
    // a soft "image" behind the grid
    const pix = (x, y) => { const sky = y < N * .55, sun = Math.hypot(x - 11, y - 4) < 2.6; return sun ? C.gold : sky ? Lab.mix('#9fbaff', '#ff8fa3', y / (N * .55)) : Lab.mix('#8ff0b8', '#6fe3f0', x / N); };
    const gridGeom = (A, mob) => { const cs = Math.min((A.w - 20) / N, (A.h - 70) / N), x0 = A.x + (A.w - cs * N) / 2, y0 = A.y + 10; return { cs, x0, y0 }; };
    const drawImg = (G, alpha = .45) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = pix(x, y); ctx.fillStyle = c.startsWith('rgb(') ? c.replace('rgb(', 'rgba(').replace(')', `,${alpha})`) : Lab.rgba(c, alpha); ctx.fillRect(G.x0 + x * G.cs + 1, G.y0 + y * G.cs + 1, G.cs - 2, G.cs - 2); } };
    const winLines = (G, shift, col) => { const s = shift ? WIN / 2 : 0; ctx.strokeStyle = col; ctx.lineWidth = 2; for (let k = -1; k <= N / WIN; k++) { const p = (k * WIN - s); if (p <= 0 || p >= N) continue; ctx.beginPath(); ctx.moveTo(G.x0 + p * G.cs, G.y0); ctx.lineTo(G.x0 + p * G.cs, G.y0 + N * G.cs); ctx.stroke(); ctx.beginPath(); ctx.moveTo(G.x0, G.y0 + p * G.cs); ctx.lineTo(G.x0 + N * G.cs, G.y0 + p * G.cs); ctx.stroke(); } ctx.lineWidth = 1; box(G.x0, G.y0, N * G.cs, N * G.cs, 2, null, col, 2); };

    // click a cell to pick it (steps 2 and 3)
    const onDown = e => { if (api.step !== 1 && api.step !== 2) return; const G = gridGeom(api.area, api.mobile), r = api.el.getBoundingClientRect(), x = Math.floor((e.clientX - r.left - G.x0) / G.cs), y = Math.floor((e.clientY - r.top - G.y0) / G.cs); if (x >= 0 && y >= 0 && x < N && y < N) S.pick = [x, y]; };
    api.el.addEventListener('pointerdown', onDown); S.destroy = () => api.el.removeEventListener('pointerdown', onDown);

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3, d4].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = [`ViT · ${S.res}×${S.res}`, '窗口注意力 · 点格子换一个 token', `移位窗口 · ${S.k} 层后的传播范围（实时计算）`, ['56×56 × 96', '28×28 × 192', '14×14 × 384', '7×7 × 768'][S.stage], '对数刻度 · 按公式计算'][api.step] || '';
    };

    function d0(A, t, mob) {
      const G = gridGeom(A, mob); drawImg(G, .5);
      const q = Math.floor(t * .7) % (N * N), qx = q % N, qy = Math.floor(q / N), cx = G.x0 + (qx + .5) * G.cs, cy = G.y0 + (qy + .5) * G.cs;
      for (let i = 0; i < N * N; i += 1) { const x = G.x0 + (i % N + .5) * G.cs, y = G.y0 + (Math.floor(i / N) + .5) * G.cs; g.line(ctx, cx, cy, x, y, L.rgba(C.gold, .07), 1); }
      box(G.x0 + qx * G.cs, G.y0 + qy * G.cs, G.cs, G.cs, 2, null, C.gold, 2);
      T('一个 token 要和全部 256 个比对（这里画成 16×16）', A.x + A.w / 2, G.y0 + N * G.cs + 22, { align: 'center', size: mob ? 11 : 13.5, color: C.fg2 });
    }

    function d1(A, t, mob) {
      const G = gridGeom(A, mob); drawImg(G, .35); winLines(G, false, 'rgba(255,255,255,.55)');
      const [px, py] = S.pick, w = winOf(px, py, false);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (winOf(x, y, false) === w) box(G.x0 + x * G.cs + 1, G.y0 + y * G.cs + 1, G.cs - 2, G.cs - 2, 2, L.rgba(C.gold, .45));
      const cx = G.x0 + (px + .5) * G.cs, cy = G.y0 + (py + .5) * G.cs;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (winOf(x, y, false) === w) g.line(ctx, cx, cy, G.x0 + (x + .5) * G.cs, G.y0 + (y + .5) * G.cs, L.rgba(C.gold, .5), 1);
      box(G.x0 + px * G.cs, G.y0 + py * G.cs, G.cs, G.cs, 2, null, '#fff', 2);
      T(`只和同一窗口的 ${WIN * WIN} 个比对，而不是 ${N * N} 个`, A.x + A.w / 2, G.y0 + N * G.cs + 22, { align: 'center', size: mob ? 11 : 13.5, color: C.gold });
    }

    function d2(A, t, mob) {
      const G = gridGeom(A, mob); drawImg(G, .25);
      const [px, py] = S.pick, reached = spread(px, py, S.k), shift = (S.k - 1) % 2 === 1;
      reached.forEach(i => box(G.x0 + (i % N) * G.cs + 1, G.y0 + Math.floor(i / N) * G.cs + 1, G.cs - 2, G.cs - 2, 2, L.rgba(C.gold, .55)));
      winLines(G, shift, shift ? L.rgba(C.cyan, .9) : 'rgba(255,255,255,.6)');
      box(G.x0 + px * G.cs, G.y0 + py * G.cs, G.cs, G.cs, 2, null, '#fff', 2);
      T(`第 ${S.k} 层用的是${shift ? '错开半格的窗口（蓝线）' : '原始窗口（白线）'} · 已传到 ${reached.size} / ${N * N} 个 token`, A.x + A.w / 2, G.y0 + N * G.cs + 22, { align: 'center', size: mob ? 10.5 : 13.5, color: C.fg2 });
    }

    function d3(A, t, mob) {
      const stages = [[56, 96], [28, 192], [14, 384], [7, 768]], cy = A.y + A.h * .44, gap = A.w / 4, maxS = Math.min(gap * .82, A.h * .52);
      stages.forEach(([n, c], i) => {
        const on = i === S.stage, cx = A.x + gap * (i + .5), s = maxS * (1 - i * .18), cells = Math.min(n, 14), cs = s / cells;
        const layers = Math.min(6, 2 + i);
        for (let l = layers - 1; l >= 0; l--) box(cx - s / 2 + l * 4, cy - s / 2 - l * 4, s, s, 4, L.rgba(api.A, on ? .12 : .05), L.rgba(api.A, on ? .6 : .2));
        for (let a = 0; a < cells; a++) for (let b = 0; b < cells; b++) { ctx.fillStyle = L.rgba(on ? C.gold : C.fg, on ? .12 + .15 * ((a + b) % 2) : .04); ctx.fillRect(cx - s / 2 + a * cs + .5, cy - s / 2 + b * cs + .5, cs - 1, cs - 1); }
        T(`${n}×${n}`, cx, cy + s / 2 + (mob ? 16 : 22), { align: 'center', size: mob ? 11 : 14, font: 'mono', color: on ? C.gold : C.fg2 });
        T(`宽 ${c}`, cx, cy + s / 2 + (mob ? 32 : 42), { align: 'center', size: mob ? 9.5 : 11.5, font: 'mono', color: C.fg3 });
        if (i < 3) g.arrow(ctx, cx + s / 2 + 8, cy, cx + gap - maxS * (1 - (i + 1) * .18) / 2 - 6, cy, L.rgba(C.fg, .3), 1.2, 6);
      });
      T('每一步：2×2 个 token 合并成 1 个，向量变宽一倍', A.x + A.w / 2, A.y + A.h - 18, { align: 'center', size: mob ? 11 : 14, color: C.fg2 });
    }

    function d4(A, t, mob) {
      const V = L.view({ x: A.x + (mob ? 44 : 64), y: A.y + 30, w: A.w - (mob ? 54 : 150), h: A.h - (mob ? 90 : 110) }, 0, 4, 3, 10);
      const ress = [224, 448, 896, 1792, 3584];
      g.axes(ctx, V, { xt: [0, 1, 2, 3, 4], fmtx: v => String(ress[v]), yt: [4, 6, 8, 10], fmty: v => `10^${v}`, grid: true, xl: '图片边长（像素）', yl: '比对次数' });
      const vit = r => Math.log10(((r / 16) ** 2) ** 2), swin = r => Math.log10(((r / 4) ** 2) * 49);
      [[vit, C.rose, 'ViT：平方'], [swin, api.A, 'Swin：线性']].forEach(([f, col, nm]) => { ctx.beginPath(); ress.forEach((r, i) => { const y = V.Y(f(r)); i ? ctx.lineTo(V.X(i), y) : ctx.moveTo(V.X(i), y); }); ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.stroke(); ctx.lineWidth = 1; ress.forEach((r, i) => g.circle(ctx, V.X(i), V.Y(f(r)), 3.5, col)); if (!mob) T(nm, V.X(4) + 10, V.Y(f(ress[4])), { size: 12.5, color: col }); });
      if (!mob) T('ViT 按 16×16 切块、全局注意力；Swin 按 4×4 切块、7×7 窗口（第一阶段）', V.x, V.y + V.h + 50, { size: 11.5, color: C.fg4 });
    }

    return S;
  },
});
})();
