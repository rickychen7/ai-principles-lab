/* 图形 · 渲染管线 — vertex shader (MVP), rasterisation on a coarse pixel grid, fragment shader (barycentric colours), depth test */
(() => {
const L = window.Lab, C = L.C, g = L.g, M3 = L.m3;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  shader:   { name: '着色器', def: '在 GPU 上运行的小程序。顶点着色器对每个顶点跑一次（算位置），片元着色器对每个像素跑一次（算颜色）。', ch: 'render-pipeline' },
  raster:   { name: '光栅化', def: '把三角形变成像素：判断屏幕上哪些像素的中心落在三角形里。GPU 用专门的硬件完成这一步。', ch: 'render-pipeline' },
  zbuffer:  { name: '深度缓冲', def: '每个像素额外记一个“离相机多远”。新像素只有更近才能覆盖旧的，于是不用排序也能画对前后关系。', ch: 'render-pipeline' },
  mvp:      { name: 'MVP 矩阵', def: '模型、视图、投影三个矩阵相乘：把顶点从物体自己的坐标，搬到世界里、再换到相机视角、最后压成屏幕上的透视画面。', ch: 'render-pipeline' },
});

const STAGES = [['顶点数据', '顶点表 + 索引表', '#ffd36e'], ['顶点着色器', '每个顶点：位置变换', '#ffb38a'], ['光栅化', '三角形 → 像素', '#9fd8ff'], ['片元着色器', '每个像素：算颜色', '#b79bff'], ['深度测试', '谁在前面', '#8ff0b8'], ['屏幕', '一帧画面', '#eef0f7']];

