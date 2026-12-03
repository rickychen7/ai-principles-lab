/* 原理 · 生成图片与视频 — one 32×32 scene drawn three ways (autoregressive, diffusion, masked-parallel); video as spacetime patches; joint denoising vs frame-by-frame with steering */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  maskgen:  { name: '掩码并行生成', def: '先把整张图都盖住，每一轮让模型同时猜所有被盖住的块，只保留最有把握的那些，几轮就画完。MaskGIT、Muse 用这种方法。', ch: 'gen-media' },
  stpatch:  { name: '时空块', def: '视频模型把视频切成小立方体：几帧 × 一小块画面。每个立方体是一个 token，交给 Transformer 处理。', ch: 'gen-media' },
  worldmodel: { name: '世界模型', def: '一帧一帧往下生成视频，并且能接收你的操作（比如按方向键）来决定下一帧。像一个“能玩的视频”。', ch: 'gen-media' },
});

const N = 32, P = 4, NP = N / P;   // 32×32 pixels, 4×4 patches → 8×8 = 64 patches
// render a little scene into RGB floats; sunX in [0,1], ball position bx in [0,1]
function scene(sunX = .7, bx = .3, by = .82) {
  const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
  const sky = x.createLinearGradient(0, 0, 0, N * .62); sky.addColorStop(0, '#3b4b9a'); sky.addColorStop(1, '#ff9a8b'); x.fillStyle = sky; x.fillRect(0, 0, N, N);
  x.fillStyle = '#ffd36e'; x.beginPath(); x.arc(sunX * N, N * .3, 4, 0, 6.283); x.fill();
  x.fillStyle = '#5a4f8a'; x.beginPath(); x.moveTo(0, N * .62); x.lineTo(N * .25, N * .38); x.lineTo(N * .5, N * .6); x.lineTo(N * .75, N * .42); x.lineTo(N, N * .62); x.lineTo(N, N); x.lineTo(0, N); x.fill();
  const gr = x.createLinearGradient(0, N * .62, 0, N); gr.addColorStop(0, '#3fae8f'); gr.addColorStop(1, '#1f5f5a'); x.fillStyle = gr; x.fillRect(0, N * .62, N, N);
  x.fillStyle = '#ff8fd0'; x.beginPath(); x.arc(bx * N, by * N, 2.6, 0, 6.283); x.fill();
  const d = x.getImageData(0, 0, N, N).data, out = new Float32Array(N * N * 3);
  for (let i = 0; i < N * N; i++) { out[i * 3] = d[i * 4] / 255; out[i * 3 + 1] = d[i * 4 + 1] / 255; out[i * 3 + 2] = d[i * 4 + 2] / 255; }
  return out;
}
const blur = (img, r) => { const out = new Float32Array(img.length); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let c = 0; c < 3; c++) { let s = 0, n = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const xx = L.clamp(x + i, 0, N - 1), yy = L.clamp(y + j, 0, N - 1); s += img[(yy * N + xx) * 3 + c]; n++; } out[(y * N + x) * 3 + c] = s / n; } return out; };
const IMG = scene(), BL = [blur(IMG, 6), blur(IMG, 3), blur(IMG, 1), IMG];
const rng = L.rng(77), NOISE = Float32Array.from({ length: N * N * 3 }, () => rng());
// masked-parallel order: patches the model is "most sure" about first (smooth sky/ground before edges)
const PATCH_VAR = Array.from({ length: NP * NP }, (_, p) => { const px = p % NP, py = Math.floor(p / NP); let m = [0, 0, 0], v = 0; for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) for (let c = 0; c < 3; c++) m[c] += IMG[((py * P + j) * N + px * P + i) * 3 + c] / 16; for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) for (let c = 0; c < 3; c++) v += (IMG[((py * P + j) * N + px * P + i) * 3 + c] - m[c]) ** 2; return v + rng() * .02; });
const MASK_ORDER = PATCH_VAR.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
const ROUNDS = 8, ROUND_OF = (() => { const r = new Array(NP * NP); let k = 0; for (let s = 0; s < ROUNDS; s++) { const upto = Math.round(NP * NP * (1 - Math.cos((s + 1) / ROUNDS * Math.PI / 2))); for (; k < upto; k++) r[MASK_ORDER[k]] = s; } return r; })();

