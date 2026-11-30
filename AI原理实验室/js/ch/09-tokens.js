/* 09 · 词与向量 — running example: 小猫坐在垫子上 */
(() => {
const L = Lab;
// tiny vocabulary (ids are arbitrary but fixed)
const VOCAB = ['<pad>', '小猫', '小狗', '猫', '狗', '大猫', '大狗', '鸟', '鱼', '坐', '躺', '跑', '吃', '睡', '跳', '在', '上', '下', '里', '的', '很', '垫子', '沙发', '椅子', '床', '窗台', '地板', '鱼干', '骨头', '牛奶', '米饭', '，', '。', '它', '舒服', '一只', '喜欢'];
const ID = Object.fromEntries(VOCAB.map((w, i) => [w, i + 100]));
// greedy longest-match tokenizer; unknown characters fall back to single-character tokens
const tokenize = s => {
  const out = []; let i = 0; s = s.replace(/\s+/g, '');
  while (i < s.length && out.length < 12) {
    let hit = null;
    for (let n = 3; n >= 1; n--) { const w = s.slice(i, i + n); if (ID[w] != null) { hit = w; break; } }
    if (hit) { out.push({ w: hit, id: ID[hit], known: true }); i += hit.length; }
    else { const c = s[i]; out.push({ w: c, id: 5000 + (c.charCodeAt(0) % 4000), known: false }); i++; }
  }
  return out;
};
// hand-placed 3D meaning space (示意)
const CL = {
  animal: { c: [-1.25, .75, .25], col: '#6fe3f0', name: '动物' },
  place:  { c: [1.25, .55, -.25], col: '#8fb2ff', name: '家具 · 地方' },
  action: { c: [.05, -1.05, .85], col: '#ffd36e', name: '动作' },
  func:   { c: [.35, .15, -1.3], col: '#b79bff', name: '虚词 · 方位' },
  food:   { c: [-1.0, -1.0, -.7], col: '#ff9474', name: '食物' },
};
const WORDS = [
  ['小猫', 'animal', [-.15, -.1, 0]], ['小狗', 'animal', [.1, -.35, .15]], ['大猫', 'animal', [.2, .25, 0]], ['大狗', 'animal', [.45, 0, .15]],
  ['鸟', 'animal', [-.35, .3, -.2]], ['鱼', 'animal', [-.2, -.45, -.4]],
  ['垫子', 'place', [-.2, -.1, .1]], ['沙发', 'place', [.1, .2, .2]], ['椅子', 'place', [.3, -.15, -.1]], ['床', 'place', [-.05, .35, -.25]], ['窗台', 'place', [.35, .3, .2]], ['地板', 'place', [-.3, -.3, -.2]],
  ['坐', 'action', [-.2, .1, 0]], ['躺', 'action', [-.05, .3, .2]], ['跑', 'action', [.3, -.1, -.2]], ['吃', 'action', [-.35, -.3, -.15]], ['睡', 'action', [.1, .35, -.25]], ['跳', 'action', [.35, -.3, .15]],
  ['在', 'func', [0, .1, 0]], ['上', 'func', [.3, -.15, .1]], ['下', 'func', [.3, .2, .2]], ['里', 'func', [-.25, -.2, .15]], ['的', 'func', [-.2, .25, -.15]], ['很', 'func', [.05, -.35, -.2]],
  ['鱼干', 'food', [.1, .2, .1]], ['骨头', 'food', [.3, -.15, -.1]], ['牛奶', 'food', [-.25, .1, -.2]], ['米饭', 'food', [-.05, -.3, .2]],
];
const P3 = {}; WORDS.forEach(([w, k, d]) => { const c = CL[k].c; P3[w] = { p: [c[0] + d[0], c[1] + d[1], c[2] + d[2]], k }; });
// 8-dim embedding: first dims carry the meaning coords, the rest a fixed hash (示意)
const emb = w => {
  let h = 0; for (const ch of w) h = (h * 131 + ch.charCodeAt(0)) >>> 0;
  const r = L.rng(h), p = P3[w] ? P3[w].p : [0, 0, 0];
  return [p[0] * .7, p[1] * .7, p[2] * .7, ...Array.from({ length: 5 }, () => (r() - .5) * 1.1)].map(v => L.clamp(v, -1, 1));
};
const pe = p => { const v = []; for (let i = 0; i < 4; i++) { const f = 1 / Math.pow(1.8, i); v.push(Math.sin(p * f), Math.cos(p * f)); } return v; };
const cellCol = v => v >= 0 ? L.rgba('#ffd36e', .12 + .78 * Math.min(1, v)) : L.rgba('#8fb2ff', .12 + .78 * Math.min(1, -v));

function chip(ctx, x, y, label, o = {}) {
  const g = L.g, size = o.size || 16, hgt = o.h || size * 2.1;
  g.font(ctx, size, 'sans', 500); const w = Math.max(hgt, ctx.measureText(label).width + size * 1.3);
  ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
  g.rrect(ctx, x - w / 2, y - hgt / 2, w, hgt, hgt * .32);
  ctx.fillStyle = o.fill || 'rgba(14,16,26,.9)'; ctx.fill();
  ctx.strokeStyle = o.stroke || L.rgba(o.col || '#6fe3f0', .55); ctx.lineWidth = 1.2; ctx.stroke();
  g.text(ctx, label, x, y + 1, { align: 'center', size, weight: 500, color: o.color || L.C.fg, alpha: o.alpha });
  ctx.globalAlpha = 1; return w;
}
Lab.tokChip = chip;

Lab.chapter('tokens', {
  learn: ['切成 token', '查表变向量', '意思相近 = 距离相近', '再加上位置'],
  takeaway: '文字 → token 编号 → 查表得到向量 → 加上位置。从这里开始，语言就变成了几何。',
  steps: [
    {
      title: '第一步：把句子切成 token',
      body: `<p>模型不认识字。它先用一张固定的词表，把句子切成一块块 ${Lab.term('token')}，每块换成一个编号。</p>
             <p>常见的词整块切；词表里没有的字，就退回一个字一块。试着输入你自己的句子。</p>`,
      key: '对模型来说，“小猫坐在垫子上”只是一串编号：101、109、115、121、116。',
      real: 'Qwen3 的词表约 15 万个 token，一个汉字大约是 1～1.5 个 token。',
      ui(el, S) {
        const inp = Lab.h('input', 'tok-in'); inp.value = S.text; inp.maxLength = 14; inp.placeholder = '输入一句话';
        inp.addEventListener('input', () => S.setText(inp.value || ' '));
        el.appendChild(inp);
        Lab.ui.chips(el, { options: ['小猫坐在垫子上', '一只大狗躺在沙发上', '小猫喜欢吃鱼干', '企鹅在冰上滑'].map(v => ({ value: v, label: v })), value: S.text, onChange: v => { inp.value = v; S.setText(v); } });
      },
    },
    {
      title: '第二步：编号去查一张表',
      body: `<p>模型里有一张大表格：每个编号对应一行数字。拿着编号去取出那一行，就得到这个 token 的 ${Lab.term('embedding')} 向量。</p>
             <p>表里的数字一开始是随机的，训练过程中被慢慢调好——它们也是${Lab.term('weight', '权重')}。</p>`,
      key: '查表 = 用编号取出一行。一个词就变成了一串数字（一个向量）。',
      real: 'Qwen3-8B 的这张表有 15 万行、每行 4096 个数，光这张表就有 6 亿个参数。',
    },
    {
      title: '第三步：意思相近的词，住得也近',
      body: `<p>把每个向量当成空间里的一个点。训练之后，同类的词会自己聚成一团：动物在一边，家具在另一边，动作在下面。</p>
             <p>更神奇的是方向也有意义：从“小猫”到“大猫”的箭头，和从“小狗”到“大狗”的箭头几乎平行。拖动画面可以旋转。</p>`,
      key: '向量之间的距离和方向，编码了词的意思。这是语言变成几何的那一刻。',
      real: '真实的向量有几千维；这里把它压成 3 维来看（示意）。',
    },
    {
      title: '第四步：加上“我排第几”',
      body: `<p>“小猫坐在垫子上”和“垫子坐在小猫上”，token 完全一样，意思却完全不同。所以每个位置还要加一个“位置向量”。</p>
             <p>位置向量用快慢不同的波来写：每个位置在每条波上取一个值，组合起来独一无二。</p>
             ${Lab.formula('\\text{输入}_i=\\text{词向量}(w_i)+\\text{位置向量}(i)')}`,
      key: '词向量说“我是谁”，位置向量说“我在哪”，两者相加才送进模型。',
      real: '现代模型多用 RoPE：不是相加，而是按位置把向量“旋转”一个角度，效果是让注意力只关心两个词的相对距离。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 0, label: '小猫坐在垫子上' }, { value: 1, label: '垫子坐在小猫上' }], value: 0, onChange: v => { S.swap = v; } });
      },
    },
  ],

  setup(api) {
    const { ctx } = api, C = L.C, g = L.g;
    if (!document.getElementById('css-ch09')) {
      const st = document.createElement('style'); st.id = 'css-ch09';
      st.textContent = `.tok-in{width:100%;height:44px;border-radius:12px;border:1px solid var(--hair2);background:rgba(0,0,0,.3);color:var(--fg);font:inherit;font-size:16px;padding:0 14px;outline:none;transition:border-color .3s}.tok-in:focus{border-color:var(--a)}`;
      document.head.appendChild(st);
    }
    const S = { text: '小猫坐在垫子上', toks: [], born: 0, swap: 0, dswap: 0, rot: .6, tilt: -.25, drag: null, vis: [0, 0, 0, 0] };
    S.setText = s => { S.text = s; S.toks = tokenize(s); S.born = performance.now(); };
    S.setText(S.text);

    // drag to rotate the embedding cloud
    const onDown = e => { if (api.step === 2) S.drag = { x: e.clientX, y: e.clientY, r: S.rot, t: S.tilt }; };
    const onMove = e => { if (S.drag) { S.rot = S.drag.r + (e.clientX - S.drag.x) * .008; S.tilt = L.clamp(S.drag.t + (e.clientY - S.drag.y) * .006, -1.2, 1.2); } };
    const onUp = () => { S.drag = null; };
    api.cv.c.addEventListener('pointerdown', onDown); addEventListener('pointermove', onMove); addEventListener('pointerup', onUp);
    S.destroy = () => { removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile, step = api.step;
      for (let i = 0; i < 4; i++) S.vis[i] = L.damp(S.vis[i], step === i ? 1 : 0, 5, dt);
      S.dswap = L.damp(S.dswap, S.swap, 6, dt);
      const toks = S.toks, age = (performance.now() - S.born) / 1000;
      const sz = mob ? 13 : 20;

      // ---------- step 0 & 1: chips row (+ table)
      const vChips = Math.max(S.vis[0], S.vis[1]);
      if (vChips > .01) {
        ctx.globalAlpha = vChips;
        const topY = A.y + (S.vis[1] > .5 ? A.h * .1 : A.h * .2);
        if (S.vis[0] > .02) g.text(ctx, `“${S.text}”`, A.x + A.w / 2, topY, { align: 'center', size: mob ? 22 : 34, font: 'sc', weight: 500, color: C.fg, alpha: S.vis[0] * vChips });
        // measure chips
        g.font(ctx, sz, 'sans', 500);
        const ws = toks.map(tk => Math.max(sz * 2.1, ctx.measureText(tk.w).width + sz * 1.3));
        const gap = mob ? 6 : 12, total = ws.reduce((a, b) => a + b, 0) + gap * (toks.length - 1);
        const sc = Math.min(1, A.w / (total + 10));
        let x = A.x + A.w / 2 - total * sc / 2;
        const chipY = topY + (S.vis[1] > .5 ? 0 : (mob ? 56 : 90)) * (1 - S.vis[1]) + (S.vis[1] > .5 ? 0 : 0);
        const cy = L.lerp(topY + (mob ? 56 : 96), topY, S.vis[1]);
        const centers = [];
        toks.forEach((tk, i) => {
          const a = L.clamp((age - i * .09) / .45, 0, 1), e = L.ease.out(a);
          const cx = x + ws[i] * sc / 2; centers.push(cx);
          ctx.save(); ctx.translate(cx, cy + (1 - e) * 14); ctx.scale(sc, sc);
          chip(ctx, 0, 0, tk.w, { size: sz, col: tk.known ? api.A : C.rose, alpha: e * vChips });
          ctx.restore();
          ctx.globalAlpha = e * vChips * (1 - S.vis[1] * .3);
          g.text(ctx, String(tk.id), cx, cy + sz * 2 * sc + 4, { align: 'center', size: mob ? 10.5 : 12.5, font: 'mono', color: tk.known ? api.A : C.rose });
          if (S.vis[0] > .02 && !mob) {
            ctx.globalAlpha = e * S.vis[0] * .5;
            g.line(ctx, cx, topY + 30, cx, cy - sz * 1.2, C.fg4, 1, [2, 4]);
          }
          ctx.globalAlpha = vChips;
          x += (ws[i] + gap) * sc;
        });
        if (S.vis[0] > .02 && toks.some(t => !t.known)) g.text(ctx, '红色 = 词表里没有，退回单字', A.x + A.w / 2, cy + sz * 2 + 34, { align: 'center', size: 12, color: C.rose, alpha: S.vis[0] * .8 });

        // ---------- table
        if (S.vis[1] > .02) {
          const a1 = S.vis[1];
          const uniq = [...new Map(toks.filter(t => t.known).map(t => [t.w, t])).values()];
          const filler = ['小狗', '沙发', '跑', '鱼干', '很', '鸟'].filter(w => !uniq.some(u => u.w === w));
          const rows = [...uniq, ...filler.map(w => ({ w, id: ID[w], known: true, filler: true }))].slice(0, mob ? 7 : 9).sort((p, q) => p.id - q.id);
          const tY = cy + sz * 2 + (mob ? 34 : 54), rowH = Math.min(mob ? 22 : 34, (A.y + A.h - tY - 10) / rows.length);
          const cellW = Math.min(mob ? 22 : 34, (A.w * .62) / 8);
          const tw = 54 + 54 + cellW * 8, tx = A.x + A.w / 2 - tw / 2;
          rows.forEach((r, i) => {
            const y = tY + i * rowH, hot = !r.filler;
            ctx.globalAlpha = a1 * (hot ? 1 : .35);
            g.text(ctx, String(r.id), tx, y + rowH / 2, { size: mob ? 10 : 12, font: 'mono', color: hot ? api.A : C.fg3 });
            g.text(ctx, r.w, tx + 50, y + rowH / 2, { size: mob ? 12 : 14, color: hot ? C.fg : C.fg3 });
            const v = emb(r.w);
            v.forEach((val, k) => { ctx.fillStyle = cellCol(val); g.rrect(ctx, tx + 108 + k * cellW, y + 2, cellW - 3, rowH - 4, 3); ctx.fill(); });
            if (hot) {
              ctx.strokeStyle = L.rgba(api.A, .7); ctx.lineWidth = 1.2; g.rrect(ctx, tx - 8, y, tw + 14, rowH, 6); ctx.stroke();
              // connect from chip
              const ti = toks.findIndex(tk => tk.w === r.w);
              if (ti >= 0 && !mob) {
                ctx.globalAlpha = a1 * .35;
                ctx.beginPath(); ctx.moveTo(centers[ti], cy + sz * 2 + 12);
                ctx.bezierCurveTo(centers[ti], y, tx - 40, y + rowH / 2, tx - 10, y + rowH / 2);
                ctx.strokeStyle = api.A; ctx.lineWidth = 1; ctx.stroke();
              }
            }
          });
          ctx.globalAlpha = a1;
          g.text(ctx, '编号', tx, tY - 14, { size: 11, color: C.fg3 }); g.text(ctx, '词', tx + 50, tY - 14, { size: 11, color: C.fg3 });
          g.text(ctx, '向量（8 个数，示意）', tx + 108, tY - 14, { size: 11, color: C.fg3 });
        }
        ctx.globalAlpha = 1;
      }

      // ---------- step 2: rotating embedding cloud
      if (S.vis[2] > .01) {
        const a2 = S.vis[2];
        if (!S.drag) S.rot += dt * .18;
        const cx = A.x + A.w / 2, cy = A.y + A.h / 2, R = Math.min(A.w, A.h) * (mob ? .3 : .27);
        const cr = Math.cos(S.rot), sr = Math.sin(S.rot), ct = Math.cos(S.tilt), st = Math.sin(S.tilt);
        const proj = p => {
          let x = p[0] * cr + p[2] * sr, z = -p[0] * sr + p[2] * cr, y = p[1];
          const y2 = y * ct - z * st, z2 = y * st + z * ct;
          const f = 3.2 / (3.2 + z2); return [cx + x * R * f, cy - y2 * R * f, z2, f];
        };
        // axes
        ctx.globalAlpha = a2 * .25;
        [[1.8, 0, 0], [0, 1.8, 0], [0, 0, 1.8]].forEach(e => { const p0 = proj(e.map(v => -v)), p1 = proj(e); g.line(ctx, p0[0], p0[1], p1[0], p1[1], C.fg4, 1, [2, 5]); });
        // cluster halos
        Object.values(CL).forEach(cl => { const p = proj(cl.c); ctx.globalAlpha = a2; g.glow(ctx, p[0], p[1], R * .55 * p[3], cl.col, .1); });
        const inSent = new Set(S.toks.map(t => t.w));
        const pts = WORDS.map(([w]) => ({ w, k: P3[w].k, q: proj(P3[w].p) })).sort((a, b) => b.q[2] - a.q[2]);
        // analogy arrows
        ctx.globalAlpha = a2 * .9;
        [['小猫', '大猫'], ['小狗', '大狗']].forEach(([s, e]) => { const p = proj(P3[s].p), q = proj(P3[e].p); g.arrow(ctx, p[0], p[1], q[0], q[1], C.gold, 1.4, 7); });
        pts.forEach(({ w, k, q }) => {
          const col = CL[k].col, hot = inSent.has(w), depth = L.clamp((q[3] - .7) / .6, 0, 1);
          ctx.globalAlpha = a2 * (.35 + .65 * depth);
          if (hot) g.glow(ctx, q[0], q[1], 22, col, .55);
          g.circle(ctx, q[0], q[1], (hot ? 4.5 : 3) * q[3], col);
          g.text(ctx, w, q[0] + 8, q[1] - 1, { size: (mob ? 11 : 13) * (hot ? 1.1 : 1), color: hot ? C.fg : C.fg2, weight: hot ? 500 : 400 });
        });
        // legend
        ctx.globalAlpha = a2;
        Object.values(CL).forEach((cl, i) => {
          const lx = A.x + (mob ? 4 : 8) + (mob ? (i % 3) * 100 : 0), ly = A.y + A.h - (mob ? 30 - Math.floor(i / 3) * 16 : 100 - i * 20);
          g.circle(ctx, lx + 4, ly, 3.5, cl.col); g.text(ctx, cl.name, lx + 14, ly, { size: 11.5, color: C.fg3 });
        });
        ctx.globalAlpha = 1;
      }

      // ---------- step 3: position waves + vector sum
      if (S.vis[3] > .01) {
        const a3 = S.vis[3];
        const words = ['小猫', '坐', '在', '垫子', '上'];
        const order = [0, 1, 2, 3, 4];
        // swapped sentence: 垫子 坐 在 小猫 上
        const slotOf = w => { const base = words.indexOf(w); if (w === '小猫') return L.lerp(0, 3, S.dswap); if (w === '垫子') return L.lerp(3, 0, S.dswap); return base; };
        const n = 5, colW = A.w / n;
        const waveTop = A.y + A.h * .04, waveH = A.h * (mob ? .3 : .34);
        // waves
        for (let k = 0; k < 4; k++) {
          const f = 1 / Math.pow(1.8, k), y0 = waveTop + (k + .5) * waveH / 4, amp = waveH / 9.5;
          ctx.globalAlpha = a3 * .55; ctx.beginPath();
          for (let px = 0; px <= A.w; px += 4) { const p = px / colW - .5; const yy = y0 - Math.sin(p * f) * amp; px ? ctx.lineTo(A.x + px, yy) : ctx.moveTo(A.x + px, yy); }
          ctx.strokeStyle = L.rgba(api.A2, .5); ctx.lineWidth = 1.2; ctx.stroke();
          for (let p = 0; p < n; p++) { ctx.globalAlpha = a3; g.circle(ctx, A.x + (p + .5) * colW, y0 - Math.sin(p * f) * amp, 3, api.A2); }
        }
        ctx.globalAlpha = a3;
        for (let p = 0; p < n; p++) g.text(ctx, `位置 ${p}`, A.x + (p + .5) * colW, waveTop + waveH + 10, { align: 'center', size: 11, font: 'mono', color: C.fg3 });
        // vectors per token
        const vy = waveTop + waveH + (mob ? 30 : 44), cell = Math.min(mob ? 9 : 16, (A.y + A.h - vy - (mob ? 30 : 50)) / 8 / 1), cw = Math.min(colW * .22, mob ? 12 : 22);
        words.forEach((w, i) => {
          const slot = slotOf(w), x = A.x + (slot + .5) * colW;
          const e = emb(w), p = pe(slot), sum = e.map((v, k) => L.clamp(v + p[k] * .6, -1, 1));
          chip(ctx, x, vy, w, { size: mob ? 11 : 14, col: api.A, alpha: a3 });
          const top = vy + (mob ? 18 : 26);
          [[e, -1.15], [p.map(v => v * .6), 0], [sum, 1.15]].forEach(([vec, off], c) => {
            vec.forEach((val, k) => { ctx.globalAlpha = a3; ctx.fillStyle = cellCol(val); g.rrect(ctx, x + off * cw - cw / 2, top + k * cell, cw - 2, cell - 2, 2); ctx.fill(); });
          });
          ctx.globalAlpha = a3 * .8;
          const yb = top + 8 * cell + 10;
          if (!mob || i === 0) {
            g.text(ctx, '词', x - 1.15 * cw, yb, { align: 'center', size: 10, color: C.fg3 });
            g.text(ctx, '+位', x, yb, { align: 'center', size: 10, color: C.fg3 });
            g.text(ctx, '=', x + 1.15 * cw, yb, { align: 'center', size: 10, color: C.fg3 });
          }
        });
        ctx.globalAlpha = 1;
      }

      api.cap.textContent = step === 0 ? `${toks.length} 个 token` : step === 1 ? 'embedding 查表 · 数值为示意' : step === 2 ? '意义空间 · 3D 示意 · 可拖动旋转' : '输入 = 词向量 + 位置向量 · 示意';
    };
    return S;
  },
});
})();
