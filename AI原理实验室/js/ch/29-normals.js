/* 图形 · 法线与光照 — face normals, Lambert, smooth shading, Blinn-Phong highlight, flipped normals */
(() => {
const L = window.Lab, C = L.C, g = L.g, M3 = L.m3;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  normal:  { name: '法线', def: '垂直于表面、指向外面的单位向量。它告诉渲染器“这个面朝哪边”，光照、背面剔除都靠它。', ch: 'normals' },
  lambert: { name: 'Lambert 漫反射', def: '亮度 = 法线和光线方向的点积（小于 0 取 0）。正对光最亮，侧着变暗，背着光全黑。', ch: 'normals' },
  specular:{ name: '高光', def: '光滑表面上的一个亮点，位置跟着视线变。Blinn-Phong 用“法线和半程向量的点积的 n 次方”来近似。', ch: 'normals' },
});

const rad = d => d * Math.PI / 180;

L.chapter('normals', {
  learn: ['法线', '一个点积就是一盏灯', '平滑着色', '高光', '法线翻了'],
  takeaway: '光照的核心只有一个点积：法线 · 光的方向。法线算错了，模型就会发黑、发花。',
  steps: [
    {
      title: '法线：每个面朝哪边',
      body: `<p>每个三角形都有一个“朝向”：垂直于它、指向外面的箭头，叫 ${Lab.term('normal')}。</p>
             <p>算法很简单：用三角形的两条边做一次叉乘，再缩放成长度 1。右边每根小刺就是一个面的法线。</p>
             ${Lab.formula('\\vec n = \\frac{(B-A)\\times(C-A)}{\\lVert (B-A)\\times(C-A)\\rVert}')}`,
      key: '三个顶点的顺序（顺时针还是逆时针）决定了法线朝外还是朝里——这就是“绕序”。',
    },
    {
      title: '一个点积，就是一盏灯',
      body: `<p>一个面有多亮？看它的法线和光线方向有多“对齐”——就是第 ${Lab.byId.matrix.n} 章的点积。这叫 ${Lab.term('lambert')}：</p>
             ${Lab.formula('\\text{亮度} = \\max(0,\\ \\vec n\\cdot\\vec l)')}
             <p>拖动滑块转动光源：正对光的面最亮，侧面变暗，背光面全黑。</p>`,
      key: '几十年来，游戏里绝大多数的光照，底层都是这个点积。',
      ui(el, S) { Lab.ui.slider(el, { label: '光源方向', min: -180, max: 180, step: 1, value: S.la, fmt: v => `${v}°`, onInput: v => { S.la = v; } }); },
    },
    {
      title: '平滑着色：顶点法线取平均',
      body: `<p>每个面只用一个法线，球看起来是一块块的（<b>平直着色</b>）。改进办法：给每个<b>顶点</b>算一个法线——周围几个面法线的平均值，再在面内平滑过渡（<b>平滑着色</b>）。</p>
             <p>同样的面数，看起来圆润多了。</p>`,
      key: '同一个模型，“看起来多光滑”很大程度取决于法线，而不只是面数。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 'flat', label: '平直着色' }, { value: 'smooth', label: '平滑着色' }], value: S.shade, onChange: v => { S.shade = v; } }); },
    },
    {
      title: '高光：光滑的表面会反光',
      body: `<p>塑料、瓷器、金属上会有一个亮点，而且它的位置跟着你的视线走。这叫 ${Lab.term('specular')}。</p>
             <p>Blinn-Phong 模型：取光线和视线的“中间方向”，和法线做点积，再取 n 次方。n 越大，亮点越小越尖——表面越光滑。</p>
             ${Lab.formula('\\text{高光} = \\max(0,\\ \\vec n\\cdot\\vec h)^{\\,n}')}`,
      key: '漫反射 + 高光，就是经典光照模型。下一章的 PBR 是它的“物理正确”升级版。',
      ui(el, S) { Lab.ui.slider(el, { label: '光滑程度 n', min: 1, max: 200, step: 1, value: S.shin, fmt: v => String(v), onInput: v => { S.shin = v; } }); },
    },
    {
      title: '法线翻了，会怎样',
      body: `<p>如果某些三角形的顶点顺序反了，它的法线就朝向里面：渲染器以为它是背面，要么直接不画（出现破洞），要么算出全黑。</p>
             <p>这是 3D 模型最常见的毛病之一，AI 生成或扫描得到的模型尤其容易出现。</p>`,
      key: '修复方法：统一绕序，让相邻三角形的法线朝向一致（建模软件里叫“重新计算法线”）。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: '正常' }, { value: 1, label: '翻转一部分面' }], value: S.flip, onChange: v => { S.flip = v; } }); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { la: -40, shade: 'flat', shin: 40, flip: 0, vis: [1, 0, 0, 0, 0] };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const LOW = M3.sphere(12, 8), HI = M3.sphere(28, 18);
    const FL = M3.sphere(14, 9); const flipped = new Set(); FL.f.forEach((f, i) => { if ((i * 7) % 5 === 0) flipped.add(i); });
    const FLIPPED = { v: FL.v, f: FL.f.map((f, i) => flipped.has(i) ? [f[0], f[2], f[1]] : f) };
    const lightV = deg => M3.norm([Math.sin(rad(deg)) * .9, .45, -Math.cos(rad(deg)) * .9]);
    const base = [210, 140, 110];

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3, d4].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['面法线', 'Lambert：max(0, n·l)', S.shade === 'flat' ? '平直着色：每个面一个法线' : '平滑着色：顶点法线取平均', 'Blinn-Phong 高光', S.flip ? '部分面的法线朝里' : '法线全部朝外'][api.step] || '';
    };
    const V = (A, mob) => ({ cx: A.x + A.w / 2, cy: A.y + A.h * .46, s: Math.min(A.w, A.h) * (mob ? .32 : .34) });
    const rgb = (c, k) => `rgb(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)})`;

    function d0(A, t, mob) {
      const v = V(A, mob), ay = t * .4, ax = .3;
      M3.render(ctx, LOW, { ...v, ax, ay, mode: 'flat', light: [-.4, .6, -.7], col: (i, sh) => rgb(base, .2 + .7 * sh), edges: 'rgba(5,6,11,.5)' });
      LOW.f.forEach(f => {
        const c = [0, 1, 2].map(k => (LOW.v[f[0]][k] + LOW.v[f[1]][k] + LOW.v[f[2]][k]) / 3), n = M3.faceN(LOW, f);
        const p = M3.rot(c, ax, ay), q = M3.rot([c[0] + n[0] * .3, c[1] + n[1] * .3, c[2] + n[2] * .3], ax, ay);
        if (p[2] > .05) return;
        g.line(ctx, v.cx + p[0] * v.s, v.cy - p[1] * v.s, v.cx + q[0] * v.s, v.cy - q[1] * v.s, L.rgba(C.gold, .85), 1.2);
      });
    }
    function d1(A, t, mob) {
      const v = V(A, mob), l = lightV(S.la);
      M3.render(ctx, HI, { ...v, ax: .2, ay: .4, mode: 'smooth', light: l, col: (i, sh) => rgb(base, .06 + .94 * sh) });
      // light gizmo
      const lx = v.cx + l[0] * v.s * 1.55, ly = v.cy - l[1] * v.s * 1.55;
      g.glow(ctx, lx, ly, 30, C.gold, .8); g.circle(ctx, lx, ly, 7, C.gold);
      g.arrow(ctx, lx, ly, L.lerp(lx, v.cx, .45), L.lerp(ly, v.cy, .45), L.rgba(C.gold, .6), 1.4, 8);
      T('光', lx, ly - 18, { align: 'center', size: 12, color: C.gold });
    }
    function d2(A, t, mob) {
      const v = V(A, mob);
      M3.render(ctx, LOW, { ...v, ax: .3, ay: t * .3, mode: S.shade, light: [-.4, .6, -.7], col: (i, sh) => rgb(base, .08 + .92 * sh), edges: S.shade === 'flat' ? 'rgba(5,6,11,.25)' : null });
      T(`同样是 ${LOW.f.length} 个三角形`, A.x + A.w / 2, A.y + A.h - 20, { align: 'center', size: mob ? 12 : 15, color: C.fg2 });
    }
    function d3(A, t, mob) {
      const v = V(A, mob), l = lightV(-40 + 50 * Math.sin(t * .6)), H = M3.norm([l[0], l[1], l[2] - 1]);
      M3.render(ctx, HI, { ...v, ax: .2, ay: .4, mode: 'smooth', light: l, col: (i, sh, n) => { const sp = Math.pow(Math.max(0, M3.dot(n, H)), S.shin) * (S.shin > 2 ? 1 : .3); const k = .06 + .8 * sh; return `rgb(${Math.min(255, base[0] * k + 255 * sp)},${Math.min(255, base[1] * k + 255 * sp)},${Math.min(255, base[2] * k + 255 * sp)})`; } });
      T(S.shin < 10 ? '像粗陶：几乎没有亮点' : S.shin < 60 ? '像塑料：一块柔和的亮点' : '像抛光的瓷：小而尖的亮点', A.x + A.w / 2, A.y + A.h - 20, { align: 'center', size: mob ? 12 : 15, color: C.fg2 });
    }
    function d4(A, t, mob) {
      const v = V(A, mob), mesh = S.flip ? FLIPPED : FL;
      M3.render(ctx, mesh, { ...v, ax: .3, ay: t * .35, mode: 'flat', light: [-.4, .6, -.7], col: (i, sh) => S.flip && flipped.has(i) ? 'rgba(255,90,90,.25)' : rgb(base, .12 + .85 * sh), edges: 'rgba(5,6,11,.4)' });
      T(S.flip ? '翻掉的面被当成背面剔除了：看起来像一个个破洞' : '所有法线朝外：完整', A.x + A.w / 2, A.y + A.h - 20, { align: 'center', size: mob ? 12 : 15, color: S.flip ? C.red : C.mint });
    }

    return S;
  },
});
})();
