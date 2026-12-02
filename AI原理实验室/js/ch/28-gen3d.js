/* 生成三维 — one running example: a red-spotted mushroom, a surface of revolution
   rendered with a tiny painter's-algorithm rasteriser on canvas 2D (no WebGL). */
Lab.chapter('gen3d', {
  learn: ['三种 3D 表示', '点云上的扩散', '多视图 vs 原生 3D', 'UV 展开', '两种上色方式'],
  takeaway: '3D 生成和图像生成是同一个想法：在一个合适的表示里，从噪声出发去噪。难点在于选对表示，以及把颜色贴准。',
  steps: [
    {
      title: '同一个蘑菇，三种存法',
      body: `<p><b>点云</b>：表面上撒一把点，只记位置。简单，但没有“面”。</p>
             <p><b>网格</b>：点再用三角形/四边形连起来。游戏、建模软件、3D 打印用的都是它。</p>
             <p><b>SDF（有向距离场）</b>：空间里每个位置记一个数——到表面的距离，里面为负、外面为正。表面就是“距离 = 0”的那一圈。</p>`,
      key: '网格适合使用，SDF 适合让神经网络学习。生成模型常常先产出 SDF，再提取成网格。',
      ui(el, S) {
        S.repSeg = Lab.ui.seg(el, { options: [{ value: 0, label: '点云' }, { value: 1, label: '网格' }, { value: 2, label: 'SDF 切片' }], value: S.rep, onChange: v => { S.rep = v; S.repAuto = false; } });
      },
    },
    {
      title: '在三维里扩散：一团雾长成物体',
      body: `<p>第 ${Lab.byId.diffusion.n} 章的公式原封不动搬到三维：每个点 x₀ 混入噪声 ε。</p>
             ${Lab.formula('x_t=(1-t)\\,x_0+t\\,\\varepsilon,\\quad x\\in\\mathbb R^3')}
             <p>模型学会从一团三维的雾里，一步步把点推回蘑菇的表面。</p>`,
      key: '换了数据的形状，原理没变：还是“预测往哪走，走一小步”。',
      real: '直接扩散点云的方法（如 Point·E）出现得早，但点数有限、细节不足；今天的主流是下一步的“潜空间”路线。',
      ui(el, S) {
        S.tSlider = Lab.ui.slider(el, { label: '噪声比例 t', min: 0, max: 1, step: 0.01, value: 1, fmt: v => v.toFixed(2), onInput: v => { S.tCloud = v; S.cloudAuto = false; } });
        Lab.ui.button(Lab.ui.row(el), { label: '自动播放', onClick: () => { S.cloudAuto = true; S.cloudClock = 0; } });
      },
    },
    {
      title: '两条路线：先画多张图，还是直接生成 3D',
      body: `<p><b>多视图路线</b>：先用图像扩散模型画出同一物体的 6 个角度，再用重建模型把它们“捏”成 3D。能借用海量 2D 数据，但各视角稍有不一致就会糊。</p>
             <p><b>原生 3D 路线</b>：先训练一个 3D VAE，把形状压成一小组<b>潜变量</b>；扩散模型直接在这个 3D 潜空间里去噪，解码成 SDF，再提取网格。</p>`,
      key: '原生 3D 路线天生多视角一致；代价是需要大量高质量 3D 数据。',
      real: 'Hunyuan3D 2.0：ShapeVAE + 流匹配 DiT，解码 SDF 后用 Marching Cubes 提网格。TRELLIS：64³ 稀疏结构化潜变量（SLAT），约 50 万个 3D 资产训练，可解码成网格、3D 高斯或辐射场。',
    },
    {
      title: '贴图：把表面剪开、摊平',
      body: `<p>颜色不是直接存在 3D 表面上的，而是存在一张 2D 图片里。要做到这一点，得先把表面<b>沿着缝剪开、摊平</b>——这叫 UV 展开。</p>
             <p>拖动滑块，看蘑菇的伞盖、菌褶、菌柄各自摊成一块“岛”。表面上每一点，都对应这张图上的一个像素。</p>`,
      key: '3D 模型 = 网格（形状）+ UV（剪纸图）+ 贴图（颜色）。',
      ui(el, S) {
        S.uvSlider = Lab.ui.slider(el, { label: '展开程度', min: 0, max: 1, step: 0.01, value: 0, fmt: v => Math.round(v * 100) + '%', onInput: v => { S.uv = v; S.uvAuto = false; } });
        Lab.ui.button(Lab.ui.row(el), { label: '自动展开 / 合上', onClick: () => { S.uvAuto = true; } });
      },
    },
    {
      title: '上色的两种办法',
      body: `<p><b>多视图投影</b>：先生成几张不同角度的彩色图，再像投影仪一样把颜色“打”到表面上。相机看不到的地方（比如伞盖底下）就留下空洞，需要再补全；视角交界处容易出现接缝。</p>
             <p><b>原生纹理</b>：颜色和形状一起在 3D 里生成，没有“看不到”的问题，天然一致——但需要带材质的 3D 数据，训练更难。</p>`,
      key: '投影路线借力 2D 模型、清晰度高；原生路线一致性好。很多系统两者结合。',
      real: 'Hunyuan3D-Paint 以几何的法线图和位置图为条件生成多视图，再反投影烘焙到 UV 贴图上，未覆盖区域做修补。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 0, label: '多视图投影' }, { value: 1, label: '原生纹理' }], value: S.paint, onChange: v => { S.paint = v; S.paintClock = 0; } });
      },
    },
  ],

  setup(api) {
    const { ctx } = api, C = Lab.C, g = Lab.g;
    const rnd = Lab.rng(21);

    /* ---------- geometry: profile (r, y) per part, revolved around Y ---------- */
    const K = 32;
    const PARTS = [];
    const cap = []; for (let i = 0; i <= 12; i++) { const f = i / 12 * Math.PI / 2; cap.push([Math.sin(f) * 1.0, .18 + .64 * Math.pow(Math.cos(f), .85)]); }
    cap.push([1.02, .13], [.97, .08]);
    const gill = []; for (let i = 0; i <= 5; i++) { const u = i / 5; gill.push([Lab.lerp(.97, .25, u), .08 - .05 * u + .035 * Math.sin(u * Math.PI)]); }
    const stem = []; for (let i = 0; i <= 9; i++) { const u = i / 9; stem.push([.23 + .08 * u * u + .025 * Math.sin(u * Math.PI), .03 - .98 * u]); }
    const base = []; for (let i = 0; i <= 3; i++) { const u = i / 3; base.push([.31 * (1 - u), -.95 - .02 * Math.sin(u * Math.PI / 2)]); }
    PARTS.push({ name: 'cap', prof: cap, col: '#e25d4f' }, { name: 'gill', prof: gill, col: '#d8c3a2' }, { name: 'stem', prof: stem, col: '#efe4d0' }, { name: 'base', prof: base, col: '#cdb995' });
    const YC = -.07;
    // arc-length parameter per part (for UV)
    PARTS.forEach(p => { let s = [0]; for (let i = 1; i < p.prof.length; i++) s.push(s[i - 1] + Math.hypot(p.prof[i][0] - p.prof[i - 1][0], p.prof[i][1] - p.prof[i - 1][1])); p.s = s.map(v => v / s[s.length - 1]); });

    // spots on the cap (unit directions on the upper hemisphere)
    const SPOTS = []; for (let i = 0; i < 16; i++) { const th = rnd() * Math.PI * 2, ph = .25 + rnd() * 1.05; SPOTS.push([Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th), .13 + rnd() * .09]); }

    const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
    // quads with texture colour and UV positions
    const QUADS = [];
    PARTS.forEach((p, pi) => {
      for (let m = 0; m < p.prof.length - 1; m++) for (let k = 0; k < K; k++) {
        const corners = [[m, k], [m + 1, k], [m + 1, k + 1], [m, k + 1]];
        const pts = corners.map(([mm, kk]) => { const [r, y] = p.prof[mm], th = kk / K * Math.PI * 2; return [r * Math.cos(th), y, r * Math.sin(th)]; });
        // texture colour
        const th = (k + .5) / K * Math.PI * 2, rr = (p.prof[m][0] + p.prof[m + 1][0]) / 2, yy = (p.prof[m][1] + p.prof[m + 1][1]) / 2;
        let col = hexRgb(p.col);
        if (p.name === 'cap') {
          const d = [rr * Math.cos(th), (yy - .18) / .64, rr * Math.sin(th)]; const L = Math.hypot(...d) || 1;
          for (const s of SPOTS) { if ((d[0] * s[0] + d[1] * s[1] + d[2] * s[2]) / L > Math.cos(s[3])) { col = [246, 236, 214]; break; } }
          if (m >= 13) col = col.map(v => v * .85);
        } else if (p.name === 'gill') { if (k % 2) col = col.map(v => v * .86); }
        else if (p.name === 'stem') { const f = .93 + .07 * Math.sin(th * 3); col = col.map(v => v * f); }
        QUADS.push({ pi, part: p.name, m, k, pts, col, corners });
      }
    });
    // orientation check → winding sign so cap-top normals point up
    const qn = q => { const [a, b, c, d] = q.pts; const d1 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], d2 = [d[0] - b[0], d[1] - b[1], d[2] - b[2]]; return [d1[1] * d2[2] - d1[2] * d2[1], d1[2] * d2[0] - d1[0] * d2[2], d1[0] * d2[1] - d1[1] * d2[0]]; };
    const FLIP = qn(QUADS[2])[1] < 0 ? -1 : 1;
    QUADS.forEach(q => { const n = qn(q), l = Math.hypot(...n) || 1; q.n = n.map(v => v / l * FLIP); });

    // surface point samples for the point cloud
    const NPT = api.mobile ? 900 : 1500;
    const segs = []; let tot = 0;
    PARTS.forEach(p => { for (let i = 0; i < p.prof.length - 1; i++) { const a = p.prof[i], b = p.prof[i + 1]; const w = Math.hypot(b[0] - a[0], b[1] - a[1]) * ((a[0] + b[0]) / 2 + .03); segs.push({ a, b, w, col: p.col, part: p.name }); tot += w; } });
    const CLOUD = [];
    for (let i = 0; i < NPT; i++) {
      let u = rnd() * tot, sg = segs[0]; for (const s of segs) { if ((u -= s.w) <= 0) { sg = s; break; } }
      const f = rnd(), r = Lab.lerp(sg.a[0], sg.b[0], f), y = Lab.lerp(sg.a[1], sg.b[1], f), th = rnd() * Math.PI * 2;
      const dr = sg.b[0] - sg.a[0], dy = sg.b[1] - sg.a[1], nl = Math.hypot(dr, dy) || 1;
      const nr = -dy / nl, ny = dr / nl;
      let col = hexRgb(sg.col);
      if (sg.part === 'cap') { const d = [r * Math.cos(th), (y - .18) / .64, r * Math.sin(th)], L = Math.hypot(...d) || 1; for (const s of SPOTS) if ((d[0] * s[0] + d[1] * s[1] + d[2] * s[2]) / L > Math.cos(s[3])) { col = [246, 236, 214]; break; } }
      CLOUD.push({ p: [r * Math.cos(th), y, r * Math.sin(th)], n: [nr * Math.cos(th), ny, nr * Math.sin(th)], e: [Lab.gauss(rnd) * .75, Lab.gauss(rnd) * .75 + YC, Lab.gauss(rnd) * .75], col });
    }

    /* ---------- SDF slice (x–y plane), computed once ---------- */
    const SDF_N = 170, SX0 = -1.25, SX1 = 1.25, SY0 = -1.12, SY1 = .98;
    const poly = [...cap, ...gill.slice(1), ...stem.slice(1), ...base.slice(1)]; // (r,y) from top centre to bottom centre
    const sdfAt = (x, y) => {
      const r = Math.abs(x); let dmin = 1e9;
      for (let i = 0; i < poly.length - 1; i++) {
        const [ax, ay] = poly[i], [bx, by] = poly[i + 1]; const vx = bx - ax, vy = by - ay;
        const t = Lab.clamp(((r - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1), 0, 1);
        dmin = Math.min(dmin, Math.hypot(r - ax - vx * t, y - ay - vy * t));
      }
      // inside test against closed polygon (profile + axis)
      let inside = false; const P = [...poly, [0, poly[0][1]]];
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && r < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside; }
      return inside ? -dmin : dmin;
    };
    const sdfImg = document.createElement('canvas'); sdfImg.width = sdfImg.height = SDF_N;
    (() => {
      const sc = sdfImg.getContext('2d'), im = sc.createImageData(SDF_N, SDF_N), A = hexRgb(api.A);
      for (let j = 0; j < SDF_N; j++) for (let i = 0; i < SDF_N; i++) {
        const x = SX0 + (SX1 - SX0) * (i + .5) / SDF_N, y = SY1 - (SY1 - SY0) * (j + .5) / SDF_N;
        const d = sdfAt(x, y);
        const iso = Math.pow(Math.abs(Math.cos(d * 12 * Math.PI)), 18), edge = Math.exp(-Math.abs(d) * 70);
        let c, al;
        if (d < 0) { const k = Math.min(1, -d * 3.5); c = A.map(v => v * (.3 + .55 * k) + iso * 35); al = 225; }
        else { const k = Math.exp(-d * 2.2); c = [190 * k + iso * 60, 140 * k + iso * 50, 210 * k + iso * 70]; al = 40 + 190 * k * (.35 + .65 * iso); }
        c = c.map(v => v + edge * 230); al = Math.min(255, al + edge * 255);
        const o = (j * SDF_N + i) * 4; im.data[o] = Math.min(255, c[0]); im.data[o + 1] = Math.min(255, c[1]); im.data[o + 2] = Math.min(255, c[2]); im.data[o + 3] = al;
      }
      sc.putImageData(im, 0, 0);
    })();

    /* ---------- latent voxels (for the native route) ---------- */
    const VOX = []; const VN = 10;
    for (let i = 0; i < VN; i++) for (let j = 0; j < VN; j++) for (let k = 0; k < VN; k++) {
      const x = -1.1 + 2.2 * (i + .5) / VN, y = -1.05 + 2 * (j + .5) / VN, z = -1.1 + 2.2 * (k + .5) / VN;
      const d = sdfAt(Math.hypot(x, z), y);
      VOX.push({ p: [x, y, z], occ: Math.abs(d) < .14 ? 1 : d < 0 ? .3 : 0, r0: rnd() * rnd() });
    }

    /* ---------- projection ---------- */
    const makeCam = (cx, cy, S, ry, rx) => {
      const cy_ = Math.cos(ry), sy_ = Math.sin(ry), cx_ = Math.cos(rx), sx_ = Math.sin(rx), D = 5;
      const rot = p => { const x1 = p[0] * cy_ + p[2] * sy_, z1 = -p[0] * sy_ + p[2] * cy_; const y = p[1] - YC; return [x1, y * cx_ - z1 * sx_, y * sx_ + z1 * cx_]; };
      const proj = p => { const q = rot(p), s = D / (D - q[2]); return [cx + q[0] * S * s, cy - q[1] * S * s, q[2]]; };
      return { rot, proj, rotN: n => { const x1 = n[0] * cy_ + n[2] * sy_, z1 = -n[0] * sy_ + n[2] * cy_; return [x1, n[1] * cx_ - z1 * sx_, n[1] * sx_ + z1 * cx_]; } };
    };
    const LIGHT = (() => { const l = [-.45, .75, .6], n = Math.hypot(...l); return l.map(v => v / n); })();

    /** draw the mesh. opts: {mode:'shade'|'wire'|'flat', alpha, uv:0..1, uvMap, colorOf(q)} */
    const renderMesh = (c, cam, o = {}) => {
      const list = [];
      const uv = o.uv || 0;
      for (const q of QUADS) {
        const nv = cam.rotN(q.n);
        if (uv < .35 && nv[2] < -0.02) continue;
        let P = q.pts.map(cam.proj);
        if (uv > 0) {
          const U = o.uvMap(q);
          if (!U) continue;
          const e = Lab.ease.inOut(uv);
          P = P.map((p, i) => [Lab.lerp(p[0], U[i][0], e), Lab.lerp(p[1], U[i][1], e), Lab.lerp(p[2], 0, e)]);
        }
        const z = (P[0][2] + P[1][2] + P[2][2] + P[3][2]) / 4;
        list.push({ q, P, z, nv });
      }
      list.sort((a, b) => a.z - b.z);
      const mode = o.mode || 'shade', alpha = o.alpha == null ? 1 : o.alpha;
      c.globalAlpha = alpha; c.lineJoin = 'round';
      for (const it of list) {
        const { P, q, nv } = it;
        c.beginPath(); c.moveTo(P[0][0], P[0][1]); for (let i = 1; i < 4; i++) c.lineTo(P[i][0], P[i][1]); c.closePath();
        if (mode === 'wire') {
          const lum = .35 + .65 * Math.max(0, nv[0] * LIGHT[0] + nv[1] * LIGHT[1] + nv[2] * LIGHT[2]);
          c.fillStyle = `rgba(10,14,22,${.82})`; c.fill();
          c.strokeStyle = Lab.rgba(api.A, .25 + .5 * lum); c.lineWidth = .8; c.stroke();
          continue;
        }
        const base = o.colorOf ? o.colorOf(q, nv) : q.col;
        if (!base) continue;
        const dif = Math.max(0, nv[0] * LIGHT[0] + nv[1] * LIGHT[1] + nv[2] * LIGHT[2]);
        const shade = mode === 'flat' ? 1 : Lab.lerp(.3 + .78 * dif + .1 * Math.pow(dif, 12), 1, uv);
        const col = `rgb(${base.map(v => Math.min(255, v * shade) | 0).join(',')})`;
        c.fillStyle = col; c.fill(); c.strokeStyle = uv > .05 ? `rgba(0,0,0,${.35 * uv})` : col; c.lineWidth = uv > .05 ? .6 : .7; c.stroke();
      }
      c.globalAlpha = 1;
    };

    /* ---------- state ---------- */
    const S = {
      rep: 1, repAuto: true, repClock: 0, wRep: [0, 1, 0],
      tCloud: 1, cloudAuto: true, cloudClock: 0,
      uv: 0, uvAuto: true, uvClock: 0,
      paint: 0, paintClock: 0,
      sc: [1, 0, 0, 0, 0], rot: .6,
    };
    S.step = i => { if (i === 1) { S.cloudAuto = true; S.cloudClock = 0; } if (i === 3) { S.uvAuto = true; S.uvClock = 0; } if (i === 4) S.paintClock = 0; };

    // multi-view thumbnails, rendered once
    let thumbs = null;
    const makeThumbs = () => {
      thumbs = [0, 1, 2, 3, 4, 5].map(i => {
        const cv = document.createElement('canvas'), s = 120; cv.width = cv.height = s;
        const c = cv.getContext('2d');
        const bg = c.createLinearGradient(0, 0, 0, s); bg.addColorStop(0, '#1b1d2c'); bg.addColorStop(1, '#0d0e16'); c.fillStyle = bg; c.fillRect(0, 0, s, s);
        renderMesh(c, makeCam(s / 2, s / 2 + 4, s * .34, i * Math.PI / 3 + .3, i % 2 ? .45 : .15));
        return cv;
      });
    };

    // camera setups for the projection-painting demo (object space, slightly above the horizon)
    const CAMS = [0, 1, 2, 3].map(i => { const a = i * Math.PI / 2 + .4, el = .3; return { d: [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)], tint: ['#ff8fd0', '#6fe3f0', '#ffd36e', '#b79bff'][i] }; });

    S.frame = (dt, t) => {
      const A = api.area, step = api.step, mob = api.mobile;
      S.sc = S.sc.map((v, k) => Lab.damp(v, k === step ? 1 : 0, 5, dt));
      S.rot += dt * .35;
      const Sz = Math.min(A.w, A.h) * (mob ? .38 : .32);
      const cx = A.x + A.w / 2, cy = A.y + A.h / 2;
      S.tilt = Lab.damp(S.tilt == null ? .32 : S.tilt, step === 4 && S.paint === 0 ? -.12 : .32, 3, dt);
      const cam = makeCam(cx, cy, Sz, S.rot, S.tilt);

      // floor shadow (shared)
      const floorShadow = (x, y, s, a) => { ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.scale(1, .22); g.glow(ctx, 0, 0, s, '#000000', .7); ctx.restore(); };

      /* ===== 0 · representations ===== */
      if (S.sc[0] > .01) {
        const a = S.sc[0];
        if (step === 0 && S.repAuto) { S.repClock += dt; if (S.repClock > 3.2) { S.repClock = 0; S.rep = (S.rep + 1) % 3; S.repSeg && S.repSeg.set(S.rep); } }
        S.wRep = S.wRep.map((v, k) => Lab.damp(v, k === S.rep ? 1 : 0, 5, dt));
        floorShadow(cx, cy + Sz * 1.02, Sz * 1.1, a * .8);
        if (S.wRep[1] > .01 || S.wRep[2] > .01) renderMesh(ctx, cam, { mode: 'wire', alpha: a * Math.max(S.wRep[1], S.wRep[2] * .35) });
        if (S.wRep[0] > .01) drawCloud(cam, 0, a * S.wRep[0]);
        if (S.wRep[2] > .01) drawSlice(cam, a * S.wRep[2]);
        const labels = [`${NPT} 个点 · 只有位置`, `${QUADS.length} 个面 · 点 + 连接关系`, '距离场 · 里负外正，表面 = 0'];
        g.text(ctx, labels[S.rep], cx, A.y + A.h - 6, { align: 'center', size: 12.5, color: C.fg2, alpha: a });
        api.cap.textContent = '同一个形状 · 三种表示';
      }

      /* ===== 1 · point-cloud diffusion ===== */
      if (S.sc[1] > .01) {
        const a = S.sc[1];
        if (step === 1 && S.cloudAuto) {
          S.cloudClock += dt; const T = 5;
          const u = (S.cloudClock % T) / T; // 0..1
          S.tCloud = u < .15 ? 1 : u < .7 ? 1 - Lab.ease.inOut((u - .15) / .55) : 0;
          if (S.tSlider) S.tSlider.set(S.tCloud);
        }
        S.dCloud = Lab.damp(S.dCloud == null ? 1 : S.dCloud, S.tCloud, 8, dt);
        floorShadow(cx, cy + Sz * 1.02, Sz * 1.1, a * .8 * (1 - S.dCloud));
        drawCloud(cam, S.dCloud, a);
        // t gauge
        g.text(ctx, `t = ${S.dCloud.toFixed(2)}`, A.x + A.w - 4, A.y + 8, { align: 'right', size: 13, font: 'mono', color: C.fg2, alpha: a });
        api.cap.textContent = 'x_t = (1 − t)·x₀ + t·ε · 三维点云';
      }

      /* ===== 2 · two routes ===== */
      if (S.sc[2] > .01) {
        const a = S.sc[2];
        if (!thumbs) makeThumbs();
        ctx.globalAlpha = a;
        const laneH = A.h / 2, pad = mob ? 6 : 18;
        const col0 = A.x, W = A.w;
        const lane = (k, title, sub) => {
          const y0 = A.y + k * laneH;
          g.rrect(ctx, col0, y0 + pad / 2, W, laneH - pad, 18); ctx.fillStyle = 'rgba(255,255,255,.025)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 1; ctx.stroke();
          g.text(ctx, title, col0 + 18, y0 + pad / 2 + 20, { size: mob ? 12.5 : 14.5, color: C.fg, font: 'sc', weight: 500 });
          if (!mob) g.text(ctx, sub, col0 + 18, y0 + pad / 2 + 40, { size: 11.5, color: C.fg3 });
          return y0 + laneH / 2 + (mob ? 8 : 14);
        };
        const xs = f => col0 + W * f;
        const flow = (x1, x2, y, col) => { g.arrow(ctx, x1, y, x2, y, Lab.rgba(col, .45), 1.2, 7); const u = (t * .6) % 1; g.glow(ctx, Lab.lerp(x1, x2 - 6, u), y, 8, col, .9); };
        const prompt = (x, y) => { const w = mob ? 46 : 92, h = mob ? 30 : 40; g.rrect(ctx, x - w / 2, y - h / 2, w, h, 10); ctx.fillStyle = 'rgba(14,16,26,.9)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.stroke(); g.text(ctx, mob ? '提示' : '“红色斑点蘑菇”', x, y, { align: 'center', size: mob ? 10.5 : 11.5, color: C.fg2 }); };

        // lane A: multi-view
        const yA = lane(0, '多视图路线', '图像扩散 → 6 个视角 → 重建模型');
        prompt(xs(mob ? .1 : .09), yA);
        flow(xs(mob ? .18 : .16), xs(mob ? .26 : .23), yA, api.A2);
        const th = Math.min(laneH * .27, W * (mob ? .1 : .075)), gx = xs(mob ? .27 : .24);
        thumbs.forEach((cv, i) => {
          const x = gx + (i % 3) * (th + 4), y = yA - th - 2 + Math.floor(i / 3) * (th + 4);
          const pop = Lab.clamp((Math.sin(t * 1.4 - i * .5) + 1) / 2, 0, 1);
          ctx.globalAlpha = a * (.75 + .25 * pop); ctx.drawImage(cv, x, y, th, th);
          g.rrect(ctx, x, y, th, th, 5); ctx.strokeStyle = Lab.rgba(api.A2, .25 + .4 * pop); ctx.lineWidth = 1; ctx.stroke();
        });
        ctx.globalAlpha = a;
        const gEnd = gx + 3 * (th + 4);
        flow(gEnd + 6, xs(.74), yA, api.A2);
        if (!mob) g.text(ctx, '重建', (gEnd + xs(.74)) / 2, yA - 14, { align: 'center', size: 11, color: C.fg3 });
        floorShadow(xs(.87), yA + laneH * .2, laneH * .22, a * .6);
        renderMesh(ctx, makeCam(xs(.87), yA, Math.min(laneH * .19, W * .1), S.rot, .3), { alpha: a });

        // lane B: native 3D latent
        const yB = lane(1, '原生 3D 路线', '3D 潜变量里扩散 → 解码 SDF → 提取网格');
        prompt(xs(mob ? .1 : .09), yB);
        flow(xs(mob ? .18 : .16), xs(mob ? .25 : .23), yB, api.A);
        // voxel latent, denoising over time
        const p = Lab.clamp((Math.sin(t * .9) + 1) / 2 * 1.3 - .15, 0, 1);
        const vcam = makeCam(xs(mob ? .36 : .34), yB, Math.min(laneH * .17, W * .08), S.rot * .6 + .5, .5);
        const vlist = VOX.map(v => { const q = vcam.proj(v.p); return { q, val: Lab.lerp(v.r0 * .9, v.occ, p) }; }).sort((x, y) => x.q[2] - y.q[2]);
        for (const { q, val } of vlist) { if (val < .18) continue; const s = (mob ? 2.6 : 4.2) * (.5 + val * .7); ctx.fillStyle = Lab.rgba(api.A, .15 + .7 * val); ctx.fillRect(q[0] - s / 2, q[1] - s / 2, s, s); }
        if (!mob) g.text(ctx, `潜变量 · 去噪 ${Math.round(p * 100)}%`, xs(.34), yB + laneH * .3, { align: 'center', size: 11, color: C.fg3 });
        flow(xs(mob ? .46 : .45), xs(mob ? .53 : .52), yB, api.A);
        // SDF slice thumb
        const st = Math.min(laneH * .42, W * .12);
        ctx.drawImage(sdfImg, xs(mob ? .54 : .53), yB - st / 2, st, st);
        if (!mob) g.text(ctx, 'SDF', xs(.53) + st / 2, yB + st / 2 + 12, { align: 'center', size: 11, color: C.fg3 });
        flow(xs(mob ? .54 : .53) + st + 6, xs(.74), yB, api.A);
        if (!mob) g.text(ctx, 'Marching Cubes', (xs(.53) + st + xs(.74)) / 2, yB + 16, { align: 'center', size: 11, color: C.fg3 });
        floorShadow(xs(.87), yB + laneH * .2, laneH * .22, a * .6);
        renderMesh(ctx, makeCam(xs(.87), yB, Math.min(laneH * .19, W * .1), S.rot + 1, .3), { alpha: a, mode: 'wire' });
        ctx.globalAlpha = 1;
        api.cap.textContent = '多视图 → 重建  ·  3D 潜变量 → SDF → 网格';
      }

      /* ===== 3 · UV unwrap ===== */
      if (S.sc[3] > .01) {
        const a = S.sc[3];
        if (step === 3 && S.uvAuto) {
          S.uvClock += dt; const T = 7, u = (S.uvClock % T) / T;
          S.uv = u < .12 ? 0 : u < .45 ? Lab.ease.inOut((u - .12) / .33) : u < .7 ? 1 : u < .95 ? 1 - Lab.ease.inOut((u - .7) / .25) : 0;
          if (S.uvSlider) S.uvSlider.set(S.uv);
        }
        S.dUV = Lab.damp(S.dUV || 0, S.uv, 9, dt);
        // UV atlas square
        const side = Math.min(A.w, A.h) * .9, ux = cx - side / 2, uy = cy - side / 2;
        const isl = {
          cap: { c: [ux + side * .3, uy + side * .3], R: side * .27 },
          gill: { c: [ux + side * .76, uy + side * .27], R: side * .2 },
          base: { c: [ux + side * .9, uy + side * .9], R: side * .07 },
        };
        const uvMap = q => {
          const P = PARTS[q.pi];
          return q.corners.map(([mm, kk]) => {
            const th = kk / K * Math.PI * 2, s = P.s[mm];
            if (q.part === 'cap') return [isl.cap.c[0] + Math.cos(th) * isl.cap.R * s, isl.cap.c[1] + Math.sin(th) * isl.cap.R * s];
            if (q.part === 'gill') return [isl.gill.c[0] + Math.cos(th) * isl.gill.R * (1 - .7 * s), isl.gill.c[1] + Math.sin(th) * isl.gill.R * (1 - .7 * s)];
            if (q.part === 'base') return [isl.base.c[0] + Math.cos(th) * isl.base.R * (1 - s), isl.base.c[1] + Math.sin(th) * isl.base.R * (1 - s)];
            return [ux + side * (.06 + .72 * kk / K), uy + side * (.6 + .3 * s)];
          });
        };
        const e = S.dUV;
        ctx.globalAlpha = a * e;
        g.rrect(ctx, ux - 8, uy - 8, side + 16, side + 16, 14); ctx.fillStyle = 'rgba(255,255,255,.03)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1; ctx.stroke();
        g.dots(ctx, ux, uy, side, side, side / 16, 'rgba(255,255,255,.08)');
        g.text(ctx, 'U →', ux + side, uy + side + 22, { align: 'right', size: 11, font: 'mono', color: C.fg3 });
        g.text(ctx, 'V ↑', ux - 4, uy - 18, { size: 11, font: 'mono', color: C.fg3 });
        ctx.globalAlpha = 1;
        if (e < .5) floorShadow(cx, cy + Sz * 1.02, Sz * 1.1, a * .8 * (1 - e * 2));
        renderMesh(ctx, cam, { alpha: a, uv: e, uvMap });
        if (e > .8) {
          ctx.globalAlpha = a * (e - .8) * 5;
          g.text(ctx, '伞盖', isl.cap.c[0], isl.cap.c[1] + isl.cap.R + 14, { align: 'center', size: 11.5, color: C.fg2 });
          g.text(ctx, '菌褶', isl.gill.c[0], isl.gill.c[1] + isl.gill.R + 14, { align: 'center', size: 11.5, color: C.fg2 });
          g.text(ctx, '菌柄（沿一条缝剪开）', ux + side * .42, uy + side * .93 + 10, { align: 'center', size: 11.5, color: C.fg2 });
          ctx.globalAlpha = 1;
        }
        api.cap.textContent = e > .5 ? 'UV 贴图 · 表面上的每一点 ↔ 图上的一个像素' : '3D 表面';
      }

      /* ===== 4 · painting ===== */
      if (S.sc[4] > .01) {
        const a = S.sc[4];
        S.paintClock += dt;
        S.wPaint = Lab.damp(S.wPaint == null ? 0 : S.wPaint, S.paint, 5, dt);
        floorShadow(cx, cy + Sz * 1.02, Sz * 1.1, a * .8);
        const grow = Lab.clamp((S.paintClock % 6) / 3.5, 0, 1);
        const unseenCol = [92, 96, 122];
        const colorOf = (q, nv) => {
          // projection: best facing camera
          let best = -1, bi = 0; CAMS.forEach((c, i) => { const d = q.n[0] * c.d[0] + q.n[1] * c.d[1] + q.n[2] * c.d[2]; if (d > best) { best = d; bi = i; } });
          const tint = hexRgb(CAMS[bi].tint);
          let proj;
          if (best < .12) proj = (q.k + q.m) % 2 ? unseenCol : unseenCol.map(v => v * .7);
          else { const seam = Lab.clamp(1 - (best - .12) * 2.2, 0, 1) * .5; proj = q.col.map((v, i) => Lab.lerp(v, tint[i], seam)); }
          // native: colour emerges with shape, everywhere at once
          const nz = ((q.m * 7 + q.k * 13) % 11) / 11;
          const native = q.col.map(v => Lab.lerp(90 + nz * 90, v, Lab.ease.inOut(grow)));
          const w = S.wPaint;
          return proj.map((v, i) => Lab.lerp(v, native[i], w));
        };
        renderMesh(ctx, cam, { alpha: a, colorOf });
        // cameras + projection cones
        if (S.wPaint < .99) {
          ctx.globalAlpha = a * (1 - S.wPaint);
          CAMS.forEach(c => {
            const pos = [c.d[0] * 1.85, c.d[1] * 1.85 + YC, c.d[2] * 1.85];
            const P = cam.proj(pos), O = cam.proj([0, YC, 0]);
            const front = cam.rot(pos)[2] > 0;
            ctx.globalAlpha = a * (1 - S.wPaint) * (front ? 1 : .35);
            const ang = Math.atan2(O[1] - P[1], O[0] - P[0]), L = Math.hypot(O[0] - P[0], O[1] - P[1]) * .55;
            ctx.beginPath(); ctx.moveTo(P[0], P[1]); ctx.lineTo(P[0] + Math.cos(ang - .32) * L, P[1] + Math.sin(ang - .32) * L); ctx.lineTo(P[0] + Math.cos(ang + .32) * L, P[1] + Math.sin(ang + .32) * L); ctx.closePath();
            const gr = ctx.createLinearGradient(P[0], P[1], P[0] + Math.cos(ang) * L, P[1] + Math.sin(ang) * L);
            gr.addColorStop(0, Lab.rgba(c.tint, .35)); gr.addColorStop(1, Lab.rgba(c.tint, 0)); ctx.fillStyle = gr; ctx.fill();
            g.rrect(ctx, P[0] - 9, P[1] - 7, 18, 14, 3); ctx.fillStyle = 'rgba(14,16,26,.95)'; ctx.fill(); ctx.strokeStyle = c.tint; ctx.lineWidth = 1.3; ctx.stroke();
            g.circle(ctx, P[0], P[1], 3, c.tint);
          });
          ctx.globalAlpha = a * (1 - S.wPaint);
          g.text(ctx, '灰色格子（伞盖底下）：没有相机看到 → 需要补全', cx, A.y + A.h - 6, { align: 'center', size: 12, color: C.fg2 });
          g.text(ctx, '彩色边缘：视角交界，容易出接缝', cx, A.y + A.h - 26, { align: 'center', size: 12, color: C.fg3 });
        }
        if (S.wPaint > .01) {
          ctx.globalAlpha = a * S.wPaint;
          g.text(ctx, grow < 1 ? '颜色与形状一起去噪…' : '每个角度都一致 · 没有看不到的地方', cx, A.y + A.h - 6, { align: 'center', size: 12, color: C.fg2 });
        }
        ctx.globalAlpha = 1;
        api.cap.textContent = S.paint ? '原生纹理 · 颜色在 3D 里直接生成' : '多视图投影 · 4 台“投影仪”';
      }
    };

    function drawCloud(cam, tN, alpha) {
      const pts = CLOUD.map(c => {
        const p = [Lab.lerp(c.p[0], c.e[0], tN), Lab.lerp(c.p[1], c.e[1], tN), Lab.lerp(c.p[2], c.e[2], tN)];
        const q = cam.proj(p), nv = cam.rotN(c.n);
        return { q, c, face: nv[2] };
      }).sort((x, y) => x.q[2] - y.q[2]);
      ctx.globalCompositeOperation = 'lighter';
      for (const { q, c, face } of pts) {
        const vis = Lab.lerp(face > 0 ? .9 : .22, .6, tN);
        const col = c.col.map(v => Lab.lerp(v, 200, tN * .6) | 0);
        const r = 1.3 + (q[2] + 1.5) * .45;
        ctx.globalAlpha = alpha * vis;
        ctx.fillStyle = `rgb(${col.join(',')})`;
        ctx.beginPath(); ctx.arc(q[0], q[1], Math.max(.6, r), 0, 6.283); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    function drawSlice(cam, alpha) {
      const P0 = cam.proj([SX0, SY1, 0]), P1 = cam.proj([SX1, SY1, 0]), P2 = cam.proj([SX0, SY0, 0]);
      ctx.save(); ctx.globalAlpha = alpha * .92;
      ctx.transform((P1[0] - P0[0]) / SDF_N, (P1[1] - P0[1]) / SDF_N, (P2[0] - P0[0]) / SDF_N, (P2[1] - P0[1]) / SDF_N, P0[0], P0[1]);
      ctx.imageSmoothingEnabled = true; ctx.drawImage(sdfImg, 0, 0);
      ctx.restore();
      // slice frame
      const P3 = cam.proj([SX1, SY0, 0]);
      ctx.globalAlpha = alpha; ctx.beginPath(); ctx.moveTo(P0[0], P0[1]); ctx.lineTo(P1[0], P1[1]); ctx.lineTo(P3[0], P3[1]); ctx.lineTo(P2[0], P2[1]); ctx.closePath();
      ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1;
    }
    return S;
  },
});