L.chapter('render-pipeline', {
  learn: ['五步流水线', '顶点着色器', '光栅化', '片元着色器', '深度测试'],
  takeaway: '每一帧画面：顶点着色器把点放到屏幕上，光栅化把三角形变成像素，片元着色器给每个像素上色，深度测试决定谁在前面——每秒 60 次。',
  steps: [
    {
      title: '一帧画面的流水线',
      body: `<p>前面几章的顶点、法线、UV、贴图，最后都要变成屏幕上的像素。GPU 用一条固定的<b>流水线</b>完成这件事。</p>
             <p>其中两步是可以编程的 ${Lab.term('shader')}：顶点着色器（每个顶点跑一次）和片元着色器（每个像素跑一次）。网页里的 3D 用的 WebGL，就是这条流水线。</p>`,
      key: '一个 4K 屏幕有 800 万个像素，60 帧就是每秒近 5 亿次片元着色器——所以必须交给 GPU 并行。',
    },
    {
      title: '顶点着色器：把点放到屏幕上',
      body: `<p>每个顶点先乘一个 ${Lab.term('mvp')}：从物体自己的坐标，到世界里的位置，到相机看过去的样子，最后做透视——<b>近大远小</b>。</p>
             <p>拖动滑块改变视野角度：广角时边缘拉伸得厉害，长焦时几乎没有透视。</p>`,
      key: '这一步只处理顶点，所以很便宜：一个 10 万顶点的模型，每帧只算 10 万次。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '视野角度 FOV', min: 20, max: 110, step: 1, value: S.fov, fmt: v => `${v}°`, onInput: v => { S.fov = v; } });
        Lab.ui.code(el, '// 顶点着色器（GLSL）\nattribute vec3 position;\nuniform mat4 mvp;\nvoid main() {\n  gl_Position = mvp * vec4(position, 1.0);\n}');
      },
    },
    {
      title: '光栅化：三角形变成像素',
      body: `<p>三个顶点落到屏幕上以后，GPU 要决定<b>哪些像素被这个三角形盖住</b>。这一步叫 ${Lab.term('raster')}。</p>
             <p>右边把像素放大了：每个格子的中心落在三角形里，就点亮。三角形的边是斜的，所以边缘会有锯齿——抗锯齿就是在对付它。</p>`,
      key: '判断“点在不在三角形里”只需要三次叉乘的正负号，这就是 GPU 偏爱三角形的原因。',
    },
    {
      title: '片元着色器：给每个像素上色',
      body: `<p>光栅化之后，每个被盖住的像素都要算一次颜色。三个顶点上的值（颜色、UV、法线）会按距离<b>平滑插值</b>到每个像素，然后片元着色器在这里查贴图、算光照。</p>
             <p>右边三个顶点分别是红、绿、蓝，中间的像素是它们按比例的混合。</p>`,
      key: '前面几章的 Lambert、高光、PBR，都写在片元着色器里。',
      ui(el) { Lab.ui.code(el, '// 片元着色器（GLSL）\nvarying vec3 vNormal;\nuniform vec3 lightDir;\nvoid main() {\n  float d = max(dot(normalize(vNormal), lightDir), 0.0);\n  gl_FragColor = vec4(vec3(d), 1.0);\n}'); },
    },
    {
      title: '深度测试：谁在前面',
      body: `<p>两个三角形重叠时，屏幕上该显示哪个？每个像素额外存一个“离相机多远”的数，这叫 ${Lab.term('zbuffer')}。新像素只有<b>更近</b>才能覆盖旧的。</p>
             <p>关掉深度测试看看：后画的永远盖住先画的，前后关系就乱了。</p>`,
      key: '有了深度缓冲，三角形可以按任意顺序画，前后关系逐像素都对，连互相穿插也没问题。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 1, label: '开启深度测试' }, { value: 0, label: '关闭' }], value: S.depth, onChange: v => { S.depth = v; } }); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { fov: 60, depth: 1, vis: [1, 0, 0, 0, 0] };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const edge = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3, d4].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['GPU 渲染管线（简化）', `透视投影 · FOV ${S.fov}°`, '像素放大显示', '重心坐标插值', S.depth ? '逐像素比较深度' : '后画的盖住先画的'][api.step] || '';
    };

    function d0(A, t, mob) {
      const n = STAGES.length, hot = Math.floor(t * 1.2) % n, w = Math.min(A.w * (mob ? .9 : .55), 380), x = A.x + (A.w - w) / 2, rh = Math.min(mob ? 46 : 66, (A.h - 20) / n);
      STAGES.forEach(([a, b, col], i) => {
        const y = A.y + 10 + i * rh, on = i === hot, prog = i === 1 || i === 3;
        if (on) g.glow(ctx, x + w / 2, y + rh / 2, w * .5, col, .2);
        box(x, y + 4, w, rh - 14, 10, L.rgba(col, on ? .22 : .07), L.rgba(col, on ? .9 : .35), on ? 1.5 : 1);
        T(a, x + 16, y + (rh - 6) / 2, { size: mob ? 12 : 15, color: C.fg, weight: 500 });
        T(b, x + w - 16, y + (rh - 6) / 2, { align: 'right', size: mob ? 10 : 12.5, color: col });
        if (prog && !mob) T('可编程', x + w + 14, y + (rh - 6) / 2, { size: 11, color: C.gold });
        if (i < n - 1) g.arrow(ctx, x + w / 2, y + rh - 10, x + w / 2, y + rh + 4, L.rgba(C.fg, .3), 1, 5);
      });
    }

    function d1(A, t, mob) {
      const f = 1 / Math.tan(S.fov * Math.PI / 360), cx = A.x + A.w / 2, cy = A.y + A.h * .45, sc = Math.min(A.w, A.h) * .22;
      const dist = 2.2 / f * .9 + 1.6;
      const cubes = [[-1.6, 0, 0], [0, 0, 0], [1.6, 0, 0], [0, 0, 2.2], [0, 0, -2.2]];
      const B = M3.box();
      cubes.forEach((o, ci) => {
        const P = B.v.map(p => { const q = M3.rot([p[0] * .5 + o[0], p[1] * .5 + o[1], p[2] * .5 + o[2]], .35, .5 + t * .2); const z = q[2] + dist; return [cx + q[0] * f / z * sc * 2.2, cy - q[1] * f / z * sc * 2.2, z]; });
        const E = [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
        E.forEach(([a, b]) => { if (P[a][2] > .1 && P[b][2] > .1) g.line(ctx, P[a][0], P[a][1], P[b][0], P[b][1], L.rgba([api.A, C.ice, C.gold, C.violet, C.mint][ci], .8), 1.4); });
      });
      T(S.fov > 85 ? '广角：近处的方块被拉得很大' : S.fov < 35 ? '长焦：远近大小差不多' : '标准视角', cx, A.y + A.h - 20, { align: 'center', size: mob ? 12 : 15, color: C.fg2 });
    }

    const grid = (A, mob) => { const nx = mob ? 24 : 36, ny = mob ? 16 : 22, cs = Math.min(A.w / nx, (A.h - 50) / ny); return { nx, ny, cs, x0: A.x + (A.w - cs * nx) / 2, y0: A.y + 10 }; };
    const triAt = (G, t, ph = 0) => { const c = [G.nx / 2, G.ny / 2], r = G.ny * .45; return [0, 1, 2].map(k => { const a = t * .3 + ph + k * 2.094; return [c[0] + Math.cos(a) * r * 1.3, c[1] + Math.sin(a) * r]; }); };

    function d2(A, t, mob) {
      const G = grid(A, mob), tri = triAt(G, t); let on = 0;
      for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) {
        const p = [i + .5, j + .5], w0 = edge(tri[1], tri[2], p), w1 = edge(tri[2], tri[0], p), w2 = edge(tri[0], tri[1], p);
        const inside = (w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0);
        if (inside) on++;
        box(G.x0 + i * G.cs + .5, G.y0 + j * G.cs + .5, G.cs - 1, G.cs - 1, 1.5, inside ? L.rgba(C.ice, .75) : 'rgba(255,255,255,.04)');
      }
      ctx.beginPath(); tri.forEach((p, k) => k ? ctx.lineTo(G.x0 + p[0] * G.cs, G.y0 + p[1] * G.cs) : ctx.moveTo(G.x0 + p[0] * G.cs, G.y0 + p[1] * G.cs)); ctx.closePath(); ctx.strokeStyle = C.gold; ctx.lineWidth = 1.6; ctx.stroke(); ctx.lineWidth = 1;
      T(`点亮了 ${on} 个像素`, A.x + A.w / 2, G.y0 + G.ny * G.cs + 22, { align: 'center', size: mob ? 12 : 15, font: 'mono', color: C.ice });
    }

    function d3(A, t, mob) {
      const G = grid(A, mob), tri = triAt(G, t * .5), cols = [[255, 90, 90], [90, 230, 130], [90, 140, 255]];
      const area = edge(tri[0], tri[1], tri[2]);
      for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) {
        const p = [i + .5, j + .5], w0 = edge(tri[1], tri[2], p) / area, w1 = edge(tri[2], tri[0], p) / area, w2 = edge(tri[0], tri[1], p) / area;
        const inside = w0 >= 0 && w1 >= 0 && w2 >= 0;
        const c = inside ? [0, 1, 2].map(k => Math.round(cols[0][k] * w0 + cols[1][k] * w1 + cols[2][k] * w2)) : null;
        box(G.x0 + i * G.cs + .5, G.y0 + j * G.cs + .5, G.cs - 1, G.cs - 1, 1.5, c ? `rgb(${c.join(',')})` : 'rgba(255,255,255,.04)');
      }
      tri.forEach((p, k) => { g.circle(ctx, G.x0 + p[0] * G.cs, G.y0 + p[1] * G.cs, 6, `rgb(${cols[k].join(',')})`, '#fff', 1.5); });
      T('每个像素的颜色 = 三个顶点颜色按“离谁近”加权平均', A.x + A.w / 2, G.y0 + G.ny * G.cs + 22, { align: 'center', size: mob ? 11 : 14, color: C.fg2 });
    }

    function d4(A, t, mob) {
      const G = grid(A, mob);
      // two triangles that interpenetrate: depth varies across each
      const T1 = [[2, 3, .2], [G.nx - 6, G.ny / 2, .9], [4, G.ny - 3, .2]], T2 = [[G.nx - 3, 2, .3], [G.nx - 3, G.ny - 2, .3], [5, G.ny / 2 + Math.sin(t) * 2, .85]];
      const tris = [[T1, [255, 179, 138]], [T2, [159, 216, 255]]];
      const zb = new Float32Array(G.nx * G.ny).fill(Infinity), cb = new Array(G.nx * G.ny).fill(null);
      tris.forEach(([tr, col]) => {
        const ar = edge(tr[0], tr[1], tr[2]);
        for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) {
          const p = [i + .5, j + .5], w0 = edge(tr[1], tr[2], p) / ar, w1 = edge(tr[2], tr[0], p) / ar, w2 = edge(tr[0], tr[1], p) / ar;
          if (w0 < 0 || w1 < 0 || w2 < 0) continue;
          const z = w0 * tr[0][2] + w1 * tr[1][2] + w2 * tr[2][2], k = j * G.nx + i;
          if (!S.depth || z < zb[k]) { zb[k] = z; cb[k] = col.map(c => Math.round(c * (1.15 - z * .6))); }
        }
      });
      for (let k = 0; k < cb.length; k++) { const i = k % G.nx, j = Math.floor(k / G.nx); box(G.x0 + i * G.cs + .5, G.y0 + j * G.cs + .5, G.cs - 1, G.cs - 1, 1.5, cb[k] ? `rgb(${cb[k].join(',')})` : 'rgba(255,255,255,.04)'); }
      T(S.depth ? '两个三角形互相穿插：交界处逐像素判断前后' : '蓝色后画，整块盖在橙色上面——即使它其实在后面', A.x + A.w / 2, G.y0 + G.ny * G.cs + 22, { align: 'center', size: mob ? 11 : 14, color: S.depth ? C.mint : C.red });
    }

    return S;
  },
});
})();
