/* 图形 · 贴图与 PBR — one sphere: base colour, roughness, metallic, normal map, material presets */
(() => {
const L = window.Lab, C = L.C, g = L.g, M3 = L.m3;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  pbr:       { name: 'PBR 基于物理的渲染', def: '用几张贴图描述材质的物理属性（颜色、粗糙度、金属度、凹凸），在任何光照下都能算出可信的样子。游戏和电影的标准做法。', ch: 'pbr' },
  roughness: { name: '粗糙度', def: '表面微观上有多“毛”。越粗糙，反光越散、高光越大越暗；越光滑，高光越小越亮，像镜子。', ch: 'pbr' },
  metallic:  { name: '金属度', def: '是不是金属。非金属的高光是白色、本身颜色来自漫反射；金属几乎没有漫反射，高光带着自身颜色（金子反出金色的光）。', ch: 'pbr' },
  normalmap: { name: '法线贴图', def: '一张存“法线怎么偏”的图片（通常是蓝紫色）。不增加任何三角形，却让表面在光照下显出凹凸细节。', ch: 'pbr' },
});

const PRESETS = [
  { n: '陶瓷', base: [235, 228, 215], r: .15, m: 0 }, { n: '橡胶', base: [60, 62, 70], r: .9, m: 0 },
  { n: '塑料', base: [230, 90, 80], r: .45, m: 0 }, { n: '黄金', base: [255, 200, 90], r: .25, m: 1 },
  { n: '旧铜', base: [190, 120, 80], r: .6, m: .85 }, { n: '石膏', base: [215, 215, 210], r: 1, m: 0 },
];

