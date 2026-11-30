/* 10 · 注意力 — running example: 小猫坐在垫子上，它很舒服 (hand-designed Q/K/V, live dot products + softmax) */
(() => {
const L = Lab;
const T = ['小猫', '坐', '在', '垫子', '上', '，', '它', '很', '舒服'];
const N = T.length, D = 4;
// head 0 (“指代 / 语义”) — hand-made 4-dim vectors: [动物, 地点, 动作, 虚]
const K0 = [[3, 0, 0, .2], [0, 0, 2, .2], [0, 0, 0, 1], [0, 2.6, 0, .2], [0, .6, 0, 1], [0, 0, 0, .6], [1.2, 0, 0, .4], [0, 0, 0, 1], [0, 0, 1.2, .3]];
const Q0 = [[0, 0, 0, 1], [1.6, 0, .3, 0], [0, .3, 1.2, 0], [0, .4, 1.4, 0], [0, 1.6, 0, 0], [0, 0, 0, 1], [2, 0, 0, .2], [.8, 0, 0, .5], [1.3, .3, .5, 0]];
const DIMS = ['动物', '地点', '动作', '虚词'];
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const HEADS = [
  { name: '指代 · 语义', score: (i, j) => dot(Q0[i], K0[j]) },
  { name: '前一个词', score: (i, j) => j === i - 1 ? 3.6 : j === i ? 1 : 0 },
  { name: '找地点', score: (i, j) => [0, .2, 1.4, 3.2, 2.2, 0, 0, 0, 0][j] + (j === i ? .6 : 0) },
];
const VCOL = ['#6fe3f0', '#ffd36e', '#b79bff', '#8fb2ff', '#c4b5ff', '#9aa3b8', '#eef0f7', '#9aa3b8', '#ff9474'];
const hex = c => { const n = parseInt(c.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const scores = (h, i) => Array.from({ length: N }, (_, j) => j <= i ? HEADS[h].score(i, j) : -Infinity);
const attn = (h, i) => { const s = scores(h, i).map(v => v / Math.sqrt(D)); const m = Math.max(...s.filter(isFinite)); const e = s.map(v => isFinite(v) ? Math.exp(v - m) : 0); const z = e.reduce((a, b) => a + b, 0); return e.map(v => v / z); };

Lab.chapter('attention', {
  learn: ['每个词都在提问', 'Q · K 打分', 'softmax 变比例', '按比例搬运 V', '多个头 + 遮罩'],
  takeaway: '注意力 = 用点积给每个词打分，softmax 变成比例，再按比例把信息搬过来。整句话因此连成了一张网。',
  steps: [
    {
      title: '“它”指的是谁？',
      body: `<p>读到“它很舒服”时，你立刻知道“它”是小猫。模型也要做同样的事：每个词都回头看一遍前面的词，问一句——<b>谁和我有关？</b></p>
             <p>右边的弧线越粗，代表“它”越在意那个词。点下面的词，换一个提问者看看。</p>`,
      key: `${Lab.term('attention')}就是：每个词自己决定该从哪些词那里拿信息。`,
      ui(el, S) { S.qChips.push(Lab.ui.chips(el, { options: T.map((w, i) => ({ value: i, label: w })), value: S.q, onChange: v => S.setQ(v) })); },
    },
    {
      title: '提问 Q，名片 K，用点积对暗号',
      body: `<p>每个词会生成两串数字：一张<b>“提问” Q</b>（我在找什么）和一张<b>“名片” K</b>（我是什么）。</p>
             <p>“它”的提问是“我在找一个动物”；“小猫”的名片上写着“我是动物”。两者做${Lab.term('dot', '点积')}——方向越一致，分数越高。</p>
             ${Lab.formula('\\text{分数}_j = q \\cdot k_j')}`,
      key: '对暗号 = 点积。提问和名片对得上，分数就高。',
      real: 'Q、K、V 都是用输入向量乘上三个不同的权重矩阵得到的，这三个矩阵是训练学出来的。',
    },
    {
      title: '分数 → 除以 √d → softmax',
      body: `<p>分数可大可小，还可能是负数。先除以 ${Lab.tex('\\sqrt{d}')}（向量维度的平方根）把它们缩小，避免差距过于悬殊；再用 ${Lab.term('softmax')} 变成一组加起来是 100% 的比例。</p>
             ${Lab.formula('a_j=\\operatorname{softmax}\\!\\left(\\frac{q\\cdot k_j}{\\sqrt d}\\right)')}
             <p>切换下面三个阶段，看柱子怎么变。</p>`,
      key: '打分只是第一步，softmax 把“分数”变成了“分配多少注意力”。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: '原始分数' }, { value: 1, label: '÷ √d' }, { value: 2, label: 'softmax' }], value: 2, onChange: v => { S.stage = v; } }); },
    },
    {
      title: '按比例，把内容 V 搬过来',
      body: `<p>每个词还有第三串数字：<b>内容 V</b>（我能提供的信息）。“它”按刚才算出的比例，把各个词的 V 加权平均，得到自己的新向量。</p>
             ${Lab.formula('\\text{输出}=\\sum_j a_j\\,v_j')}
             <p>于是“它”的新向量里，大部分是小猫的颜色——它现在“知道”自己指的是小猫了。</p>`,
      key: '注意力的输出 = 别的词内容的加权平均。信息就这样在词与词之间流动。',
    },
    {
      title: '好几个头一起看，而且不许偷看后面',
      body: `<p>一组 Q、K、V 只能关注一种关系。所以模型同时开好几个“头”：有的找指代，有的只看前一个词，有的专找地点。</p>
             <p>右边是整张注意力表：每一行是一个提问的词。右上角是灰的——生成时还不知道后面的词，所以被<b>因果遮罩</b>挡住了。</p>`,
      key: '多头 = 同时从几个角度看句子；遮罩 = 只能看前面，不能偷看答案。',
      real: 'Qwen3-8B 每层有 32 个头、共 36 层，相当于 1,152 个不同的“看法”同时工作。',
      ui(el, S) {
        Lab.ui.seg(el, { options: HEADS.map((h, i) => ({ value: i, label: `头 ${i + 1} · ${h.name}` })), value: 0, onChange: v => { S.head = v; } });
      },
    },
  ],

  setup(api) {
    const { ctx } = api, C = L.C, g = L.g, chip = Lab.tokChip || ((c, x, y, s) => g.text(c, s, x, y, { align: 'center' }));
    const S = { q: 6, head: 0, stage: 2, qChips: [], dA: new Array(N).fill(0), dBar: new Array(N).fill(0), dH: [0, 0, 0], vis: [0, 0, 0, 0, 0], pulse: 0, rects: [], mix: [255, 255, 255] };
    S.setQ = i => { S.q = i; S.pulse = 0; S.qChips.forEach(c => c.set(i)); };

    const onClick = e => {
      const r = api.cv.c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      S.rects.forEach((rc, i) => { if (x > rc[0] && x < rc[0] + rc[2] && y > rc[1] && y < rc[1] + rc[3]) S.setQ(i); });
    };
    const onMove = e => {
      const r = api.cv.c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      api.cv.c.style.cursor = S.rects.some(rc => x > rc[0] && x < rc[0] + rc[2] && y > rc[1] && y < rc[1] + rc[3]) ? 'pointer' : '';
    };
    api.cv.c.addEventListener('click', onClick); api.cv.c.addEventListener('pointermove', onMove);

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile, step = api.step;
      for (let i = 0; i < 5; i++) S.vis[i] = L.damp(S.vis[i], step === i ? 1 : 0, 5, dt);
      S.pulse += dt;
      const head = step === 4 ? S.head : 0;
      const a = attn(head, S.q);
      a.forEach((v, j) => { S.dA[j] = L.damp(S.dA[j], v, 7, dt); });
      // bars for step 2: three stages
      const raw = scores(0, S.q);
      const target = j => j > S.q ? 0 : S.stage === 0 ? raw[j] / 9.5 : S.stage === 1 ? raw[j] / 2 / 9.5 : a[j];
      for (let j = 0; j < N; j++) S.dBar[j] = L.damp(S.dBar[j], step === 2 ? target(j) : 0, 6, dt);

      const sz = mob ? 12 : 17;
      const mtx = S.vis[4];
      // ---- token row
      const rowY = A.y + A.h * (step === 1 ? .32 : step === 2 ? .7 : step === 3 ? .5 : .62) ;
      S.rowY = S.rowY == null ? rowY : L.damp(S.rowY, step === 4 ? A.y + A.h * .1 : rowY, 5, dt);
      const ry = S.rowY;
      const rowW = Math.min(A.w, mob ? A.w : 860), x0 = A.x + (A.w - rowW) / 2, colW = rowW / N;
      const X = j => x0 + (j + .5) * colW;
      S.rects = [];

      // ---- arcs (steps 0,3,4)
      const arcA = Math.max(S.vis[0], S.vis[3]);
      if (arcA > .01) {
        for (let j = 0; j <= S.q; j++) {
          const w = S.dA[j]; if (w < .004) continue;
          const xq = X(S.q), xk = X(j), hgt = j === S.q ? 30 : Math.min(A.h * .4, 30 + Math.abs(xq - xk) * .45);
          const top = ry - sz * 1.3;
          ctx.globalAlpha = arcA * (.25 + .75 * Math.sqrt(w));
          ctx.beginPath();
          if (j === S.q) { ctx.ellipse(xq, top - 14, 9, 14, 0, 0, Math.PI * 2); }
          else { ctx.moveTo(xq, top); ctx.bezierCurveTo(xq, top - hgt, xk, top - hgt, xk, top); }
          const col = VCOL[j];
          ctx.strokeStyle = L.rgba(col, .9); ctx.lineWidth = 1 + w * (mob ? 12 : 20); ctx.lineCap = 'round'; ctx.stroke();
          // V particles flowing key → query (step 3)
          if (S.vis[3] > .02 && j !== S.q) {
            for (let k = 0; k < 4; k++) {
              const u = ((t * .5 + k / 4) % 1), uu = 1 - u;
              const bx = uu ** 3 * xk + 3 * uu * uu * u * xk + 3 * uu * u * u * xq + u ** 3 * xq;
              const by = uu ** 3 * top + 3 * uu * uu * u * (top - hgt) + 3 * uu * u * u * (top - hgt) + u ** 3 * top;
              ctx.globalAlpha = S.vis[3] * Math.min(1, w * 4);
              g.glow(ctx, bx, by, 5 + w * 16, col, .9);
            }
          }
          // percent at arc apex
          if (w > .06 && (step === 0 || step === 3 || step === 4)) {
            ctx.globalAlpha = arcA;
            g.text(ctx, Math.round(w * 100) + '%', (xq + xk) / 2, j === S.q ? top - 38 : top - hgt * .75 - 10, { align: 'center', size: mob ? 10 : 12, font: 'mono', color: C.fg });
          }
        }
        ctx.globalAlpha = 1;
      }

      // ---- token chips
      // mixed colour of the query (step 3)
      const mix = [0, 0, 0]; a.forEach((w, j) => { const c = hex(VCOL[j]); for (let k = 0; k < 3; k++) mix[k] += w * c[k]; });
      for (let k = 0; k < 3; k++) S.mix[k] = L.damp(S.mix[k], mix[k], 4, dt);
      for (let j = 0; j < N; j++) {
        const isQ = j === S.q, masked = j > S.q;
        const alpha = masked ? .3 : 1;
        if (isQ) {
          const pr = (S.pulse * 1.2) % 1;
          ctx.globalAlpha = 1 - pr; g.circle(ctx, X(j), ry, sz * (1.2 + pr * 1.4), null, L.rgba(api.A, .6), 1.2); ctx.globalAlpha = 1;
          g.glow(ctx, X(j), ry, sz * 3.4, S.vis[3] > .3 ? '#' + S.mix.map(v => Math.round(v).toString(16).padStart(2, '0')).join('') : api.A, .35);
        }
        const fill = isQ && S.vis[3] > .05 ? `rgba(${S.mix.map(Math.round).join(',')},${.25 + .45 * S.vis[3]})` : undefined;
        chip(ctx, X(j), ry, T[j], { size: sz, col: isQ ? api.A : VCOL[j], alpha, fill, stroke: isQ ? api.A : undefined });
        g.font(ctx, sz, 'sans', 500);
        const w = Math.max(sz * 2.1, ctx.measureText(T[j]).width + sz * 1.3);
        S.rects.push([X(j) - w / 2, ry - sz * 1.1, w, sz * 2.2]);
      }
      if (S.vis[0] > .02) g.text(ctx, `“${T[S.q]}”在问：前面谁和我有关？`, A.x + A.w / 2, ry + sz * 2.6, { align: 'center', size: mob ? 12 : 14, color: C.fg2, alpha: S.vis[0] });

      // ---- step 1: Q and K vectors, dot products
      if (S.vis[1] > .01) {
        const a1 = S.vis[1], bh = mob ? 34 : 54, bw = mob ? 5 : 8;
        const vec = (v, cx, y, col, scale = 3) => {
          v.forEach((val, k) => {
            const hh = Math.abs(val) / scale * bh, xx = cx + (k - 1.5) * (bw + 3);
            ctx.fillStyle = L.rgba(col, .25 + .7 * Math.min(1, Math.abs(val) / scale));
            g.rrect(ctx, xx - bw / 2, val >= 0 ? y - hh : y, bw, Math.max(1.5, hh), 2); ctx.fill();
          });
          g.line(ctx, cx - 2 * (bw + 3), y, cx + 2 * (bw + 3), y, C.fg4, 1);
        };
        ctx.globalAlpha = a1;
        const kY = ry + sz * 1.6 + bh + 8;
        for (let j = 0; j < N; j++) {
          ctx.globalAlpha = a1 * (j > S.q ? .2 : 1);
          vec(K0[j], X(j), kY, C.cyan);
          if (j <= S.q) {
            const s = dot(Q0[S.q], K0[j]);
            const good = s > 2;
            g.text(ctx, s.toFixed(1), X(j), kY + (mob ? 18 : 26), { align: 'center', size: mob ? 12 : 15, font: 'mono', weight: 500, color: good ? api.A : C.fg3 });
          }
        }
        ctx.globalAlpha = a1;
        g.text(ctx, 'K 名片', x0 - (mob ? 0 : 12), kY - bh / 2, { align: mob ? 'left' : 'right', size: 11.5, color: C.cyan, alpha: mob ? 0 : a1 });
        g.text(ctx, 'q · k =', x0 - (mob ? 0 : 12), kY + (mob ? 18 : 26), { align: 'right', size: 11.5, color: C.fg3, alpha: mob ? 0 : a1 });
        // query vector (big, above)
        const qy = A.y + (mob ? 12 : 20) + bh * 1.3, qx = A.x + A.w / 2;
        ctx.globalAlpha = a1;
        const qbw = bw * 2.2;
        Q0[S.q].forEach((val, k) => {
          const hh = Math.abs(val) / 2.2 * bh, xx = qx + (k - 1.5) * (qbw + 30);
          ctx.fillStyle = L.rgba(C.gold, .3 + .65 * Math.min(1, val / 2));
          g.rrect(ctx, xx - qbw / 2, qy - hh, qbw, Math.max(2, hh), 3); ctx.fill();
          g.text(ctx, DIMS[k], xx, qy + 12, { align: 'center', size: 11, color: C.fg3 });
        });
        g.text(ctx, `“${T[S.q]}”的提问 Q`, qx - 2 * (qbw + 30) - 18, qy - bh * .4, { align: 'right', size: mob ? 11 : 13, color: C.gold, alpha: mob ? 0 : a1 });
        ctx.globalAlpha = 1;
      }

      // ---- step 2: bars morphing raw → scaled → softmax
      if (S.vis[2] > .01) {
        const a2 = S.vis[2], base = ry - sz * 1.6, H = Math.min(A.h * .52, 300);
        ctx.globalAlpha = a2;
        g.line(ctx, x0, base, x0 + rowW, base, C.fg4, 1);
        for (let j = 0; j < N; j++) {
          const v = S.dBar[j], bw = colW * .44, hh = v * H;
          if (j > S.q) continue;
          const grd = ctx.createLinearGradient(0, base - hh, 0, base);
          grd.addColorStop(0, L.rgba(api.A, .95)); grd.addColorStop(1, L.rgba(api.A, .15));
          ctx.fillStyle = grd; g.rrect(ctx, X(j) - bw / 2, base - Math.max(0, hh), bw, Math.max(1, Math.abs(hh)), 4); ctx.fill();
          const label = S.stage === 2 ? Math.round(a[j] * 100) + '%' : S.stage === 0 ? raw[j].toFixed(1) : (raw[j] / 2).toFixed(2);
          g.text(ctx, label, X(j), base - Math.max(0, hh) - 12, { align: 'center', size: mob ? 10 : 12.5, font: 'mono', color: C.fg });
        }
        g.text(ctx, ['原始分数 q·k', '除以 √d = 2', 'softmax：加起来 = 100%'][S.stage], A.x + A.w / 2, base - H - 14, { align: 'center', size: mob ? 12 : 14, color: C.fg2 });
        ctx.globalAlpha = 1;
      }

      // ---- step 3: output composition bar
      if (S.vis[3] > .01) {
        const a3 = S.vis[3], bw = Math.min(A.w * .8, 520), bx = A.x + (A.w - bw) / 2, by = ry + sz * 2.8, bh = mob ? 16 : 22;
        ctx.globalAlpha = a3;
        let cx = bx;
        a.forEach((w, j) => { if (w < .001) return; ctx.fillStyle = L.rgba(VCOL[j], .85); ctx.fillRect(cx, by, w * bw, bh); if (w > .09) g.text(ctx, T[j], cx + w * bw / 2, by + bh / 2 + 1, { align: 'center', size: mob ? 10 : 12, color: '#0a0b12', weight: 500 }); cx += w * bw; });
        ctx.strokeStyle = C.fg4; g.rrect(ctx, bx, by, bw, bh, 3); ctx.stroke();
        g.text(ctx, `“${T[S.q]}”的新向量 = ${a.map((w, j) => [w, j]).filter(p => p[0] > .06).sort((p, q) => q[0] - p[0]).map(([w, j]) => `${Math.round(w * 100)}% ${T[j]}`).join(' + ')}`, A.x + A.w / 2, by + bh + 20, { align: 'center', size: mob ? 11 : 13, color: C.fg2 });
        ctx.globalAlpha = 1;
      }

      // ---- step 4: attention matrix with causal mask
      if (mtx > .01) {
        const avail = A.y + A.h - (ry + sz * 3) - 20;
        const cell = Math.min(mob ? 26 : 42, avail / (N + 1.2), (A.w - 70) / (N + 1));
        const mw = cell * N, mx = A.x + (A.w - mw) / 2 + (mob ? 16 : 24), my = ry + sz * 2.4 + cell * 1.1;
        ctx.globalAlpha = mtx;
        for (let i = 0; i < N; i++) {
          const row = attn(S.head, i);
          g.text(ctx, T[i], mx - 8, my + (i + .5) * cell, { align: 'right', size: mob ? 10 : 12, color: i === S.q ? api.A : C.fg3 });
          g.text(ctx, T[i], mx + (i + .5) * cell, my - 10, { align: 'center', size: mob ? 10 : 12, color: C.fg3 });
          for (let j = 0; j < N; j++) {
            const x = mx + j * cell, y = my + i * cell;
            if (j > i) {
              ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
              ctx.strokeStyle = 'rgba(255,255,255,.13)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 3, y + cell - 3); ctx.lineTo(x + cell - 3, y + 3); ctx.stroke();
            } else {
              ctx.fillStyle = L.rgba(api.A, .1 + .88 * Math.sqrt(row[j])); g.rrect(ctx, x + 1, y + 1, cell - 2, cell - 2, 3); ctx.fill();
              if (row[j] > .3 && cell > 24) g.text(ctx, Math.round(row[j] * 100), x + cell / 2, y + cell / 2 + 1, { align: 'center', size: 10, font: 'mono', color: '#0a0b12' });
            }
          }
        }
        ctx.strokeStyle = L.rgba(api.A, .9); ctx.lineWidth = 1.5; g.rrect(ctx, mx - 2, my + S.q * cell - 1, mw + 4, cell + 2, 5); ctx.stroke();
        g.text(ctx, '被遮罩（未来的词）', mx + mw - 4, my + cell * 1.5, { align: 'right', size: 11, color: C.fg3 });
        ctx.globalAlpha = 1;
      }

      api.cap.textContent = step === 4 ? `头 ${S.head + 1} · ${HEADS[S.head].name} · 每行是一个提问者 · 数值为示意` : `提问者：“${T[S.q]}” · Q/K/V 为手工设计的示意向量，计算为真实点积 + softmax`;
    };
    return S;
  },
});
})();
