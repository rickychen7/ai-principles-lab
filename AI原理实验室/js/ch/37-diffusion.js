/* 从噪声到图像 — rectified flow on a 2D toy dataset, computed for real.
   Each point is one "image". The denoiser is the exact optimum for this finite dataset:
   x̂0(x_t) = Σ w_i x0_i,  w_i ∝ exp(−|x_t − (1−t)x0_i|² / 2t²),  v̂ = (x_t − x̂0) / t   */
Lab.chapter('diffusion', {
  learn: ['一张图 = 高维空间里的一个点', '加噪：x_t = (1−t)x₀ + tε', '学会往回走的方向', '从噪声里长出图像', '提示词引导 CFG'],
  takeaway: '生成一张图，就是从纯噪声出发，沿着模型预测的方向一小步一小步走回“像图片的地方”。',
  steps: [
    {
      title: '每一张图，都是空间里的一个点',
      body: `<p>一张 512×512 的彩色图有约 79 万个数字，可以看成 79 万维空间里的<b>一个点</b>。所有“像样的图片”只挤在这个空间里很小的一片区域。</p>
             <p>右边把它缩小到 2 维，好让你看见：每个亮点代表一张训练图片。<span class="hl">紫色</span>一类是“圆环”，<span class="hl2">粉色</span>一类是“螺旋”。</p>`,
      key: `生成图片 = 在这个空间里，找到一个落在“好图片区域”里的新点。 加噪与去噪的数学，见第 ${Lab.byId['gaussian-noise'].n}、${Lab.byId['denoise-math'].n} 章。`,
    },
    {
      title: '弄脏很容易：一点点混进噪声',
      body: `<p>取一张图 x₀，再取一份纯随机噪声 ε，按比例 t 混在一起。t = 0 是原图，t = 1 是纯噪声。</p>
             ${Lab.formula('x_t=(1-t)\\,x_0+t\\,\\varepsilon')}
             <p>拖动 t：每个点沿着一条<b>直线</b>滑向噪声。到 t = 1 时，圆环和螺旋都化成了一团看不出形状的雾。</p>`,
      key: '加噪不需要学习，就是一行公式。难的是反过来。',
      ui(el, S) {
        S.tSlider = Lab.ui.slider(el, { label: '噪声比例 t', min: 0, max: 1, step: 0.01, value: S.tNoise, fmt: v => v.toFixed(2), onInput: v => { S.tNoise = v; S.autoNoise = false; } });
        Lab.ui.button(Lab.ui.row(el), { label: '自动播放', onClick: () => { S.autoNoise = true; } });
      },
    },
    {
      title: '学会往回走的方向',
      body: `<p>模型的任务：看到一个带噪的点 x_t，猜出“往哪边走能回到干净的图”。这个方向叫速度 v。</p>
             ${Lab.formula('\\hat v(x_t,t)=\\frac{x_t-\\hat x_0}{t},\\qquad \\hat x_0=\\textstyle\\sum_i w_i\\,x_0^{(i)}')}
             <p>右边的箭头是<b>真实算出来的</b>最优方向：对所有训练图按“有多可能是它”加权平均。t 大时箭头只指向整体中心；t 小时箭头精确指向最近的形状。</p>`,
      key: '神经网络在训练里学的，就是这片箭头场。损失就是猜的速度和真实速度 ε − x₀ 的平方误差。',
      ui(el, S) {
        S.tField = Lab.ui.slider(el, { label: '在哪个噪声比例下看方向 t', min: 0.05, max: 1, step: 0.01, value: S.tArrow, fmt: v => v.toFixed(2), onInput: v => { S.tArrow = v; } });
      },
    },
    {
      title: '从一团噪声，走回一张图',
      body: `<p>生成时：先撒一把纯噪声点，然后反复执行“看箭头、走一小步”，t 从 1 走到 0。</p>
             ${Lab.formula('x\\;\\leftarrow\\;x-\\Delta t\\cdot\\hat v(x,t)')}
             <p>步数越多越精细；步数太少，点会落在两个形状之间的“模糊地带”——这就是少步生成容易糊的原因。</p>`,
      key: '同一个模型，换一把随机噪声，就生成一张新图。',
      real: 'Stable Diffusion 3 在 VAE 压缩出的 16 通道“潜空间”里做这件事，通常走 20–50 步。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 3, label: '3 步' }, { value: 8, label: '8 步' }, { value: 25, label: '25 步' }, { value: 60, label: '60 步' }], value: S.nSteps, onChange: v => { S.nSteps = v; S.startGen(); } });
        Lab.ui.button(Lab.ui.row(el), { label: '换一把噪声，再生成', primary: true, onClick: () => S.startGen() });
      },
    },
    {
      title: '用提示词指路：CFG',
      body: `<p>现在告诉模型“我要圆环”。它同时算两个方向：<b>带提示词</b>的 v_c 和<b>不带提示词</b>的 v_u，再把差值放大 w 倍。</p>
             ${Lab.formula('v=v_u+w\\,(v_c-v_u)')}
             <p>w = 0 时不听提示词，两种形状都会出现；w = 1 时乖乖听话；w 更大时，点被推得更“典型”，挤向形状的核心。这就是 ${Lab.term('cfg')}。</p>`,
      key: '提示词不是“画”出来的，而是把箭头场掰向某一类图片。',
      real: 'SD3 用两个 CLIP 加一个 T5 编码提示词，文字 token 和图像 token 在同一个注意力里互相看；常用 w ≈ 4–7。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 0, label: '提示词：圆环' }, { value: 1, label: '提示词：螺旋' }], value: S.cls, onChange: v => { S.cls = v; S.startGen(); } });
        Lab.ui.slider(el, { label: '引导强度 w', min: 0, max: 4, step: 0.1, value: S.w, fmt: v => v.toFixed(1), onInput: v => { S.w = v; clearTimeout(S._wt); S._wt = setTimeout(() => S.startGen(), 180); } });
        Lab.ui.button(Lab.ui.row(el), { label: '再生成', primary: true, onClick: () => S.startGen() });
      },
    },
  ],

  setup(api) {
    const { ctx } = api, C = Lab.C, g = Lab.g;
    const rnd = Lab.rng(11);
    const COL = [api.A, api.A2];

    /* ---------- dataset: ring (class 0) + spiral (class 1) ---------- */
    const DATA = []; // {x,y,c}
    const NPER = 160;
    for (let i = 0; i < NPER; i++) {
      const a = rnd() * Math.PI * 2, r = 0.82 + Lab.gauss(rnd) * 0.035;
      DATA.push({ x: -1.25 + Math.cos(a) * r, y: Math.sin(a) * r, c: 0 });
    }
    for (let i = 0; i < NPER; i++) {
      const s = Math.sqrt(rnd()) * 1, a = s * 3.4 * Math.PI, r = 0.08 + s * 0.84;
      DATA.push({ x: 1.25 + Math.cos(a) * r + Lab.gauss(rnd) * 0.02, y: Math.sin(a) * r + Lab.gauss(rnd) * 0.02, c: 1 });
    }
    const EPS = DATA.map(() => [Lab.gauss(rnd), Lab.gauss(rnd)]);

    /** optimal denoiser: returns [vx, vy, p(class1)] ; cls = -1 → all data */
    const velocity = (x, y, t, cls) => {
      const a = 1 - t, inv = 1 / (2 * t * t);
      let m = -Infinity;
      const n = DATA.length, lw = velocity.buf || (velocity.buf = new Float64Array(n));
      for (let i = 0; i < n; i++) {
        const d = DATA[i];
        if (cls >= 0 && d.c !== cls) { lw[i] = -Infinity; continue; }
        const dx = x - a * d.x, dy = y - a * d.y;
        const l = -(dx * dx + dy * dy) * inv; lw[i] = l; if (l > m) m = l;
      }
      let s = 0, sx = 0, sy = 0, s1 = 0;
      for (let i = 0; i < n; i++) {
        if (lw[i] === -Infinity) continue;
        const w = Math.exp(lw[i] - m); s += w; sx += w * DATA[i].x; sy += w * DATA[i].y; if (DATA[i].c) s1 += w;
      }
      const hx = sx / s, hy = sy / s;
      return [(x - hx) / t, (y - hy) / t, s1 / s];
    };

    const S = {
      tNoise: 0, autoNoise: true, tArrow: 0.45, nSteps: 25, cls: 0, w: 1,
      dNoise: 0, dField: 0, dGen: 0, dData: 1,
    };

    /* ---------- arrow field cache ---------- */
    let field = null, fieldKey = '';
    const buildField = (V, t) => {
      const key = `${t.toFixed(3)}|${V.w | 0}|${V.h | 0}`;
      if (key === fieldKey) return;
      fieldKey = key; field = [];
      const nx = api.mobile ? 17 : 26, ny = Math.round(nx * 4 / 5.6);
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const x = -2.8 + 5.6 * (i + .5) / nx, y = -2 + 4 * (j + .5) / ny;
        const v = velocity(x, y, t, -1);
        field.push({ x, y, vx: -v[0], vy: -v[1], p1: v[2] });
      }
    };

    /* ---------- generation (progressive Euler integration) ---------- */
    const NP = api.mobile ? 260 : 420;
    let gen = null;
    S.startGen = () => {
      const r = Lab.rng((Math.random() * 1e9) | 0);
      const P = [];
      for (let i = 0; i < NP; i++) { const x = Lab.gauss(r), y = Lab.gauss(r); P.push({ path: [[x, y, .5]] }); }
      gen = { P, n: api.step >= 4 ? S.nStepsCFG || 30 : S.nSteps, k: 0, clock: 0, cond: api.step >= 4 };
      if (gen.cond) gen.n = 30;
    };
    const advance = () => {
      if (!gen || gen.k >= gen.n) return;
      const t = 1 - gen.k / gen.n, dt = 1 / gen.n;
      for (const p of gen.P) {
        const [x, y] = p.path[p.path.length - 1];
        let vx, vy, pc;
        if (gen.cond) {
          const vu = velocity(x, y, t, -1), vc = velocity(x, y, t, S.cls);
          vx = vu[0] + S.w * (vc[0] - vu[0]); vy = vu[1] + S.w * (vc[1] - vu[1]); pc = vu[2];
        } else { const v = velocity(x, y, t, -1); vx = v[0]; vy = v[1]; pc = v[2]; }
        p.path.push([x - dt * vx, y - dt * vy, pc]);
      }
      gen.k++;
    };

    S.step = (i, prev) => {
      if (i === 1) { S.autoNoise = true; }
      if (i === 3 || i === 4) S.startGen();
    };

    S.frame = (dt, time) => {
      const A = api.area, step = api.step;
      const V = Lab.view(A, -2.8, 2.8, -2, 2, true);
      S.dNoise = Lab.damp(S.dNoise, step === 1 ? 1 : step === 2 ? .35 : 0, 4, dt);
      S.dField = Lab.damp(S.dField, step === 2 ? 1 : step >= 3 ? .28 : 0, 4, dt);
      S.dGen = Lab.damp(S.dGen, step >= 3 ? 1 : 0, 4, dt);
      S.dData = Lab.damp(S.dData, step >= 3 ? .22 : 1, 4, dt);

      // frame + faint grid
      g.dots(ctx, V.x, V.y, V.w, V.h, api.mobile ? 22 : 30);
      g.line(ctx, V.X(-2.8), V.Y(0), V.X(2.8), V.Y(0), 'rgba(255,255,255,.04)', 1);
      g.line(ctx, V.X(0), V.Y(-2), V.X(0), V.Y(2), 'rgba(255,255,255,.04)', 1);

      // noise slider animation in step 1
      if (step === 1 && S.autoNoise) {
        S.tNoise = (Math.sin(time * .7 - Math.PI / 2) + 1) / 2;
        S.tSlider && S.tSlider.set(S.tNoise);
      }
      const tN = step === 1 ? S.tNoise : step === 2 ? S.tArrow : 0;
      S._dispT = Lab.damp(S._dispT == null ? 0 : S._dispT, tN, 7, dt);
      const tD = S._dispT;

      // ---- arrow field
      if (S.dField > .02) {
        const tf = step === 2 ? S.tArrow : Math.max(.08, gen ? 1 - gen.k / gen.n : .5);
        buildField(V, step === 2 ? tf : Math.round(tf * 20) / 20);
        ctx.globalAlpha = S.dField;
        const cell = V.w / (api.mobile ? 17 : 26);
        for (const f of field) {
          const mag = Math.hypot(f.vx, f.vy) || 1e-6;
          const len = Math.min(cell * .92, 6 + Math.log1p(mag) * cell * .5);
          const ux = f.vx / mag, uy = f.vy / mag;
          const col = Lab.mix(COL[0], COL[1], f.p1);
          const x0 = V.X(f.x), y0 = V.Y(f.y);
          g.arrow(ctx, x0 - ux * len / 2, y0 + uy * len / 2, x0 + ux * len / 2, y0 - uy * len / 2, col.replace('rgb', 'rgba').replace(')', ',.8)'), 1.3, 5.5);
        }
        ctx.globalAlpha = 1;
      }

      // ---- dataset (and its noised copy)
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < DATA.length; i++) {
        const d = DATA[i], e = EPS[i];
        const x = (1 - tD) * d.x + tD * e[0], y = (1 - tD) * d.y + tD * e[1];
        const px = V.X(x), py = V.Y(y);
        if (S.dNoise > .05 && step === 1 && i % 3 === 0) {
          ctx.globalAlpha = .12 * S.dNoise;
          g.line(ctx, V.X(d.x), V.Y(d.y), V.X(e[0]), V.Y(e[1]), COL[d.c], .7);
        }
        ctx.globalAlpha = S.dData * (step === 2 ? .55 : 1);
        g.glow(ctx, px, py, 7, COL[d.c], .55);
        g.circle(ctx, px, py, 1.4, '#fff');
      }
      ctx.globalAlpha = 1;

      // ---- generation
      if (S.dGen > .02 && gen) {
        // advance integration at ~ total 2.2 s regardless of steps
        gen.clock += dt;
        const want = Math.min(gen.n, Math.floor(gen.clock / (2.2 / gen.n)) + 1);
        let guard = 0; while (gen.k < want && guard++ < 6) advance();
        const frac = gen.k >= gen.n ? 1 : L01((gen.clock - (gen.k - 1) * (2.2 / gen.n)) / (2.2 / gen.n));
        ctx.globalAlpha = S.dGen;
        ctx.save(); ctx.beginPath(); ctx.rect(V.x - 24, V.y - 24, V.w + 48, V.h + 48); ctx.clip();
        for (const p of gen.P) {
          const n = p.path.length;
          // trail
          ctx.beginPath();
          for (let k = 0; k < n; k++) { const q = p.path[k]; k ? ctx.lineTo(V.X(q[0]), V.Y(q[1])) : ctx.moveTo(V.X(q[0]), V.Y(q[1])); }
          const last = p.path[n - 1], prev = p.path[Math.max(0, n - 2)];
          const x = Lab.lerp(prev[0], last[0], n > 1 ? frac : 1), y = Lab.lerp(prev[1], last[1], n > 1 ? frac : 1);
          ctx.lineTo(V.X(x), V.Y(y));
          const committed = gen.k / gen.n;
          const col = '#fff';
          const cc = Lab.mix(COL[0], COL[1], last[2]);
          ctx.strokeStyle = cc.replace('rgb', 'rgba').replace(')', `,${.08 + .1 * committed})`); ctx.lineWidth = 1; ctx.stroke();
          g.glow(ctx, V.X(x), V.Y(y), 6, committed > .3 ? rgbToHex(cc) : '#dcdcff', .35 + .4 * committed);
          g.circle(ctx, V.X(x), V.Y(y), 1.3, col);
        }
        ctx.restore();
        ctx.globalAlpha = 1;
      }
      ctx.globalCompositeOperation = 'source-over';

      // ---- labels
      const lbl = (s, x, y, c) => g.text(ctx, s, V.X(x), V.Y(y), { align: 'center', size: 12.5, color: c });
      if (S.dData > .5 && step === 0) { lbl('圆环 · 160 张“图”', -1.25, -1.2, COL[0]); lbl('螺旋 · 160 张“图”', 1.25, -1.2, COL[1]); }
      const tShow = step === 1 || step === 2 ? tD : gen ? 1 - Math.min(gen.k, gen.n) / gen.n : 0;
      g.text(ctx, `t = ${tShow.toFixed(2)}`, V.x + V.w, V.y + 6, { align: 'right', size: 13, font: 'mono', color: C.fg2 });
      // t progress bar
      const bw = Math.min(180, V.w * .4), bx = V.x + V.w - bw, by = V.y + 22;
      g.rrect(ctx, bx, by, bw, 3, 1.5); ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fill();
      g.rrect(ctx, bx, by, bw * tShow, 3, 1.5); ctx.fillStyle = api.A; ctx.fill();
      g.text(ctx, '干净', bx, by + 14, { size: 10.5, color: C.fg3 }); g.text(ctx, '纯噪声', bx + bw, by + 14, { size: 10.5, color: C.fg3, align: 'right' });
      if (step >= 4 && gen) g.text(ctx, `提示词：${S.cls ? '螺旋' : '圆环'} · w = ${S.w.toFixed(1)}`, V.x, V.y + 6, { size: 13, color: COL[S.cls] });
      else if (step === 3 && gen) g.text(ctx, `${gen.n} 步 · 第 ${Math.min(gen.k, gen.n)} 步`, V.x, V.y + 6, { size: 13, font: 'mono', color: C.fg2 });

      api.cap.textContent = step >= 2 ? 'v̂ = (x_t − x̂₀) / t · 最优去噪器，在浏览器中实时计算' : 'x_t = (1 − t)·x₀ + t·ε';
    };

    function L01(v) { return Math.max(0, Math.min(1, v)); }
    function rgbToHex(rgb) { const m = rgb.match(/\d+/g); return '#' + m.slice(0, 3).map(v => (+v).toString(16).padStart(2, '0')).join(''); }
    S.resize = () => { fieldKey = ''; };
    return S;
  },
});
