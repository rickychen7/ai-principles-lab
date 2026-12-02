/* AI+3D · 贴图怎么生成 — geometry-conditioned multi-view generation, coverage by number of views (computed), seam blending, inpainting, delighting & PBR */
(() => {
const L = window.Lab, C = L.C, g = L.g, M3 = L.m3;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  backproj:  { name: '反投影', def: '把一张从某个角度看到的图片，按相机位置“打”回到 3D 表面上，再写进 UV 贴图对应的像素。', ch: '3d-texture' },
  inpaint3d: { name: '贴图补全', def: '所有视角都看不到的地方（凹陷、底部）在贴图上是空的，需要用生成模型按周围内容补画出来。', ch: '3d-texture' },
  delight:   { name: '去光照', def: '把输入图片里的阴影和高光从颜色里去掉，只留下物体本来的颜色（基础色）。否则换个灯光就穿帮。', ch: '3d-texture' },
});

const VIEWS = [[0, 0, -1], [0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [.7, .4, -.6], [-.7, .4, .6]].map(M3.norm);
const VNAME = ['正面', '背面', '右', '左', '顶', '底', '右前上', '左后上'];
const VCOL = ['#ffb38a', '#9fd8ff', '#b9f27c', '#ff8fd0', '#ffd36e', '#b79bff', '#7fe7d1', '#ff9474'];
const STAGES = [['几何条件', '从网格渲染法线图、位置图'], ['多视图生成', '图像扩散模型按几何画出 6 个角度'], ['反投影到 UV', '每个视角的颜色写回贴图'], ['接缝融合', '多个视角重叠处按角度加权'], ['补洞', '看不到的地方用生成模型补画'], ['超分', '把贴图放大到 2K / 4K'], ['拆成 PBR', '去光照，估计粗糙度、金属度']];

L.chapter('3d-texture', {
  learn: ['贴图流水线', '几个视角才够', '投回 UV 与接缝', '补洞', '去光照与 PBR'],
  takeaway: '主流的 3D 贴图生成，是“用 2D 模型按几何画多张图，再投回 UV”：难点在视角之间颜色一致、看不到的地方怎么补、以及把照片里的光影从颜色里剥离。',
  steps: [
    {
      title: '贴图流水线',
      body: `<p>形状有了，还要上色。主流做法借用强大的 2D 图像模型：先从网格渲染出几何信息（每个像素的法线、位置），让图像扩散模型<b>按这个几何</b>画出多个角度的彩图，再把颜色${Lab.term('backproj')}回 UV 贴图。</p>
             <p>右边是完整的七步。</p>`,
      key: '以几何为条件，是为了让画出来的图和形状严丝合缝对得上——画的花纹恰好落在凸起上，而不是偏到旁边。',
    },
    {
      title: '几个视角才够？',
      body: `<p>每张图只能看到物体的一面。视角越多，覆盖的表面越多；但视角越多，生成越慢，<b>视角之间颜色对不齐</b>的风险也越大。</p>
             <p>拖动滑块，增加视角：网页实时计算球面上被“看得清”的比例（和相机的夹角小于约 70°）。凹进去的地方（比如杯子内壁）就算视角再多也可能被挡住。</p>`,
      key: '常见的折中是 4~6 个视角，再加一步补洞。',
      ui(el, S) { Lab.ui.slider(el, { label: '视角数', min: 1, max: 8, step: 1, value: S.nv, fmt: v => `${v} 个`, onInput: v => { S.nv = v; } }); S.roC = Lab.ui.readouts(el, [['c', '表面覆盖率']]); S.syncC(); },
    },
    {
      title: '投回 UV：接缝要融合',
      body: `<p>同一块表面常被好几个视角同时看到，而每张生成的图片颜色都会有一点点偏差。如果每个位置只取一个视角的颜色，交界处就会出现明显的<b>接缝</b>。</p>
             <p>改进：按“这个视角看它有多正”加权混合——正对着的视角权重大，斜着看的权重小。</p>`,
      key: '这一步决定了贴图看起来是“一体的”还是“拼起来的”。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: '硬拼：只取一个视角' }, { value: 1, label: '按角度加权融合' }], value: S.blend, onChange: v => { S.blend = v; } }); },
    },
    {
      title: '补洞：看不到的地方怎么办',
      body: `<p>所有视角都看不到的地方，贴图上是空的（右边 UV 图上的黑块）。这时用图像生成模型<b>按周围的颜色和花纹补画</b>，这叫${Lab.term('inpaint3d')}。</p>
             <p>也有方法直接在 UV 空间或 3D 空间里生成颜色，从根上避免“看不到”的问题。</p>`,
      key: '补洞的质量很依赖 UV 展开：岛越碎，补出来的接缝越多。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: '补洞前' }, { value: 1, label: '补洞后' }], value: S.fill, onChange: v => { S.fill = v; } }); },
    },
    {
      title: '去光照，再拆成 PBR',
      body: `<p>输入照片里有阴影和高光。如果直接把它们当成颜色画进贴图，换个灯光就会穿帮：高光“粘”在表面上不动。</p>
             <p>所以要${Lab.term('delight')}，只保留物体本来的颜色；再估计粗糙度、金属度，组成上一幕的 PBR 材质。打开对比，看光源移动时两者的区别。</p>`,
      key: '能输出“干净的 PBR 材质”，是专业级 3D 生成和玩具级的重要分界线。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: '光影画进了颜色' }, { value: 1, label: '去光照 + PBR' }], value: S.delit, onChange: v => { S.delit = v; } }); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { nv: 4, blend: 0, fill: 0, delit: 0, vis: [1, 0, 0, 0, 0] };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const SPH = M3.sphere(30, 18);
    const rng = L.rng(6), DIRS = Array.from({ length: 2000 }, () => { const u = rng() * 2 - 1, a = rng() * 6.283, s = Math.sqrt(1 - u * u); return [s * Math.cos(a), u, s * Math.sin(a)]; });
    const coverage = n => DIRS.filter(d => VIEWS.slice(0, n).some(v => M3.dot(d, v) > .34)).length / DIRS.length;
    S.syncC = () => { if (S.roC) S.roC.set('c', `${(coverage(S.nv) * 100).toFixed(1)}%`); };
    const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
    const faceC = f => M3.norm([0, 1, 2].map(k => (SPH.v[f[0]][k] + SPH.v[f[1]][k] + SPH.v[f[2]][k]) / 3));
    const pattern = n => { const s = Math.sin(n[0] * 6) * Math.sin(n[1] * 6) * Math.sin(n[2] * 6); return s > .15 ? [250, 220, 160] : [210, 110, 80]; };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      if (api.step === 1) S.syncC();
      [d0, d1, d2, d3, d4].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['几何条件 → 多视图 → 反投影 → 融合 → 补洞 → 超分 → PBR', `${S.nv} 个视角 · 覆盖率由网页实时计算`, S.blend ? '按角度加权：颜色平滑过渡' : '只取一个视角：交界处有缝', 'UV 贴图', S.delit ? '高光跟着光源走' : '高光“粘”在表面上'][api.step] || '';
    };

    function d0(A, t, mob) {
      const n = STAGES.length, hot = Math.floor(t * .9) % n, rh = Math.min(mob ? 40 : 58, (A.h - 10) / n), w = Math.min(A.w * (mob ? .94 : .62), 440), x = A.x;
      STAGES.forEach(([a, b], i) => {
        const y = A.y + 4 + i * rh, on = i === hot, col = [C.ice, C.violet, C.gold, C.coral, C.rose, api.A, C.mint][i];
        if (on) g.glow(ctx, x + w / 2, y + rh / 2, w * .5, col, .18);
        box(x, y + 3, w, rh - 10, 10, L.rgba(col, on ? .22 : .06), L.rgba(col, on ? .9 : .35), on ? 1.5 : 1);
        T(`${i + 1}  ${a}`, x + 14, y + (rh - 4) / 2, { size: mob ? 11.5 : 14.5, color: C.fg, weight: 500 });
        T(b, x + w - 14, y + (rh - 4) / 2, { align: 'right', size: mob ? 9.5 : 12, color: col });
      });
      if (mob) return;
      const cx = A.x + A.w * .84, cy = A.y + A.h * .45, R = Math.min(A.w * .12, A.h * .2);
      M3.render(ctx, SPH, { cx, cy, s: R, ax: .3, ay: t * .3, mode: 'smooth', col: (i, sh, nn, f) => { const c = pattern(faceC(f)); const k = .25 + .75 * sh; return `rgb(${c[0] * k},${c[1] * k},${c[2] * k})`; } });
    }

    function d1(A, t, mob) {
      const n = S.nv, cx = A.x + A.w * (mob ? .5 : .38), cy = A.y + A.h * .45, R = Math.min(A.w * .5, A.h) * .3, ax = .35, ay = .6 + t * .25;
      M3.render(ctx, SPH, { cx, cy, s: R, ax, ay, mode: 'flat', col: (i, sh, nn, f) => {
        const d = faceC(f); let best = -1, bi = -1; VIEWS.slice(0, n).forEach((v, k) => { const c = M3.dot(d, v); if (c > best) { best = c; bi = k; } });
        const k = .3 + .7 * sh; if (best <= .34) return `rgba(255,70,70,${.25 + .5 * sh})`; const c = hexRgb(VCOL[bi]); return `rgb(${c[0] * k},${c[1] * k},${c[2] * k})`;
      } });
      // camera markers
      VIEWS.slice(0, n).forEach((v, k) => { const p = M3.rot(v.map(x => x * 1.6), ax, ay); if (p[2] > .4) return; g.circle(ctx, cx + p[0] * R, cy - p[1] * R, 7, VCOL[k], '#fff', 1.5); if (!mob) T(VNAME[k], cx + p[0] * R + 10, cy - p[1] * R, { size: 11, color: VCOL[k] }); });
      T(`红色：${n} 个视角都看不清的地方`, A.x + A.w * (mob ? .5 : .38), A.y + A.h - 18, { align: 'center', size: mob ? 11 : 14, color: C.red });
      if (mob) return;
      const bx = A.x + A.w * .72, by = A.y + A.h * .2, bh = A.h * .5;
      for (let k = 1; k <= 8; k++) { const c = coverage(k), x = bx + (k - 1) * 22, h = c * bh; box(x, by + bh - h, 16, h, 3, L.rgba(k === n ? C.gold : C.fg, k === n ? .8 : .2)); T(String(k), x + 8, by + bh + 14, { align: 'center', size: 10.5, font: 'mono', color: C.fg3 }); }
      T('覆盖率 vs 视角数', bx, by - 14, { size: 12, color: C.fg3 });
    }

    function d2(A, t, mob) {
      const cx = A.x + A.w / 2, cy = A.y + A.h * .46, R = Math.min(A.w, A.h) * (mob ? .32 : .34), ax = .3, ay = .25 + .3 * Math.sin(t * .4);
      const tint = [[1.08, .96, .92], [.92, 1, 1.1], [1, 1.1, .9], [1.05, .9, 1.05], [1, 1, 1], [.95, .95, .95]];
      M3.render(ctx, SPH, { cx, cy, s: R, ax, ay, mode: 'smooth', col: (i, sh, nn, f) => {
        const d = faceC(f), base = pattern(d), ws = VIEWS.slice(0, 6).map(v => Math.max(0, M3.dot(d, v)));
        let mul;
        if (S.blend) { const p = ws.map(w => w ** 4), s = p.reduce((a, b) => a + b, 0) || 1; mul = [0, 1, 2].map(c => p.reduce((acc, w, k) => acc + w * tint[k][c], 0) / s); }
        else { const bi = ws.indexOf(Math.max(...ws)); mul = tint[bi]; }
        const k = .3 + .7 * sh; return `rgb(${Math.min(255, base[0] * mul[0] * k)},${Math.min(255, base[1] * mul[1] * k)},${Math.min(255, base[2] * mul[2] * k)})`;
      } });
      T(S.blend ? '颜色差异被平滑地分摊开' : '每个视角颜色略有偏差 → 交界处一道道缝', cx, A.y + A.h - 18, { align: 'center', size: mob ? 11 : 14, color: S.blend ? C.mint : C.amber });
    }

    function d3(A, t, mob) {
      const s = Math.min(A.w * (mob ? .9 : .55), A.h * .75), x = A.x + (A.w - s) / 2, y = A.y + (A.h - s) / 2 - 10, n = 32, c = s / n;
      const k = S.fill ? L.clamp((t % 4) / 2, 0, 1) : 0;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const u = (i + .5) / n, v = (j + .5) / n, th = u * 6.283, ph = v * Math.PI, d = [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)];
        const hole = v > .78 || (Math.hypot(u - .3, v - .45) < .08) || (Math.hypot(u - .75, v - .3) < .06);
        const base = pattern(d);
        if (hole) { const reveal = k > ((i * 7 + j * 3) % 10) / 10; ctx.fillStyle = reveal ? `rgb(${base.map(x => x * .92).join(',')})` : '#0b0d14'; }
        else ctx.fillStyle = `rgb(${base.join(',')})`;
        ctx.fillRect(x + i * c, y + j * c, c + .5, c + .5);
      }
      box(x, y, s, s, 3, null, 'rgba(255,255,255,.3)');
      T(S.fill ? '黑块被按周围的颜色和花纹补上' : '黑块：底部和两处凹陷，没有视角看得到', A.x + A.w / 2, y + s + 22, { align: 'center', size: mob ? 11 : 14, color: S.fill ? C.mint : C.fg2 });
    }

    function d4(A, t, mob) {
      const cx = A.x + A.w / 2, cy = A.y + A.h * .46, R = Math.min(A.w, A.h) * (mob ? .32 : .34);
      const la = t * .7, light = M3.norm([Math.sin(la) * .8, .5, -Math.cos(la) * .6 - .3]), bakedL = M3.norm([-.5, .6, -.6]);
      const H = l => M3.norm([l[0], l[1], l[2] - 1]);
      M3.render(ctx, SPH, { cx, cy, s: R, ax: .2, ay: .3, mode: 'smooth', light, col: (i, sh, n, f) => {
        const base = pattern(faceC(f));
        if (S.delit) { const sp = Math.pow(Math.max(0, M3.dot(n, H(light))), 40) * 1.2; const k = .12 + .85 * sh; return `rgb(${Math.min(255, base[0] * k + 255 * sp)},${Math.min(255, base[1] * k + 255 * sp)},${Math.min(255, base[2] * k + 255 * sp)})`; }
        const bsh = Math.max(0, M3.dot(n, bakedL)), bsp = Math.pow(Math.max(0, M3.dot(n, H(bakedL))), 40) * 1.2, k = .12 + .85 * bsh;
        return `rgb(${Math.min(255, base[0] * k + 255 * bsp)},${Math.min(255, base[1] * k + 255 * bsp)},${Math.min(255, base[2] * k + 255 * bsp)})`;
      } });
      const lx = cx + light[0] * R * 1.5, ly = cy - light[1] * R * 1.5; g.glow(ctx, lx, ly, 24, C.gold, .7); g.circle(ctx, lx, ly, 6, C.gold);
      T(S.delit ? '光源移动，明暗和高光跟着变：对' : '光源在转，可高光和阴影一动不动：穿帮', cx, A.y + A.h - 18, { align: 'center', size: mob ? 11 : 14, color: S.delit ? C.mint : C.red });
    }

    return S;
  },
});
})();
