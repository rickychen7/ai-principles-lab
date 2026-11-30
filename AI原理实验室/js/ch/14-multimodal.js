/* 14 · 万物皆 Token — one running example: a moonlit mountain-lake picture */
Lab.chapter('multimodal', {
  learn: ['图片切成 patch', 'patch 排成一句“话”', '对比学习：图文同住一个空间', '一个大脑同时读图和字', '输出也可以是任何模态'],
  takeaway: '多模态的秘密很朴素：先把每种东西都切成 token、放进同一个向量空间，剩下的交给同一个 Transformer。',
  steps: [
    {
      title: '一张图，切成小方块',
      body: `<p>这是一幅“月夜山湖”。把它像切豆腐一样切成 6×6 = 36 个小方块，每块叫一个 ${Lab.term('patch')}。</p>
             <p>每块 40×40 像素、3 个颜色通道，就是 4800 个数字。</p>`,
      key: '对模型来说，图片不是“一幅画”，而是一叠排好队的小方块。',
    },
    {
      title: '方块排成一句“话”',
      body: `<p>把 36 个方块按从左到右、从上到下排成一行，每块乘上同一个矩阵，压成一个向量——就像文字里的每个字查表得到 ${Lab.term('embedding')}。</p>
             <p>于是一张图变成了 36 个 ${Lab.term('token')}。对 Transformer 来说，它和一句 36 个字的话没有区别。</p>`,
      key: '图像 token = 切块 + 展平 + 一次矩阵乘法。这就是 ViT（视觉 Transformer）的全部入口。',
      real: '常见设置是 14×14 或 16×16 像素一块，一张 224×224 的图约 196–256 个 token；高分辨率图会切出上千个。',
    },
    {
      title: '对比学习：让图和字住进同一个空间',
      body: `<p>图像 token 和文字 token 一开始各说各话。${Lab.term('clip', 'CLIP')} 的做法：拿一大批“图片—描述”配对，训练两个编码器，</p>
             <p>让<b>配对的</b>图文向量点积变大（矩阵对角线），<b>不配对的</b>变小。训练久了，“弯月”这几个字和一张月亮的图，就落在空间里的同一处。</p>
             ${Lab.formula('\\mathcal L=-\\ln\\frac{e^{s_{ii}/\\tau}}{\\sum_j e^{s_{ij}/\\tau}}')}`,
      key: '这一步让模型“看懂”图片：图像向量的位置，就是它的意思。',
      real: 'CLIP 用约 4 亿个网上的图文对训练；今天的多模态大模型大多从这类视觉编码器起步。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '训练进度', min: 0, max: 1, step: 0.01, value: 0, fmt: v => Math.round(v * 100) + '%', onInput: v => { S.train = v; S.autoTrain = false; } });
        Lab.ui.button(Lab.ui.row(el), { label: '从头训练一遍', primary: true, onClick: () => { S.train = 0; S.autoTrain = true; } });
        S.trainSlider = el.querySelector('input');
      },
    },
    {
      title: '一个大脑，同时读图和字',
      body: `<p>现在把 9 个图像 token 和问题“图里有什么？”拼成一个序列，交给同一个 ${Lab.term('transformer')}。</p>
             <p>回答时，每个字都用 ${Lab.term('attention')} 回头看：写“月”时，它看的主要是右上角那块；写“山”时，看的是中间一排。</p>`,
      key: '多模态大模型 = 视觉编码器 + 一个小“翻译层” + 语言模型。图像 token 就排在文字前面。',
      ui(el, S) {
        S.chips = Lab.ui.chips(el, { options: S.QUERIES.map((q, i) => ({ value: i, label: `看“${q.label}”在注意谁` })), value: S.q, onChange: v => { S.q = v; S.qAuto = false; } });
      },
    },
    {
      title: '输出，也可以是任何东西',
      body: `<p>既然输入可以是任何模态的 token，输出也一样：</p>
             <p>接一个文字头，它说话；接一个<b>扩散解码器</b>，它画图；接一个<b>音频编解码器</b>，它发声；接一个<b>三维解码器</b>，它长出物体。</p>`,
      key: '同一个“大脑”在中间，两边只是换不同的“耳朵”和“嘴”。',
      real: '有的模型把图像也离散成 token 直接自回归生成，有的让语言模型输出条件再交给扩散模型——两条路今天都在用。',
    },
  ],

  setup(api) {
    const { ctx } = api, C = Lab.C, g = Lab.g;
    const rnd = Lab.rng(5);

    /* ---------- the artwork (offscreen) ---------- */
    const ART = 240, art = document.createElement('canvas'); art.width = art.height = ART;
    (() => {
      const a = art.getContext('2d');
      const sky = a.createLinearGradient(0, 0, 0, ART);
      sky.addColorStop(0, '#120d2e'); sky.addColorStop(.45, '#3a2760'); sky.addColorStop(.62, '#c9737a'); sky.addColorStop(.7, '#f0b57a');
      a.fillStyle = sky; a.fillRect(0, 0, ART, ART);
      for (let i = 0; i < 70; i++) { a.fillStyle = `rgba(255,255,255,${.3 + rnd() * .6})`; a.fillRect(rnd() * ART, rnd() * ART * .5, 1.2, 1.2); }
      // moon (upper right cell)
      const mg = a.createRadialGradient(196, 42, 0, 196, 42, 46); mg.addColorStop(0, 'rgba(255,240,210,.5)'); mg.addColorStop(1, 'rgba(255,240,210,0)');
      a.fillStyle = mg; a.fillRect(140, 0, 100, 100);
      a.fillStyle = '#fff1d6'; a.beginPath(); a.arc(196, 42, 17, 0, 7); a.fill();
      a.fillStyle = '#3a2760'; a.globalAlpha = .9; a.beginPath(); a.arc(204, 36, 15, 0, 7); a.fill(); a.globalAlpha = 1;
      // mountains (middle row)
      const mtn = (pts, c) => { a.beginPath(); a.moveTo(0, 175); pts.forEach(p => a.lineTo(p[0], p[1])); a.lineTo(ART, 175); a.closePath(); a.fillStyle = c; a.fill(); };
      mtn([[0, 140], [40, 110], [75, 128], [118, 84], [160, 122], [200, 100], [240, 130]], '#5a3d74');
      mtn([[0, 160], [30, 136], [70, 150], [110, 120], [150, 146], [190, 132], [240, 156]], '#2c2048');
      // lake (bottom row)
      const lake = a.createLinearGradient(0, 160, 0, ART); lake.addColorStop(0, '#2a2f5e'); lake.addColorStop(1, '#0d1030');
      a.fillStyle = lake; a.fillRect(0, 164, ART, ART - 164);
      for (let i = 0; i < 16; i++) { a.fillStyle = `rgba(255,220,190,${.06 + rnd() * .14})`; a.fillRect(150 + rnd() * 70, 172 + i * 4, 10 + rnd() * 30, 1.2); }
      for (let i = 0; i < 10; i++) { a.fillStyle = 'rgba(160,170,255,.08)'; a.fillRect(rnd() * 140, 175 + rnd() * 60, 20 + rnd() * 40, 1); }
    })();
    // per-patch mean colour → fake 8-d "embedding" bars
    const NG = 6, PS = ART / NG;
    const patchVec = [];
    { const d = art.getContext('2d').getImageData(0, 0, ART, ART).data;
      for (let j = 0; j < NG; j++) for (let i = 0; i < NG; i++) {
        let r = 0, gg = 0, b = 0, n = 0;
        for (let y = j * PS; y < (j + 1) * PS; y += 4) for (let x = i * PS; x < (i + 1) * PS; x += 4) { const k = (y * ART + x) * 4; r += d[k]; gg += d[k + 1]; b += d[k + 2]; n++; }
        r /= n * 255; gg /= n * 255; b /= n * 255;
        patchVec.push(Array.from({ length: 8 }, (_, k) => Math.tanh(Math.sin(k * 1.7 + r * 6) * 1.2 + (k % 3 === 0 ? r : k % 3 === 1 ? gg : b) * 2 - 1)));
      } }

    /* ---------- CLIP mini world: 5 pairs ---------- */
    const PAIRS = [
      { cap: '弯月', col: '#fff1d6', draw: (a, s) => { a.fillStyle = '#fff1d6'; a.beginPath(); a.arc(s * .5, s * .5, s * .28, 0, 7); a.fill(); a.globalCompositeOperation = 'destination-out'; a.beginPath(); a.arc(s * .62, s * .42, s * .25, 0, 7); a.fill(); } },
      { cap: '落日', col: '#ffb37a', draw: (a, s) => { a.fillStyle = '#ffb37a'; a.beginPath(); a.arc(s * .5, s * .62, s * .24, Math.PI, 0); a.fill(); a.fillStyle = 'rgba(255,179,122,.5)'; for (let i = 0; i < 3; i++) a.fillRect(s * .2, s * .68 + i * s * .08, s * .6, s * .03); } },
      { cap: '雪山', col: '#cfd8ff', draw: (a, s) => { a.fillStyle = '#7d86c9'; a.beginPath(); a.moveTo(s * .1, s * .8); a.lineTo(s * .45, s * .25); a.lineTo(s * .9, s * .8); a.fill(); a.fillStyle = '#eef2ff'; a.beginPath(); a.moveTo(s * .33, s * .45); a.lineTo(s * .45, s * .25); a.lineTo(s * .58, s * .47); a.lineTo(s * .45, s * .4); a.fill(); } },
      { cap: '海浪', col: '#6fe3f0', draw: (a, s) => { a.strokeStyle = '#6fe3f0'; a.lineWidth = s * .06; a.lineCap = 'round'; for (let k = 0; k < 3; k++) { a.beginPath(); for (let x = 0; x <= 20; x++) { const px = s * (.15 + .7 * x / 20), py = s * (.35 + k * .17) + Math.sin(x / 20 * 6.28 * 1.5) * s * .05; x ? a.lineTo(px, py) : a.moveTo(px, py); } a.stroke(); } } },
      { cap: '一棵树', col: '#8ff0b8', draw: (a, s) => { a.fillStyle = '#7a5a48'; a.fillRect(s * .46, s * .55, s * .08, s * .28); a.fillStyle = '#8ff0b8'; a.beginPath(); a.arc(s * .5, s * .42, s * .22, 0, 7); a.fill(); a.beginPath(); a.arc(s * .36, s * .52, s * .14, 0, 7); a.fill(); a.beginPath(); a.arc(s * .64, s * .52, s * .14, 0, 7); a.fill(); } },
    ];
    const ICON = 72;
    PAIRS.forEach(p => { const c = document.createElement('canvas'); c.width = c.height = ICON; const a = c.getContext('2d'); p.draw(a, ICON); p.icon = c; });
    const SIM0 = PAIRS.map(() => PAIRS.map(() => .25 + rnd() * .5));
    const EMB0 = PAIRS.map(() => [[rnd() * 2 - 1, rnd() * 2 - 1], [rnd() * 2 - 1, rnd() * 2 - 1]]);
    const EMB1 = PAIRS.map((_, i) => { const a = i / PAIRS.length * Math.PI * 2 + .4; return [Math.cos(a) * .72, Math.sin(a) * .72]; });

    /* ---------- mixed sequence for step 4 ---------- */
    const SEQ = [];
    for (let k = 0; k < 9; k++) SEQ.push({ kind: 'img', cell: k });
    '图里有什么？'.split('').forEach(c => SEQ.push({ kind: 'txt', label: c }));
    '月、山、湖'.split('').forEach(c => SEQ.push({ kind: 'out', label: c }));
    const QUERIES = [
      { label: '什么', idx: 12, boost: { 0: 1, 1: 1, 2: 1.3, 3: 1, 4: 1.2, 5: 1, 6: 1, 7: 1, 8: 1, 9: 2.2 } },
      { label: '月', idx: 15, boost: { 2: 7, 1: 1.2, 12: 1.5, 13: 1.2 } },
      { label: '山', idx: 17, boost: { 3: 3, 4: 4.2, 5: 3, 1: 1, 15: .8 } },
      { label: '湖', idx: 19, boost: { 6: 3, 7: 3.4, 8: 4.2, 17: 1 } },
    ];
    const attnFor = q => {
      const w = SEQ.map((_, j) => j < q.idx ? .25 + (q.boost[j] || 0) : 0);
      const s = w.reduce((a, b) => a + b, 0); return w.map(v => v / s);
    };

    const S = {
      QUERIES, q: 1, qAuto: true, qClock: 0,
      train: 0, autoTrain: true,
      dGrid: 0, dSeq: 0, sc: [1, 0, 0, 0], dAtt: SEQ.map(() => 0),
    };
    S.step = i => { if (i === 2) { S.train = 0; S.autoTrain = true; } if (i === 3) { S.qAuto = true; S.qClock = 0; } };

    const sceneOf = s => s <= 1 ? 0 : s - 1;

    /* ---------- drawing helpers ---------- */
    const drawPatch = (cellIdx, ng, x, y, s, alpha = 1) => {
      const ps = ART / ng, i = cellIdx % ng, j = Math.floor(cellIdx / ng);
      ctx.globalAlpha = alpha; ctx.drawImage(art, i * ps, j * ps, ps, ps, x, y, s, s); ctx.globalAlpha = 1;
    };
    const tokenBox = (x, y, s, stroke, fill) => { g.rrect(ctx, x, y, s, s, Math.min(8, s * .22)); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); } };

    S.frame = (dt, t) => {
      const A = api.area, step = api.step, mob = api.mobile;
      const target = sceneOf(step);
      S.sc = S.sc.map((v, k) => Lab.damp(v, k === target ? 1 : 0, 5, dt));
      S.dGrid = Lab.damp(S.dGrid, step >= 0 ? 1 : 0, 3, dt);
      S.dSeq = Lab.damp(S.dSeq, step >= 1 ? 1 : 0, 2.2, dt);

      /* ===== scene 0: image → patches → sequence ===== */
      if (S.sc[0] > .01) {
        const a0 = S.sc[0];
        // sequence layout first, so the picture can shrink to make room
        const perRow = 12, rows = Math.ceil(36 / perRow);
        const ts = Math.min(mob ? 30 : 46, (A.w - 20) / (perRow * 1.18));
        const gap = ts * .18, rowH = ts + (mob ? 22 : 30);
        const sw = perRow * ts + (perRow - 1) * gap;
        const seqH = rows * rowH + 34, sgap = mob ? 14 : 30;
        const L0 = Math.min(A.w * (mob ? .62 : .52), A.h * (mob ? .7 : .62));
        const AH = mob ? A.h * .84 : A.h;
        const L = Lab.lerp(L0, Math.max(60, Math.min(L0 * .72, AH - seqH - sgap)), S.dSeq);
        const totalH = L + (sgap + seqH) * S.dSeq;
        const ix = A.x + (A.w - L) / 2 - (mob ? 0 : A.w * .12) * (1 - S.dSeq), iy = A.y + Math.max(0, (AH - totalH) / 2);
        // ghost image
        ctx.globalAlpha = a0 * (1 - .82 * S.dSeq); ctx.drawImage(art, ix, iy, L, L); ctx.globalAlpha = 1;
        const sx0 = A.x + (A.w - sw) / 2, sy0 = iy + L + sgap;
        const cell = L / NG;
        for (let k = 0; k < 36; k++) {
          const i = k % NG, j = Math.floor(k / NG);
          const ax = ix + i * cell, ay = iy + j * cell;
          // explode a little apart in step 0 to show the cut
          const ex = (i - 2.5) * 3 * S.dGrid, ey = (j - 2.5) * 3 * S.dGrid;
          const r = Math.floor(k / perRow), c = k % perRow;
          const bx = sx0 + c * (ts + gap), by = sy0 + r * rowH;
          const local = Lab.ease.inOut(Lab.clamp((S.dSeq * 1.5 - k / 36 * .5), 0, 1));
          const x = Lab.lerp(ax + ex, bx, local), y = Lab.lerp(ay + ey, by, local), s = Lab.lerp(cell - 1, ts, local);
          // lift arc
          const lift = Math.sin(local * Math.PI) * 30;
          ctx.save(); ctx.globalAlpha = a0;
          g.rrect(ctx, x, y - lift, s, s, local * Math.min(8, ts * .22)); ctx.clip();
          drawPatch(k, NG, x, y - lift, s, a0);
          ctx.restore();
          if (S.dGrid > .05) { ctx.globalAlpha = a0 * (.35 + .4 * local); g.rrect(ctx, x, y - lift, s, s, local * 6); ctx.strokeStyle = local > .5 ? Lab.rgba(api.A, .6) : 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1; }
          // embedding bars under each token
          if (local > .85) {
            const va = a0 * (local - .85) / .15, vec = patchVec[k], bw = s / 8;
            for (let d = 0; d < 8; d++) {
              const v = vec[d], hgt = Math.abs(v) * (mob ? 9 : 13);
              ctx.fillStyle = Lab.rgba(v > 0 ? api.A : api.A2, .75 * va);
              ctx.fillRect(x + d * bw + .5, y + s + 4 + (v > 0 ? (mob ? 9 : 13) - hgt : (mob ? 9 : 13)), bw - 1, hgt);
            }
          }
        }
        ctx.globalAlpha = a0;
        if (S.dSeq < .5) {
          g.text(ctx, '6 × 6 = 36 个 patch', ix + L / 2, iy + L + 22, { align: 'center', size: 12.5, color: C.fg2, alpha: a0 * (1 - S.dSeq * 2) });
          if (!mob) g.text(ctx, '每块 40×40×3 = 4800 个数', ix + L + 22, iy + cell * .5, { size: 12, color: C.fg3, alpha: a0 * (1 - S.dSeq * 2) });
        } else {
          g.text(ctx, '36 个图像 token · 每个都是一个向量', sx0, sy0 + rows * rowH + 18, { size: 12.5, color: C.fg2, alpha: a0 * (S.dSeq - .5) * 2 });
        }
        ctx.globalAlpha = 1;
      }

      /* ===== scene 1: CLIP ===== */
      if (S.sc[1] > .01) {
        const a1 = S.sc[1];
        if (step === 2 && S.autoTrain) { S.train = Math.min(1, S.train + dt / 5); if (S.trainSlider) { S.trainSlider.value = S.train; S.trainSlider.style.setProperty('--p', S.train * 100 + '%'); S.trainSlider.parentElement.querySelector('output').textContent = Math.round(S.train * 100) + '%'; } }
        const p = Lab.ease.inOut(S.train);
        ctx.globalAlpha = a1;
        const n = PAIRS.length;
        const mw = mob ? A.w * .56 : Math.min(A.w * .5, A.h * .72);
        const cs = mw / (n + 1.1), mx = A.x + (mob ? 0 : A.w * .02) + cs * 1.1, my = A.y + (A.h - cs * (n + 1.1)) / 2 + cs * 1.1;
        // headers
        PAIRS.forEach((pr, i) => {
          ctx.drawImage(pr.icon, mx - cs * 1.05, my + i * cs + cs * .1, cs * .8, cs * .8);
          g.text(ctx, pr.cap, mx + i * cs + cs / 2, my - cs * .35, { align: 'center', size: mob ? 10.5 : 13, color: C.fg2 });
        });
        g.text(ctx, '文字 →', mx + n * cs, my - cs * .85, { align: 'right', size: 11, color: C.fg3 });
        g.text(ctx, '图片 ↓', mx - cs * 1.05, my - cs * .85, { size: 11, color: C.fg3 });
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          const sim = Lab.lerp(SIM0[i][j], i === j ? .95 : .06 + SIM0[i][j] * .1, p);
          const x = mx + j * cs, y = my + i * cs;
          g.rrect(ctx, x + 2, y + 2, cs - 4, cs - 4, 6);
          ctx.fillStyle = Lab.rgba(i === j ? api.A : '#b9c2ff', .06 + sim * (i === j ? .7 : .45)); ctx.fill();
          if (i === j && p > .6) { ctx.strokeStyle = Lab.rgba(api.A, (p - .6) * 2); ctx.lineWidth = 1.2; ctx.stroke(); }
          if (!mob || cs > 28) g.text(ctx, sim.toFixed(2), x + cs / 2, y + cs / 2, { align: 'center', size: mob ? 9.5 : 11.5, font: 'mono', color: sim > .5 ? '#0b0c14' : C.fg3 });
        }
        // embedding space
        const ex0 = mob ? mx + n * cs + 14 : mx + n * cs + Math.max(40, A.w * .07);
        const ew = A.x + A.w - ex0, eh = Math.min(ew, A.h * .8);
        const ecx = ex0 + ew / 2, ecy = A.y + A.h / 2, er = Math.min(ew, eh) / 2 * .92;
        g.circle(ctx, ecx, ecy, er, 'rgba(255,255,255,.015)', 'rgba(255,255,255,.08)', 1);
        g.text(ctx, '共享向量空间', ecx, ecy - er - 12, { align: 'center', size: 12, color: C.fg3 });
        PAIRS.forEach((pr, i) => {
          const [ia, ta] = EMB0[i], c = EMB1[i];
          const off = .09;
          const ip = [Lab.lerp(ia[0], c[0] - off, p), Lab.lerp(ia[1], c[1] - off * .3, p)];
          const tp = [Lab.lerp(ta[0], c[0] + off, p), Lab.lerp(ta[1], c[1] + off * .3, p)];
          const X = v => ecx + v[0] * er * .85, Y = v => ecy - v[1] * er * .85;
          g.line(ctx, X(ip), Y(ip), X(tp), Y(tp), Lab.rgba(pr.col, .2 + .5 * p), 1, [3, 3]);
          g.glow(ctx, X(ip), Y(ip), 16, pr.col, .25 + .3 * p);
          const sq = mob ? 4 : 5.5;
          ctx.fillStyle = pr.col; ctx.fillRect(X(ip) - sq, Y(ip) - sq, sq * 2, sq * 2);
          g.circle(ctx, X(tp), Y(tp), sq, '#0b0c14', pr.col, 1.6);
          if (!mob) g.text(ctx, pr.cap, X(tp) + 10, Y(tp) - 8, { size: 11.5, color: Lab.rgba(pr.col, .9) });
        });
        if (!mob) { g.text(ctx, '■ 图片向量   ○ 文字向量', ecx, ecy + er + 16, { align: 'center', size: 11.5, color: C.fg3 }); }
        ctx.globalAlpha = 1;
        api.cap.textContent = `对角线平均相似度 ${(Lab.lerp(.5, .95, p)).toFixed(2)} · 非配对 ${(Lab.lerp(.5, .1, p)).toFixed(2)}`;
      }

      /* ===== scene 2: mixed sequence with attention ===== */
      if (S.sc[2] > .01) {
        const a2 = S.sc[2];
        if (step === 3 && S.qAuto) { S.qClock += dt; if (S.qClock > 2.6) { S.qClock = 0; S.q = (S.q + 1) % QUERIES.length; S.chips && S.chips.set(S.q); } }
        const Q = QUERIES[S.q], att = attnFor(Q);
        S.dAtt = S.dAtt.map((v, j) => Lab.damp(v, att[j], 7, dt));
        ctx.globalAlpha = a2;
        const N = SEQ.length;
        const ts = Math.min(40, (A.w - 10) / (N * 1.14)), gap = ts * .14;
        const sw = N * ts + (N - 1) * gap, sx = A.x + (A.w - sw) / 2;
        const sy = A.y + A.h * (mob ? .7 : .66);
        // reference picture with attention heat
        const L = Math.min(A.h * (mob ? .42 : .38), A.w * .34), px = A.x + (A.w - L) / 2, py = A.y + (mob ? 0 : A.h * .04);
        ctx.drawImage(art, px, py, L, L);
        const c3 = L / 3;
        for (let k = 0; k < 9; k++) {
          const w = S.dAtt[k] / Math.max(...att.slice(0, 9), .01);
          const i = k % 3, j = Math.floor(k / 3);
          ctx.fillStyle = `rgba(5,6,11,${.55 * (1 - w)})`; ctx.fillRect(px + i * c3, py + j * c3, c3, c3);
          if (w > .5) { g.rrect(ctx, px + i * c3 + 1, py + j * c3 + 1, c3 - 2, c3 - 2, 4); ctx.strokeStyle = Lab.rgba(api.A, w); ctx.lineWidth = 1.5; ctx.stroke(); }
        }
        for (let k = 1; k < 3; k++) { g.line(ctx, px + k * c3, py, px + k * c3, py + L, 'rgba(255,255,255,.18)', 1); g.line(ctx, px, py + k * c3, px + L, py + k * c3, 'rgba(255,255,255,.18)', 1); }
        // tokens
        const cx = j => sx + j * (ts + gap) + ts / 2;
        // arcs from query to keys
        const qx = cx(Q.idx);
        for (let j = 0; j < Q.idx; j++) {
          const w = S.dAtt[j]; if (w < .01) continue;
          const x2 = cx(j), hgt = Math.min(A.h * .2, Math.abs(qx - x2) * .45 + 12);
          ctx.beginPath(); ctx.moveTo(qx, sy - 4); ctx.quadraticCurveTo((qx + x2) / 2, sy - 4 - hgt * 1.6, x2, sy - 4);
          ctx.strokeStyle = Lab.rgba(SEQ[j].kind === 'img' ? api.A : api.A2, Math.min(.95, .15 + w * 2.4)); ctx.lineWidth = .6 + w * 14; ctx.lineCap = 'round'; ctx.stroke();
        }
        SEQ.forEach((tk, j) => {
          const x = sx + j * (ts + gap), y = sy;
          const isQ = j === Q.idx, future = j > Q.idx;
          ctx.globalAlpha = a2 * (future ? .25 : 1);
          if (tk.kind === 'img') {
            ctx.save(); g.rrect(ctx, x, y, ts, ts, Math.min(7, ts * .2)); ctx.clip(); drawPatch(tk.cell, 3, x, y, ts); ctx.restore();
            tokenBox(x, y, ts, Lab.rgba(api.A, .5));
          } else {
            tokenBox(x, y, ts, isQ ? '#fff' : Lab.rgba(tk.kind === 'out' ? api.A2 : C.fg, .35), isQ ? Lab.rgba(api.A2, .3) : 'rgba(255,255,255,.04)');
            g.text(ctx, tk.label, x + ts / 2, y + ts / 2 + 1, { align: 'center', size: Math.min(17, ts * .5), color: tk.kind === 'out' ? api.A2 : C.fg, font: 'sc', weight: 500 });
          }
          // weight readout
          if (j < Q.idx && S.dAtt[j] > .04 && ts > 22) g.text(ctx, Math.round(S.dAtt[j] * 100) + '%', x + ts / 2, y + ts + 12, { align: 'center', size: 10, font: 'mono', color: C.fg3 });
        });
        ctx.globalAlpha = a2;
        const bracket = (j0, j1, label, col) => { const x0 = sx + j0 * (ts + gap), x1 = sx + j1 * (ts + gap) + ts, y = sy + ts + (ts > 22 ? 24 : 10); g.line(ctx, x0, y, x1, y, Lab.rgba(col, .6), 1); g.text(ctx, label, (x0 + x1) / 2, y + 12, { align: 'center', size: mob ? 10 : 11.5, color: col }); };
        bracket(0, 8, '图像 token', api.A); bracket(9, 14, '问题', C.fg2); bracket(15, 19, '回答', api.A2);
        g.text(ctx, `正在写“${Q.label}”：它在看谁？`, A.x + A.w / 2, sy - 4 - Math.min(A.h * .2, 150) * .8 - (mob ? 12 : 22), { align: 'center', size: mob ? 12 : 13.5, color: C.fg });
        ctx.globalAlpha = 1;
        api.cap.textContent = '一个 Transformer · 图像 token 与文字 token 共用同一套注意力';
      }

      /* ===== scene 3: any-to-any ===== */
      if (S.sc[3] > .01) {
        const a3 = S.sc[3];
        ctx.globalAlpha = a3;
        const cx = A.x + A.w / 2, cy = A.y + A.h / 2;
        const bw = mob ? 96 : 150, bh = mob ? 150 : 230;
        const ins = ['文字', '图像', '语音', '视频'], outs = ['文字', '图像', '语音', '三维'];
        const outsSub = ['语言头', '扩散解码器', '音频编解码器', '3D 解码器'];
        const lx = A.x + (mob ? 30 : A.w * .1), rx = A.x + A.w - (mob ? 30 : A.w * .1);
        const ys = k => cy + (k - 1.5) * Math.min(mob ? 52 : 104, A.h / 4.4);
        const cols = [C.fg, api.A, '#ffd36e', api.A2];
        ins.forEach((s, k) => {
          const y = ys(k);
          drawIcon(k === 3 ? 'video' : ['text', 'image', 'audio'][k], lx, y, mob ? 13 : 18, cols[k]);
          if (!mob) g.text(ctx, s, lx, y + 40, { align: 'center', size: 12, color: C.fg3 });
          ctx.beginPath(); ctx.moveTo(lx + 26, y); ctx.bezierCurveTo((lx + cx - bw / 2) / 2, y, (lx + cx - bw / 2) / 2, cy, cx - bw / 2, cy + (k - 1.5) * 18);
          ctx.strokeStyle = Lab.rgba(cols[k], .3); ctx.lineWidth = 1.2; ctx.stroke();
          for (let m = 0; m < 3; m++) { const u = (t * .35 + m / 3 + k * .13) % 1; const x = Lab.lerp(lx + 26, cx - bw / 2, u); const yy = Lab.lerp(y, cy + (k - 1.5) * 18, Lab.ease.inOut(u)); g.glow(ctx, x, yy, 7, cols[k], .8); }
        });
        outs.forEach((s, k) => {
          const y = ys(k), oc = [C.fg, api.A, '#ffd36e', api.A][k];
          ctx.beginPath(); ctx.moveTo(cx + bw / 2, cy + (k - 1.5) * 18); ctx.bezierCurveTo((rx + cx + bw / 2) / 2, cy, (rx + cx + bw / 2) / 2, y, rx - 26, y);
          ctx.strokeStyle = Lab.rgba(oc, .3); ctx.lineWidth = 1.2; ctx.stroke();
          for (let m = 0; m < 3; m++) { const u = (t * .35 + m / 3 + k * .21) % 1; const x = Lab.lerp(cx + bw / 2, rx - 26, u); const yy = Lab.lerp(cy + (k - 1.5) * 18, y, Lab.ease.inOut(u)); g.glow(ctx, x, yy, 7, oc, .8); }
          drawIcon(['text', 'image', 'audio', 'cube'][k], rx, y, mob ? 13 : 18, oc, t);
          if (!mob) { g.text(ctx, s, rx, y + 40, { align: 'center', size: 12, color: C.fg2 }); g.text(ctx, outsSub[k], rx, y + 55, { align: 'center', size: 10.5, color: C.fg3 }); }
        });
        // brain block
        g.glow(ctx, cx, cy, bh, api.A, .12);
        g.rrect(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 18); ctx.fillStyle = 'rgba(14,16,26,.92)'; ctx.fill(); ctx.strokeStyle = Lab.rgba(api.A, .5); ctx.lineWidth = 1.2; ctx.stroke();
        for (let l = 0; l < 6; l++) {
          const y = cy - bh / 2 + 22 + l * (bh - 44) / 5, pulse = .5 + .5 * Math.sin(t * 2.4 - l * .8);
          g.rrect(ctx, cx - bw / 2 + 14, y - 5, bw - 28, 10, 5); ctx.fillStyle = Lab.rgba(api.A, .1 + .3 * pulse); ctx.fill();
        }
        g.text(ctx, 'Transformer', cx, cy + bh / 2 + 20, { align: 'center', size: mob ? 13 : 16, font: 'serif', italic: true, color: C.fg });
        g.text(ctx, '同一种 token', cx, cy - bh / 2 - 16, { align: 'center', size: 11.5, color: C.fg3 });
        ctx.globalAlpha = 1;
        api.cap.textContent = '输入：任何模态 → token · 输出：token → 任何模态';
      }

      function drawIcon(kind, x, y, r, col, time = 0) {
        g.circle(ctx, x, y, r + 8, 'rgba(14,16,26,.9)', Lab.rgba(col, .45), 1.1);
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.4;
        if (kind === 'text') g.text(ctx, 'Aa', x, y + 1, { align: 'center', size: r * 1.05, font: 'serif', italic: true, color: col });
        else if (kind === 'image') { g.rrect(ctx, x - r * .7, y - r * .55, r * 1.4, r * 1.1, 3); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - r * .6, y + r * .45); ctx.lineTo(x - r * .1, y - r * .1); ctx.lineTo(x + r * .2, y + r * .2); ctx.lineTo(x + r * .6, y - r * .15); ctx.stroke(); }
        else if (kind === 'audio') { for (let k = -3; k <= 3; k++) { const hh = r * (.25 + .6 * Math.abs(Math.sin(k * 1.3 + (time || 0) * 3))); ctx.fillRect(x + k * r * .22 - 1, y - hh / 2, 2, hh); } }
        else if (kind === 'video') { g.rrect(ctx, x - r * .7, y - r * .5, r * 1.4, r, 3); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - r * .15, y - r * .25); ctx.lineTo(x + r * .3, y); ctx.lineTo(x - r * .15, y + r * .25); ctx.closePath(); ctx.fill(); }
        else if (kind === 'cube') {
          const a = (time || 0) * .8, s = r * .55;
          const P = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]].map(([px, py, pz]) => { const xx = px * Math.cos(a) - pz * Math.sin(a), zz = px * Math.sin(a) + pz * Math.cos(a); const yy = py * .9 + zz * .3; return [x + xx * s, y + yy * s]; });
          [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(([i, j]) => g.line(ctx, P[i][0], P[i][1], P[j][0], P[j][1], col, 1.1));
        }
      }
    };
    return S;
  },
});