L.chapter('pbr', {
  learn: ['几张贴图一起决定材质', '粗糙度', '金属度', '法线贴图', '材质预设'],
  takeaway: 'PBR 材质 = 基础色 + 粗糙度 + 金属度 + 法线贴图。同一个形状，换几张图，就是陶瓷、橡胶或黄金。',
  steps: [
    {
      title: '一张颜色图不够：PBR 的几张图',
      body: `<p>只有颜色的贴图，在不同光线下会显得假。现在的标准做法 ${Lab.term('pbr')}，用<b>几张贴图</b>一起描述材质：</p>
             <p><b>基础色</b>（本身什么颜色）、<b>粗糙度</b>（多光滑）、<b>金属度</b>（是不是金属）、<b>法线贴图</b>（表面的细小凹凸）。它们共用同一套 UV。</p>`,
      key: 'PBR 的好处是“换光不穿帮”：同一套贴图放进白天、夜晚、室内，看起来都对。',
    },
    {
      title: '粗糙度：高光是集中还是散开',
      body: `<p>${Lab.term('roughness')} 描述表面在显微镜下有多“毛”。光滑的表面把光整齐地反射出去，高光又小又亮；粗糙的表面把光散向各个方向，高光变得又大又淡。</p>`,
      key: '粗糙度是让材质“像”的最重要的一张图：磨砂、亚光、半亮、镜面，全靠它。',
      ui(el, S) { S.slR = Lab.ui.slider(el, { label: '粗糙度', min: 0, max: 1, step: .01, value: S.r, fmt: v => v.toFixed(2), onInput: v => { S.r = v; } }); },
    },
    {
      title: '金属度：金子会反出金色的光',
      body: `<p>${Lab.term('metallic')} 决定光怎么“分账”：非金属（塑料、木头）的颜色来自漫反射，高光是白的；金属几乎没有漫反射，<b>高光本身就带颜色</b>。</p>
             <p>把金属度拉到 1，同样的橙色就从“橙色塑料”变成了“铜”。</p>`,
      key: '现实中材质几乎只有两种：金属度 0 或 1。中间值通常用来表示“生锈的金属”这种混合。',
      ui(el, S) { S.slM = Lab.ui.slider(el, { label: '金属度', min: 0, max: 1, step: .01, value: S.m, fmt: v => v.toFixed(2), onInput: v => { S.m = v; } }); },
    },
    {
      title: '法线贴图：不加面，也有凹凸',
      body: `<p>想要表面有细小的纹路、凹坑、划痕，最直接的办法是加更多三角形——但那太贵了。${Lab.term('normalmap')} 换了个思路：<b>形状不变，只偷偷改每个像素的法线</b>。</p>
             <p>光照只看法线，所以表面在光下就“显得”凹凸不平。三角形数量完全没变。</p>`,
      key: '游戏里人物的皮肤毛孔、盔甲花纹，大多是法线贴图“画”出来的。AI 生成的模型也常常输出法线贴图来补细节。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: '没有法线贴图' }, { value: 1, label: '加上法线贴图' }], value: S.nm, onChange: v => { S.nm = v; } }); },
    },
    {
      title: '换几种材质看看',
      body: `<p>形状完全一样的一个球，只改基础色、粗糙度、金属度这三个数，就是完全不同的东西。</p>
             <p>这也是 AI 生成 3D 时要做的事：不只画出“颜色”，还要猜出每个地方是什么材质。</p>`,
      key: '常见的难题：照片里的光影被当成了颜色画进基础色，换个光就穿帮。下一幕「AI + 3D 生成」会讲 AI 怎么“去光照”。',
      ui(el, S) { Lab.ui.chips(el, { options: PRESETS.map((p, i) => ({ value: i, label: p.n })), value: S.pre, onChange: v => { S.pre = v; } }); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { r: .4, m: 0, nm: 1, pre: 3, vis: [1, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 6) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));
    const SPH = M3.sphere(40, 26);
    const bump = (f, i) => { const c = [0, 1, 2].map(k => (SPH.v[f[0]][k] + SPH.v[f[1]][k] + SPH.v[f[2]][k]) / 3); const h = Math.sin(c[0] * 14) * Math.sin(c[1] * 14) * Math.sin(c[2] * 14); return [Math.cos(c[1] * 30 + c[0] * 9) * .35 * h, Math.sin(c[2] * 26) * .35 * h, 0]; };

    // simple PBR-ish shading: Lambert diffuse × (1−metal) + normalised Blinn-Phong specular tinted by F0
    const shadeFn = (base, r, m, nmOn, light) => {
      const H = M3.norm([light[0], light[1], light[2] - 1]), n_exp = Math.max(1, 2 / Math.pow(Math.max(.05, r), 3) - 2), norm = (n_exp + 2) / 8;
      const F0 = [0, 1, 2].map(k => L.lerp(.04 * 255, base[k], m));
      return (i, sh, n, f) => {
        let nn = n; if (nmOn) { const b = bump(f, i); nn = M3.norm([n[0] + b[0], n[1] + b[1], n[2] + b[2]]); }
        const diff = Math.max(0, M3.dot(nn, light)), spec = Math.min(4, Math.pow(Math.max(0, M3.dot(nn, H)), n_exp) * norm) * diff;
        const env = (.3 + .45 * (1 - r)) * (.55 + .45 * nn[1]) + .35 * Math.pow(1 - Math.abs(nn[2]), 2);   // a soft sky + rim reflection, so metals are not black
        return 'rgb(' + [0, 1, 2].map(k => Math.round(Math.min(255, base[k] * (1 - m) * (.06 + .9 * diff) + F0[k] * (spec * .9 + env)))).join(',') + ')';
      };
    };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d1, d3, d4].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt, i); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['PBR 材质', `粗糙度 ${S.r.toFixed(2)}`, `金属度 ${S.m.toFixed(2)}`, S.nm ? '三角形数量没变，只改了法线' : '光滑的球', PRESETS[S.pre].n][api.step] || '';
    };
    const light = t => M3.norm([-.5 + .35 * Math.sin(t * .5), .55, -.7]);
    const sphere = (A, mob, frac, shade, t) => M3.render(ctx, SPH, { cx: A.x + A.w * frac, cy: A.y + A.h * .45, s: Math.min(A.w * .5, A.h) * (mob ? .3 : .32), ax: .25, ay: t * .2, mode: 'smooth', sub: 2, light: light(t), col: shade });

    function d0(A, t, mob) {
      sphere(A, mob, mob ? .5 : .3, shadeFn([230, 120, 80], .35, 0, true, light(t)), t);
      if (mob) return;
      const s = Math.min(A.w * .16, A.h * .26), x0 = A.x + A.w * .58, y0 = A.y + A.h * .1;
      const maps = [['基础色', (u, v) => `rgb(${230 - 40 * ((u * 6 | 0) + (v * 6 | 0)) % 2},120,80)`], ['法线贴图', (u, v) => `rgb(${128 + 60 * Math.sin(u * 30)},${128 + 60 * Math.sin(v * 30)},230)`], ['粗糙度', (u, v) => { const k = 60 + 160 * v; return `rgb(${k},${k},${k})`; }], ['金属度', (u, v) => u > .5 ? '#eee' : '#111']];
      maps.forEach(([nm, fn], i) => {
        const x = x0 + (i % 2) * (s + 24), y = y0 + Math.floor(i / 2) * (s + 46);
        const n = 12; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { ctx.fillStyle = fn((a + .5) / n, (b + .5) / n); ctx.fillRect(x + a * s / n, y + b * s / n, s / n + .5, s / n + .5); }
        box(x, y, s, s, 3, null, 'rgba(255,255,255,.3)'); T(nm, x + s / 2, y + s + 16, { align: 'center', size: 12, color: C.fg2 });
      });
    }
    function d1(A, t, mob, dt, step) {
      const base = step === 2 ? [230, 130, 70] : [230, 120, 80];
      sphere(A, mob, .5, shadeFn(base, S.r, step === 2 ? S.m : 0, false, light(t)), t);
    }
    function d3(A, t, mob) {
      sphere(A, mob, .5, shadeFn([200, 200, 215], .35, 0, !!S.nm, light(t)), t);
      T(`${SPH.f.length} 个三角形`, A.x + A.w / 2, A.y + A.h - 20, { align: 'center', size: mob ? 12 : 15, font: 'mono', color: C.fg2 });
    }
    function d4(A, t, mob, dt) {
      const p = PRESETS[S.pre];
      const base = [0, 1, 2].map(k => dmp(`b${k}`, p.base[k], dt)), r = dmp('r', p.r, dt), m = dmp('m', p.m, dt);
      sphere(A, mob, .5, shadeFn(base, r, m, false, light(t)), t);
      T(`基础色 rgb(${p.base.join(', ')}) · 粗糙度 ${p.r} · 金属度 ${p.m}`, A.x + A.w / 2, A.y + A.h - 20, { align: 'center', size: mob ? 10.5 : 13, font: 'mono', color: C.fg2 });
    }

    return S;
  },
});
})();
