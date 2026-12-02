/* 原理 · 编码器与解码器 — shapes squeezed to 2 numbers and drawn back; latent map; AE vs VAE holes; U-Net; latent diffusion */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  ae:     { name: '自编码器 AE', def: '编码器把输入压成很少几个数（潜向量），解码器再从这几个数还原。训练目标：还原得越像越好。', ch: 'autoencoder' },
  latent: { name: '潜空间', def: '编码器输出的那几个数组成的空间。空间里的每一个点，都能被解码成一个样本——它是生成的“地图”。', ch: 'autoencoder' },
  vae:    { name: 'VAE 变分自编码器', def: '让编码器输出一团“范围”而不是一个点，并要求这些范围铺满一个标准的圆形区域。这样随便在区域里取一点，都能解码出像样的东西。', ch: 'autoencoder' },
  unet:   { name: 'U-Net', def: '先一路缩小（看全局）、再一路放大（还原细节），同尺寸之间用横向近路连起来。扩散模型的经典去噪网络。', ch: 'autoencoder' },
});

// decoder: a latent point (z1, z2) ∈ [-1,1]² → a shape. z1: circle ↔ square ↔ star, z2: size + colour
const HUE = z2 => Lab.mix('#6fe3f0', '#ff8fd0', (z2 + 1) / 2);
function drawShape(ctx, cx, cy, R, z1, z2, junk = 0, t = 0) {
  const r = R * (.55 + .25 * (z2 + 1) / 2), col = HUE(L.clamp(z2, -1, 1));
  const star = Math.max(0, z1) , sq = 1 - Math.abs(z1);
  ctx.beginPath();
  for (let i = 0; i <= 96; i++) {
    const a = i / 96 * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    const squareR = 1 / Math.max(Math.abs(c), Math.abs(s));
    let rr = L.lerp(1, squareR * .82, sq * .9) * (1 - .38 * star * (.5 + .5 * Math.cos(a * 5)));
    if (junk) rr *= 1 + junk * (.45 * Math.sin(a * 7 + t * 3) + .3 * Math.sin(a * 13 - t * 5));
    const x = cx + c * rr * r, y = cy + s * rr * r;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = Lab.rgba(col.startsWith('rgb(') ? '#ffffff' : col, .2);
  ctx.fillStyle = col.replace('rgb(', 'rgba(').replace(')', `,${junk ? .25 : .55})`);
  ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.stroke(); ctx.lineWidth = 1;
}

// AE latent codes for training shapes: clustered with gaps. VAE: spread over the unit disk.
const rng = L.rng(12);
const AE_PTS = Array.from({ length: 60 }, (_, i) => { const c = [[-.7, -.5], [.55, -.6], [-.2, .65], [.7, .5]][i % 4]; return [c[0] + L.gauss(rng) * .07, c[1] + L.gauss(rng) * .07]; });
const VAE_PTS = Array.from({ length: 60 }, () => { const a = rng() * 6.283, r = Math.sqrt(rng()) * .9; return [Math.cos(a) * r, Math.sin(a) * r]; });

L.chapter('autoencoder', {
  learn: ['压缩再画回来', '潜空间是一张地图', 'VAE：地图没有空洞', 'U-Net', '潜空间扩散'],
  takeaway: '编码器把数据压成几个数，解码器把它画回来；中间那片潜空间，就是生成模型的地图。Stable Diffusion、视频模型都在这样的压缩空间里生成。',
  steps: [
    {
      title: '自编码器：先压缩，再画回来',
      body: `<p>${Lab.term('ae')} 由两半组成：<b>编码器</b>把一张图压成很少几个数，<b>解码器</b>再从这几个数把图画回来。训练目标只有一个：画回来的要和原图一样。</p>
             <p>右边的图形压成了<b>2 个数</b>。为了还原得像，网络必须学会：这 2 个数分别代表什么——这里一个管形状，一个管大小和颜色。</p>`,
      key: '中间那一截窄的地方叫“瓶颈”。它逼着网络只保留最本质的信息，丢掉没用的细节。',
    },
    {
      title: '潜空间：一张“所有可能”的地图',
      body: `<p>那 2 个数可以看成平面上的一个点。所有点组成的平面，就是 ${Lab.term('latent')}。</p>
             <p>在右边的地图上拖动光点（或用下面的滑块）：往右，圆变成方再变成星；往上，变大、变粉。<b>挪到地图上任何一点，解码器都会画出一个新图形</b>——这就是“生成”。</p>`,
      key: '真实的潜空间不止 2 维，常常是几百到几千维，但道理一样：附近的点，解码出来的东西也相像。',
      ui(el, S) {
        S.sl1 = Lab.ui.slider(el, { label: 'z₁ 形状', min: -1, max: 1, step: .01, value: S.z[0], fmt: v => v.toFixed(2), onInput: v => { S.z[0] = v; } });
        S.sl2 = Lab.ui.slider(el, { label: 'z₂ 大小与颜色', min: -1, max: 1, step: .01, value: S.z[1], fmt: v => v.toFixed(2), onInput: v => { S.z[1] = v; } });
      },
    },
    {
      title: 'VAE：让地图上没有空洞',
      body: `<p>普通自编码器只管“还原得像”，训练样本在地图上挤成几堆，中间留着大片<b>空洞</b>。随便取一点，很可能落在空洞里，画出一团乱七八糟的东西。</p>
             <p>${Lab.term('vae')} 多加了一条要求：每个样本占一小片区域，所有区域要铺满中间那个圆。于是在圆里随便取点，都能画出像样的图形。</p>`,
      key: 'VAE 生成很快（解码一次就好），但画出来偏模糊。今天它更常见的角色，是给扩散模型当“压缩器”（最后一步）。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 0, label: '普通 AE' }, { value: 1, label: 'VAE' }], value: S.vae, onChange: v => { S.vae = v; } });
        Lab.ui.button(Lab.ui.row(el), { label: '在圆里随机取一个点', primary: true, onClick: () => S.sample() });
      },
    },
    {
      title: 'U-Net：一边压缩，一边留近路',
      body: `<p>有些任务要求输出和输入<b>一样大</b>：给每个像素分类、给每个像素去噪。只靠瓶颈，细节就丢了。</p>
             <p>${Lab.term('unet')} 的办法：左边一路缩小，看清整体；右边一路放大，还原细节；同样大小的层之间连一条<b>横向近路</b>，把细节直接送过去。画出来像字母 U。</p>`,
      key: 'Stable Diffusion 1.5 / SDXL 的去噪网络就是 U-Net。更新的模型（SD3、视频模型）把它换成了上一章的 DiT。',
    },
    {
      title: '潜空间扩散：先压缩，再生成',
      body: `<p>直接在像素上生成很贵：一张 512×512 的彩图有 78 万个数。Stable Diffusion 的做法是先用 VAE 把图压成 64×64×4（约 1.6 万个数，小 48 倍），<b>扩散在这个小空间里进行</b>，最后再用 VAE 的解码器画回像素。</p>
             <p>视频模型同理：VAE 连时间一起压，几十帧压成几帧的“潜视频”。</p>`,
      key: '编码器-解码器是今天生成模型的“底座”：负责压缩和还原，真正的生成交给下一章的方法。',
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { z: [.2, -.2], vae: 0, smp: null, smpT: 0, vis: [1, 0, 0, 0, 0], d: {}, drag: false, map: null };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    S.sample = () => { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * .9; S.smp = [Math.cos(a) * r, Math.sin(a) * r]; S.smpT = 0; };
    S.sample();

    // dragging on the latent map (step 2)
    const pick = e => { if (api.step !== 1 || !S.map) return false; const r = api.el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, M = S.map; if (x < M.x || x > M.x + M.s || y < M.y || y > M.y + M.s) return false; S.z = [L.clamp((x - M.x) / M.s * 2 - 1, -1, 1), L.clamp(1 - (y - M.y) / M.s * 2, -1, 1)]; S.sl1 && S.sl1.set(S.z[0]); S.sl2 && S.sl2.set(S.z[1]); return true; };
    const onDown = e => { if (pick(e)) S.drag = true; }, onMove = e => { if (S.drag) pick(e); }, onUp = () => { S.drag = false; };
    api.el.addEventListener('pointerdown', onDown); addEventListener('pointermove', onMove); addEventListener('pointerup', onUp);
    S.destroy = () => { api.el.removeEventListener('pointerdown', onDown); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3, d4].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['编码器 → 2 个数 → 解码器（示意）', '2 维潜空间 · 可以拖动光点', S.vae ? 'VAE：训练样本铺满圆形区域' : '普通 AE：训练样本挤成几堆', 'U-Net', 'Stable Diffusion 的潜空间'][api.step] || '';
    };

    function d0(A, t, mob) {
      const cy = A.y + A.h * (mob ? .3 : .45), R = Math.min(A.h * .18, mob ? 40 : 70);
      const z = [Math.sin(t * .5) * .9, Math.cos(t * .37) * .8];
      const xs = mob ? [A.x + R, A.x + A.w * .5, A.x + A.w - R] : [A.x + R + 10, A.x + A.w * .5, A.x + A.w - R - 10];
      drawShape(ctx, xs[0], cy, R, z[0], z[1]);
      drawShape(ctx, xs[2], cy, R, z[0] * .96, z[1] * .96);
      // encoder / decoder trapezoids
      const ew = (xs[1] - xs[0]) - R * 2 - 30, ex = xs[0] + R + 15;
      const trap = (x, w, narrowRight, col, label) => { ctx.beginPath(); const h1 = R * 2, h2 = R * .5; if (narrowRight) { ctx.moveTo(x, cy - h1 / 2); ctx.lineTo(x + w, cy - h2 / 2); ctx.lineTo(x + w, cy + h2 / 2); ctx.lineTo(x, cy + h1 / 2); } else { ctx.moveTo(x, cy - h2 / 2); ctx.lineTo(x + w, cy - h1 / 2); ctx.lineTo(x + w, cy + h1 / 2); ctx.lineTo(x, cy + h2 / 2); } ctx.closePath(); ctx.fillStyle = L.rgba(col, .1); ctx.fill(); ctx.strokeStyle = L.rgba(col, .6); ctx.stroke(); T(label, x + w / 2, cy + R + 20, { align: 'center', size: mob ? 10.5 : 13, color: col }); };
      trap(ex, ew, true, api.A, '编码器'); trap(xs[1] + 30, ew, false, C.gold, '解码器');
      box(xs[1] - 26, cy - 22, 52, 44, 10, 'rgba(12,15,26,.95)', L.rgba(C.fg, .6));
      T(z[0].toFixed(2), xs[1], cy - 9, { align: 'center', size: mob ? 10 : 12, font: 'mono', color: C.fg }); T(z[1].toFixed(2), xs[1], cy + 9, { align: 'center', size: mob ? 10 : 12, font: 'mono', color: C.fg });
      T('2 个数', xs[1], cy - 36, { align: 'center', size: mob ? 10.5 : 12, color: C.fg2 });
      T('原图 · 784 个像素', xs[0], cy - R - 18, { align: 'center', size: mob ? 9.5 : 12, color: C.fg3 }); T('还原 · 784 个像素', xs[2], cy - R - 18, { align: 'center', size: mob ? 9.5 : 12, color: C.fg3 });
      const ph = (t * .8) % 1; g.circle(ctx, L.lerp(ex, xs[2] - R, ph), cy, 3, C.fg);
    }

    function d1(A, t, mob) {
      const s = Math.min(A.h * .8, mob ? A.w * .55 : A.w * .5), mx = A.x, my = A.y + (A.h - s) / 2;
      S.map = { x: mx, y: my, s };
      box(mx, my, s, s, 12, 'rgba(255,255,255,.02)', 'rgba(255,255,255,.12)');
      const n = 6, c = s / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) drawShape(ctx, mx + (i + .5) * c, my + (j + .5) * c, c * .42, (i + .5) / n * 2 - 1, 1 - (j + .5) / n * 2);
      const px = mx + (S.z[0] + 1) / 2 * s, py = my + (1 - S.z[1]) / 2 * s;
      g.glow(ctx, px, py, 26, C.fg, .6); g.circle(ctx, px, py, 6, C.fg, C.gold, 2);
      T('z₁ →', mx + s, my + s + 16, { align: 'right', size: 11, color: C.fg3 }); T('z₂ ↑', mx - 4, my - 10, { size: 11, color: C.fg3 });
      const bx = mx + s + (mob ? 20 : 60), bw = A.x + A.w - bx, R = Math.min(bw * .4, s * .35);
      drawShape(ctx, bx + bw / 2, A.y + A.h / 2, R, S.z[0], S.z[1]);
      T(`解码 (${S.z[0].toFixed(2)}, ${S.z[1].toFixed(2)})`, bx + bw / 2, A.y + A.h / 2 + R + 26, { align: 'center', size: mob ? 10.5 : 13, font: 'mono', color: C.fg2 });
    }

    function d2(A, t, mob, dt) {
      S.smpT += dt;
      const s = Math.min(A.h * .8, mob ? A.w * .55 : A.w * .5), mx = A.x, my = A.y + (A.h - s) / 2, X = v => mx + (v + 1) / 2 * s, Y = v => my + (1 - v) / 2 * s;
      box(mx, my, s, s, 12, 'rgba(255,255,255,.02)', 'rgba(255,255,255,.12)');
      ctx.beginPath(); ctx.arc(X(0), Y(0), s * .45, 0, 6.283); ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.setLineDash([4, 4]); ctx.stroke(); ctx.setLineDash([]);
      const pts = S.vae ? VAE_PTS : AE_PTS;
      pts.forEach(([a, b]) => { if (S.vae) g.circle(ctx, X(a), Y(b), s * .06, L.rgba(api.A, .06)); g.circle(ctx, X(a), Y(b), 2.5, L.rgba(api.A, .8)); });
      // nearest training code decides whether the sample lands in a hole
      const z = S.smp, near = Math.min(...pts.map(([a, b]) => Math.hypot(a - z[0], b - z[1]))), hole = !S.vae && near > .25;
      const k = Math.min(1, S.smpT * 2);
      g.glow(ctx, X(z[0]), Y(z[1]), 22, hole ? C.red : C.gold, .6 * k); g.circle(ctx, X(z[0]), Y(z[1]), 5, hole ? C.red : C.gold);
      const bx = mx + s + (mob ? 20 : 60), bw = A.x + A.w - bx, R = Math.min(bw * .4, s * .35);
      ctx.save(); ctx.globalAlpha *= k; drawShape(ctx, bx + bw / 2, A.y + A.h / 2, R, z[0], z[1], hole ? 1 : 0, t); ctx.restore();
      T(hole ? '落在空洞里：画出来一团乱' : '落在有数据的地方：像样的图形', bx + bw / 2, A.y + A.h / 2 + R + 26, { align: 'center', size: mob ? 11 : 14, color: hole ? C.red : C.mint });
    }

    function d3(A, t, mob) {
      const lv = [64, 32, 16, 8], n = lv.length, colW = A.w / (n * 2 + 1), top = A.y + 20, H = A.h - 70;
      const pos = (side, i) => { const x = side === 'L' ? A.x + colW * (i + .5) : A.x + A.w - colW * (i + .5); const y = top + i * H / (n - 1) * .8; return [x, y]; };
      const flow = (t * .5) % 1;
      for (let i = 0; i < n; i++) {
        ['L', 'R'].forEach(side => {
          const [x, y] = pos(side, i), h = Math.max(14, lv[i] / 64 * (mob ? 70 : 120)), w = (mob ? 10 : 16) + i * (mob ? 5 : 9);
          box(x - w / 2, y, w, h, 4, L.rgba(side === 'L' ? api.A : C.gold, .2), L.rgba(side === 'L' ? api.A : C.gold, .7));
          if (!mob) T(`${lv[i]}×${lv[i]}`, x, y + h + 12, { align: 'center', size: 10.5, font: 'mono', color: C.fg3 });
        });
        if (i < n - 1) {
          const [a, b] = pos('L', i), [c2, d2] = pos('L', i + 1); g.arrow(ctx, a, b + Math.max(14, lv[i] / 64 * (mob ? 70 : 120)) + (mob ? 4 : 18), c2, d2 - 4, L.rgba(api.A, .5), 1.2, 6);
          const [e, f] = pos('R', i + 1), [g2, h2] = pos('R', i); g.arrow(ctx, e, f - 4, g2, h2 + Math.max(14, lv[i] / 64 * (mob ? 70 : 120)) + (mob ? 4 : 18), L.rgba(C.gold, .5), 1.2, 6);
        }
        // skip connection
        const [lx, ly] = pos('L', i), [rx] = pos('R', i), yy = ly + 10;
        g.line(ctx, lx + 14 + i * 5, yy, rx - 14 - i * 5, yy, L.rgba(C.mint, .45), 1.4, [5, 4]);
        const p = (flow + i * .25) % 1; g.circle(ctx, L.lerp(lx + 14, rx - 14, p), yy, 3, C.mint);
      }
      T('← 一路缩小：看清整体', A.x, A.y + A.h - 22, { size: mob ? 10.5 : 13, color: api.A });
      T('一路放大：还原细节 →', A.x + A.w, A.y + A.h - 22, { align: 'right', size: mob ? 10.5 : 13, color: C.gold });
      T('横向近路：把细节直接送过去', A.x + A.w / 2, top - 6, { align: 'center', size: mob ? 10.5 : 13, color: C.mint });
    }

    function d4(A, t, mob) {
      const cy = A.y + A.h * .42, big = Math.min(A.h * .5, mob ? 110 : 200), small = big / 4;
      const x1 = A.x + (mob ? 4 : A.w * .04), x2 = A.x + A.w * .45, x3 = A.x + A.w - big - (mob ? 4 : A.w * .04);
      // pixel image
      const img = (x, y, s, noise) => { const n = 16, c = s / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const sky = j < 9, sun = Math.hypot(i - 11, j - 4) < 2.5, base = sun ? C.gold : sky ? Lab.mix('#9fbaff', '#ff8fa3', j / 9) : Lab.mix('#8ff0b8', '#6fe3f0', i / 16); ctx.fillStyle = base; ctx.globalAlpha *= noise ? .3 + .7 * (.5 + .5 * Math.sin(i * 7.1 + j * 3.3 + t * 4)) : 1; ctx.fillRect(x + i * c, y + j * c, c - .5, c - .5); ctx.globalAlpha = noise ? ctx.globalAlpha / (.3 + .7 * (.5 + .5 * Math.sin(i * 7.1 + j * 3.3 + t * 4))) : ctx.globalAlpha; } };
      img(x1, cy - big / 2, big, false);
      T('512×512×3', x1 + big / 2, cy + big / 2 + 16, { align: 'center', size: mob ? 10 : 12, font: 'mono', color: C.fg2 }); T('78.6 万个数', x1 + big / 2, cy + big / 2 + 32, { align: 'center', size: mob ? 10 : 11.5, color: C.fg3 });
      const lx = x2 - small / 2 + (mob ? 0 : small);
      for (let k = 3; k >= 0; k--) box(lx + k * 4, cy - small / 2 - k * 4, small, small, 3, L.rgba([C.ice, api.A, C.gold, C.violet][k], .35), L.rgba([C.ice, api.A, C.gold, C.violet][k], .8));
      T('64×64×4', lx + small / 2, cy + big / 2 + 16, { align: 'center', size: mob ? 10 : 12, font: 'mono', color: C.fg2 }); T('1.6 万个数 · 扩散在这里做', lx + small / 2, cy + big / 2 + 32, { align: 'center', size: mob ? 9.5 : 11.5, color: api.A });
      g.arrow(ctx, x1 + big + 8, cy, lx - 8, cy, L.rgba(api.A, .6), 1.4, 7); T('VAE 编码', (x1 + big + lx) / 2, cy - 14, { align: 'center', size: mob ? 9.5 : 11.5, color: api.A });
      g.arrow(ctx, lx + small + 20, cy, x3 - 8, cy, L.rgba(C.gold, .6), 1.4, 7); T('VAE 解码', (lx + small + x3) / 2 + 6, cy - 14, { align: 'center', size: mob ? 9.5 : 11.5, color: C.gold });
      img(x3, cy - big / 2, big, false);
      T('小 48 倍：训练和生成都快得多', A.x + A.w / 2, A.y + A.h - 18, { align: 'center', size: mob ? 11 : 14, color: C.fg2 });
    }

    return S;
  },
});
})();