L.chapter('gen-media', {
  learn: ['自回归画图', '扩散画图', '掩码并行', '三种比一比', '视频：多一个时间维度', '整段去噪 vs 一帧接一帧'],
  takeaway: '图片可以一块一块画、从噪声里整体浮现、或者先画最有把握的；视频再多一个时间维度——整段一起去噪最连贯，一帧接一帧最灵活，还能边看边操控。',
  steps: [
    {
      title: '① 自回归：一块一块，从左上画到右下',
      body: `<p>把图切成 8×8 = 64 个小块，像写字一样，<b>从左上角开始一块一块往下画</b>。每画一块，都要看前面已经画好的所有块（上一章的自回归，第 ${Lab.byId.generate.n} 章的“预测下一个词”）。</p>
             <p>右边每一步只多一块。画完要 64 步——真实图片有几千块，就要几千步。</p>`,
      key: '早期的 DALL·E、Parti 就这样画图；今天 GPT-4o 这类“文字和图片用同一个模型”的系统，又让它重新流行起来。',
      ui(el, S) { Lab.ui.button(Lab.ui.row(el), { label: '重新画', primary: true, onClick: () => { S.tm[0] = 0; } }); },
    },
    {
      title: '② 扩散：整张图从噪声里浮现',
      body: `<p>扩散从一张<b>纯噪声</b>开始，每一步整张图一起去掉一点噪声（第 ${Lab.byId.diffusion.n} 章细讲）。</p>
             <p>注意它的顺序：先出现的是<b>大块的颜色和构图</b>（天在上、地在下），然后才是太阳的边缘、小球这些细节。拖动滑块，自己控制去噪进度。</p>`,
      key: '这种“先大后小”的顺序很像画家：先铺大色块，再勾细节。所以扩散特别擅长构图自然的图片。',
      ui(el, S) {
        S.sl1 = Lab.ui.slider(el, { label: '去噪进度', min: 0, max: 1, step: .01, value: 0, fmt: v => `${Math.round(v * 30)} / 30 步`, onInput: v => { S.manual = v; } });
        Lab.ui.button(Lab.ui.row(el), { label: '自动播放', onClick: () => { S.manual = null; S.tm[1] = 0; } });
      },
    },
    {
      title: '③ 掩码并行：先画最有把握的',
      body: `<p>第三种思路：先把整张图<b>都盖住</b>。每一轮，模型同时猜所有被盖住的块，但<b>只留下最有把握的那些</b>，其余继续盖着，下一轮再猜。这叫 ${Lab.term('maskgen')}。</p>
             <p>右边：天空和草地这种平整的地方先被确定，太阳和山的边缘最后才定下来。只要 8 轮。</p>`,
      key: '它介于两者之间：像自回归一样一块一块定，又像扩散一样每一轮整张图一起算。',
      ui(el, S) { Lab.ui.button(Lab.ui.row(el), { label: '重新画', primary: true, onClick: () => { S.tm[2] = 0; } }); },
    },
    {
      title: '三种画法，放在一起看',
      body: `<p>同一张图，三种顺序：自回归按位置走，扩散按“粗细”走，掩码并行按“把握”走。</p>
             <p>步数也差很多：自回归 64 步、扩散约 30 步、掩码并行 8 步。图越大，差距越明显。</p>`,
      key: '今天高质量图像生成以扩散为主；需要和文字深度融合的系统，常用自回归或两者混合。',
      ui(el, S) { Lab.ui.button(Lab.ui.row(el), { label: '同时开始', primary: true, onClick: () => { S.tm[3] = 0; } }); },
    },
    {
      title: '视频：多了一个时间维度',
      body: `<p>视频就是一叠图片。视频模型把它切成${Lab.term('stpatch')}：比如<b>2 帧 × 4×4 像素</b>为一块，每块一个 token。一段几秒的视频，就是几万个这样的 token。</p>
             <p>在那之前，还会先用一个视频 VAE 把画面和时间都压缩一遍（比如时间方向压 4 倍），否则 token 太多算不动。</p>`,
      key: '难点在“时间上连贯”：同一个小球，每一帧都要在合理的位置、保持同样的颜色和形状。',
    },
    {
      title: '视频生成的两条路',
      body: `<p><b>整段一起去噪</b>：所有帧从同一片噪声里一起浮现，每一步都能看到前后所有帧，所以非常连贯。Sora、可灵、Veo 这类模型主要用它。缺点：长度固定，生成时你没法插手。</p>
             <p><b>一帧接一帧</b>：每一帧以前面的帧为条件往下画，可以一直画下去，还能<b>边看边操控</b>——这就是${Lab.term('worldmodel')}。缺点：小误差会一帧帧累积，越往后越“走样”。切到这一种，按下面的方向键试试。</p>`,
      key: '两条路正在合流：先整段生成一小段，再一段接一段往后延长；或者给逐帧模型加“回头修正”的能力。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 'joint', label: '整段一起去噪' }, { value: 'ar', label: '一帧接一帧' }], value: S.vmode, onChange: v => { S.vmode = v; S.vReset(); } });
        const r = Lab.ui.row(el);
        S.btnL = Lab.ui.button(r, { label: '← 向左', onClick: () => { S.dir = -1; } });
        S.btnR = Lab.ui.button(r, { label: '向右 →', onClick: () => { S.dir = 1; } });
        Lab.ui.button(r, { label: '重新开始', onClick: () => S.vReset() });
      },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { tm: [0, 0, 0, 0], manual: null, vmode: 'joint', dir: 1, vis: [1, 0, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const off = document.createElement('canvas'); off.width = off.height = N; const octx = off.getContext('2d'); const idata = octx.createImageData(N, N);
    const blit = (px, x, y, s, alphaMask) => {
      for (let i = 0; i < N * N; i++) { idata.data[i * 4] = px[i * 3] * 255; idata.data[i * 4 + 1] = px[i * 3 + 1] * 255; idata.data[i * 4 + 2] = px[i * 3 + 2] * 255; idata.data[i * 4 + 3] = alphaMask ? alphaMask(i) * 255 : 255; }
      octx.putImageData(idata, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(off, x, y, s, s); ctx.imageSmoothingEnabled = true;
      box(x, y, s, s, 2, null, 'rgba(255,255,255,.15)');
    };
    const tmp = new Float32Array(N * N * 3);
    // diffusion frame at progress u∈[0,1]: coarse-to-fine signal plus shrinking noise
    const diffAt = (u, out = tmp, src = BL, noise = NOISE) => {
      const tt = Math.pow(1 - u, 2.6), lv = Math.min(3, Math.floor(u * 4.2)), f = L.clamp(u * 4.2 - lv, 0, 1), a = src[lv], b = src[Math.min(3, lv + 1)];
      for (let i = 0; i < out.length; i++) { const sig = L.lerp(a[i], b[i], f); out[i] = (1 - tt) * sig + tt * noise[i]; }
      return out;
    };
    const arMask = n => i => { const x = i % N, y = Math.floor(i / N), p = Math.floor(y / P) * NP + Math.floor(x / P); return p < n ? 1 : .07; };
    const mkMask = r => i => { const x = i % N, y = Math.floor(i / N), p = Math.floor(y / P) * NP + Math.floor(x / P); return ROUND_OF[p] < r ? 1 : .07; };
    const gridLines = (x, y, s) => { for (let k = 1; k < NP; k++) { g.line(ctx, x + k * s / NP, y, x + k * s / NP, y + s, 'rgba(0,0,0,.25)', 1); g.line(ctx, x, y + k * s / NP, x + s, y + k * s / NP, 'rgba(0,0,0,.25)', 1); } };

    // video
    const F = 8;
    S.vReset = () => { S.vt = 0; S.ball = .2; S.dir = 1; S.frames = []; S.drift = 0; };
    S.vReset();
    const JOINT = Array.from({ length: F }, (_, f) => scene(.25 + f * .07, .15 + f * .09));
    const JB = JOINT.map(f => [blur(f, 6), blur(f, 3), blur(f, 1), f]);
    const VN = Array.from({ length: F }, (_, f) => { const r = L.rng(100 + f); return Float32Array.from({ length: N * N * 3 }, () => r()); });

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      for (let i = 0; i < 4; i++) S.tm[i] += dt;
      [d0, d1, d2, d3, d4, d5].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['32×32 小图 · 64 块', '扩散 · 先大块后细节（示意）', '掩码并行 · 8 轮', '同一张图，三种顺序', '时空块：2 帧 × 4×4 像素', S.vmode === 'joint' ? '8 帧从同一片噪声里一起去噪（示意）' : '逐帧生成 · 误差会累积（示意）'][api.step] || '';
    };

    const sz = (A, mob, frac = .62) => Math.min(A.h * frac, A.w * (mob ? .7 : .5));

    function d0(A, t, mob) {
      const s = sz(A, mob), x = A.x + (A.w - s) / 2, y = A.y + (A.h - s) / 2 - 10, n = Math.min(64, Math.floor(S.tm[0] * 10));
      blit(IMG, x, y, s, arMask(n)); gridLines(x, y, s);
      if (n < 64) { const px = n % NP, py = Math.floor(n / NP), c = s / NP; box(x + px * c, y + py * c, c, c, 2, null, C.gold, 2); g.glow(ctx, x + (px + .5) * c, y + (py + .5) * c, c, C.gold, .4); }
      T(`第 ${Math.min(64, n + 1)} / 64 步`, x + s / 2, y + s + 22, { align: 'center', size: mob ? 12 : 15, font: 'mono', color: C.gold });
      if (S.tm[0] > 9) S.tm[0] = 0;
    }

    function d1(A, t, mob) {
      const s = sz(A, mob), x = A.x + (A.w - s) / 2, y = A.y + (A.h - s) / 2 - 10;
      const u = S.manual != null ? S.manual : L.clamp(S.tm[1] / 5, 0, 1);
      if (S.manual == null && S.sl1) S.sl1.set(u);
      blit(diffAt(u), x, y, s);
      T(`第 ${Math.round(u * 30)} / 30 步`, x + s / 2, y + s + 22, { align: 'center', size: mob ? 12 : 15, font: 'mono', color: '#7fe7d1' });
      T(u < .35 ? '先出现：大块颜色、上下构图' : u < .75 ? '然后：山的轮廓、太阳' : '最后：边缘和小球这些细节', x + s / 2, y + s + 46, { align: 'center', size: mob ? 11 : 13, color: C.fg2 });
      if (S.manual == null && S.tm[1] > 7) S.tm[1] = 0;
    }

    function d2(A, t, mob) {
      const s = sz(A, mob), x = A.x + (A.w - s) / 2, y = A.y + (A.h - s) / 2 - 10, r = Math.min(ROUNDS, Math.floor(S.tm[2] / .7));
      blit(IMG, x, y, s, mkMask(r)); gridLines(x, y, s);
      const c = s / NP;
      for (let p = 0; p < NP * NP; p++) if (ROUND_OF[p] === r - 1) box(x + (p % NP) * c, y + Math.floor(p / NP) * c, c, c, 2, null, C.violet, 1.6);
      const done = ROUND_OF.filter(v => v < r).length;
      T(`第 ${Math.min(ROUNDS, r)} / ${ROUNDS} 轮 · 已确定 ${done} / 64 块`, x + s / 2, y + s + 22, { align: 'center', size: mob ? 12 : 15, font: 'mono', color: C.violet });
      if (S.tm[2] > ROUNDS * .7 + 2.5) S.tm[2] = 0;
    }

    function d3(A, t, mob) {
      const s = Math.min(A.w / 3.4, A.h * .55), gap = (A.w - s * 3) / 2, y = A.y + (A.h - s) / 2 - 10, tt = S.tm[3], dur = 6;
      const u = L.clamp(tt / dur, 0, 1);
      const xs = [A.x, A.x + s + gap, A.x + 2 * (s + gap)];
      const n = Math.floor(u * 64); blit(IMG, xs[0], y, s, arMask(n)); gridLines(xs[0], y, s);
      blit(diffAt(u), xs[1], y, s);
      const r = Math.floor(u * ROUNDS + 1e-9); blit(IMG, xs[2], y, s, mkMask(r)); gridLines(xs[2], y, s);
      [['自回归', `${n} / 64 步`, C.gold], ['扩散', `${Math.round(u * 30)} / 30 步`, '#7fe7d1'], ['掩码并行', `${r} / 8 轮`, C.violet]].forEach(([a, b, col], i) => {
        T(a, xs[i] + s / 2, y - 16, { align: 'center', size: mob ? 11 : 15, font: 'serif', color: col });
        T(b, xs[i] + s / 2, y + s + 18, { align: 'center', size: mob ? 10 : 12.5, font: 'mono', color: C.fg2 });
      });
      if (tt > dur + 2.5) S.tm[3] = 0;
    }

    function d4(A, t, mob) {
      // a stack of frames, then cut into spacetime cubes
      const fs = Math.min(A.w * (mob ? .3 : .22), A.h * .38), cx = A.x + A.w * (mob ? .3 : .28), cy = A.y + A.h * .45;
      for (let f = F - 1; f >= 0; f--) {
        const ox = f * (mob ? 7 : 12), oy = -f * (mob ? 7 : 12);
        ctx.globalAlpha *= f === 0 ? 1 : .85; blit(JOINT[f], cx - fs / 2 + ox, cy - fs / 2 + oy, fs); ctx.globalAlpha /= f === 0 ? 1 : .85;
      }
      T('8 帧', cx, cy + fs / 2 + 22, { align: 'center', size: mob ? 11 : 13, color: C.fg3 });
      g.arrow(ctx, cx + fs / 2 + (mob ? 64 : 110), cy, cx + fs / 2 + (mob ? 90 : 150), cy, L.rgba(C.fg, .35), 1.4, 7);
      // cubes
      const bx = cx + fs / 2 + (mob ? 96 : 170), cs = Math.min(mob ? 13 : 22, (A.x + A.w - bx) / 9);
      const iso = (i, j, k) => [bx + i * cs + k * cs * .5, cy - 40 + j * cs - k * cs * .5];
      const hot = Math.floor(t * 2) % 32;
      for (let k = 3; k >= 0; k--) for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const [x, y] = iso(i, j, k), id = k * 16 + j * 4 + i, on = id % 32 === hot;
        box(x, y, cs - 2, cs - 2, 3, L.rgba(on ? C.gold : api.A, on ? .6 : .14 + .05 * k), L.rgba(on ? C.gold : api.A, on ? 1 : .4));
      }
      T('每个小立方体 = 2 帧 × 4×4 像素 = 1 个 token', bx, cy + cs * 4 + (mob ? 6 : 10), { size: mob ? 9.5 : 12, color: C.fg2 });
      T('时间 ↗', iso(0, 0, 3)[0], iso(0, 0, 3)[1] - 10, { size: mob ? 9.5 : 11, color: C.fg3 });
    }

    function d5(A, t, mob, dt) {
      S.vt += dt;
      const fs = Math.min((A.w - 20) / (mob ? 4.3 : F + .6), A.h * (mob ? .26 : .36)), gap = mob ? 4 : 8;
      const cols = mob ? 4 : F, rows = Math.ceil(F / cols);
      const x0 = A.x + (A.w - cols * (fs + gap)) / 2, y0 = A.y + (A.h - rows * (fs + gap + 24)) / 2;
      const pos = f => [x0 + (f % cols) * (fs + gap), y0 + Math.floor(f / cols) * (fs + gap + 24)];
      if (S.vmode === 'joint') {
        const u = L.clamp(S.vt / 5, 0, 1);
        for (let f = 0; f < F; f++) {
          const [x, y] = pos(f); blit(diffAt(u, tmp, JB[f], VN[0]), x, y, fs);
          T(`第 ${f + 1} 帧`, x + fs / 2, y + fs + 12, { align: 'center', size: mob ? 9 : 11, color: C.fg3 });
        }
        T(`所有帧一起：第 ${Math.round(u * 30)} / 30 步`, A.x, A.y + 10, { size: mob ? 12 : 15, color: '#7fe7d1' });
        T('同一片噪声、一起去噪 → 小球轨迹连贯、颜色一致', A.x, mob ? y0 + rows * (fs + gap + 24) + 6 : A.y + A.h - 14, { size: mob ? 10.5 : 13, color: C.fg2 });
        if (S.vt > 8) S.vt = 0;
      } else {
        // generate a new frame every 0.7 s, steering the ball with the arrow buttons; error accumulates
        if (S.frames.length === 0 || (S.vt > .7 && S.frames.length < F)) {
          S.vt = 0; S.ball = L.clamp(S.ball + S.dir * .09, .08, .92); S.drift += .045;
          const img = scene(.3 + S.frames.length * .05, S.ball, .82 - S.drift * .6);
          const r = L.rng(300 + S.frames.length), hue = [S.drift * .9, -S.drift * .4, S.drift * .6];
          for (let i = 0; i < img.length; i++) img[i] = L.clamp(img[i] + hue[i % 3] * .5 + (r() - .5) * S.drift * .9, 0, 1);
          S.frames.push(img);
        }
        S.frames.forEach((img, f) => { const [x, y] = pos(f); blit(img, x, y, fs); T(`第 ${f + 1} 帧`, x + fs / 2, y + fs + 12, { align: 'center', size: mob ? 9 : 11, color: C.fg3 }); });
        for (let f = S.frames.length; f < F; f++) { const [x, y] = pos(f); box(x, y, fs, fs, 4, 'rgba(255,255,255,.02)', 'rgba(255,255,255,.08)'); }
        T(`下一帧往${S.dir < 0 ? '左' : '右'}走 · 已生成 ${S.frames.length} / ${F} 帧`, A.x, A.y + 10, { size: mob ? 12 : 15, color: C.gold });
        T(S.frames.length > 4 ? '误差在累积：颜色偏了、画面越来越脏、小球越飘越高' : '每一帧都以前一帧为条件，可以边看边操控', A.x, mob ? y0 + rows * (fs + gap + 24) + 6 : A.y + A.h - 14, { size: mob ? 10.5 : 13, color: S.frames.length > 4 ? C.amber : C.fg2 });
      }
    }

    return S;
  },
});
})();
