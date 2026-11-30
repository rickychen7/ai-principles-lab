/* 11 · 预测下一个词 — running example: 小猫坐在 ___ (hand-designed logits, real softmax + sampling) */
(() => {
const L = Lab;
const CAND = [['垫子', 3.0], ['沙发', 2.3], ['窗台', 1.9], ['阳光下', 1.6], ['门口', 1.1], ['床上', 1.0], ['键盘上', .55], ['屋顶', .3], ['月亮', -.8], ['冰箱', -1.2]];
// next-token table for the autoregressive demo (示意 logits keyed by the previous token)
const NEXT = {
  '在': { 垫子: 3, 沙发: 2.2, 窗台: 1.8, 阳光下: 1.5, 门口: 1, 键盘上: .6 },
  '垫子': { 上: 4, 里: .6 }, '沙发': { 上: 4, 旁边: 1 }, '窗台': { 上: 3.5, 边: 1 }, '门口': { '，': 2, 晒太阳: 1 },
  '阳光下': { '，': 2, 打盹: 2, 晒太阳: 1.5 }, '键盘上': { '，': 2, 打字: 1 },
  '上': { '，': 2.5, 打盹: 2, 晒太阳: 1.5, 发呆: 1 }, '里': { '，': 2, 打盹: 2 }, '旁边': { '，': 2 }, '边': { '，': 2 },
  '，': { 它: 2.5, 眯着眼: 1.5, 尾巴: 1.2, 一动不动: 1 },
  '它': { 很: 2, 慢慢: 1.5, 睡着了: 1.5 }, '很': { 舒服: 2.5, 安静: 1.5, 开心: 1.2 }, '慢慢': { 睡着了: 2, 闭上眼: 1.5 },
  '眯着眼': { 睡着了: 2, '。': 1.5 }, '尾巴': { 轻轻: 2, 卷着: 1.5 }, '轻轻': { 摇: 2, 晃: 1 },
  '打盹': { '，': 1.5, '。': 2 }, '晒太阳': { '，': 1.5, '。': 2 }, '发呆': { '。': 2, '，': 1 }, '打字': { '。': 2 },
};
const nextOf = w => NEXT[w] || { '。': 3 };
const sample = (p, r) => { let u = r(), c = 0; for (let i = 0; i < p.length; i++) { c += p[i]; if (u <= c) return i; } return p.length - 1; };
const nucleus = (p, top) => { const idx = p.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]); const keep = new Set(); let c = 0; for (const [v, i] of idx) { keep.add(i); c += v; if (c >= top) break; } const q = p.map((v, i) => keep.has(i) ? v : 0); const s = q.reduce((a, b) => a + b, 0); return { q: q.map(v => v / s), keep }; };
const MODELS = [
  { name: 'nanoGPT', sub: `第 ${Lab.byId['mac-train'].n} 章你会亲手训练它`, p: 10.7e6, layers: 6, col: '#8ff0b8' },
  { name: 'GPT-2 Small', sub: '2019', p: 124e6, layers: 12, col: '#6fe3f0' },
  { name: 'Qwen3-8B', sub: '你的 Mac 能跑（4-bit）', p: 8.19e9, layers: 36, col: '#8fb2ff' },
  { name: 'DeepSeek-V4-Pro', sub: '每个 token 只激活 49B', p: 1.6e12, act: 49e9, layers: 61, col: '#b79bff' },
];
const human = n => n >= 1e12 ? (n / 1e12).toFixed(1) + 'T' : n >= 1e9 ? (n / 1e9).toFixed(n >= 1e10 ? 0 : 1) + 'B' : (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + 'M';

Lab.chapter('generate', {
  learn: ['一层 Transformer', '给每个词打分', '温度与 top-p', '一次一个字', '规模'],
  takeaway: '大语言模型 = 一台“下一个词”打分机：算概率、抽一个、接到末尾，再来一次。差别只在于它有多大。',
  steps: [
    {
      title: '一句话穿过一层 Transformer',
      body: `<p>把前两章拼起来：词向量 → ${Lab.term('attention')}（词和词交换信息）→ 前馈网络 FFN（每个词自己消化一下）。每一步的结果都<b>加回</b>原来的向量上，这叫残差连接。</p>
             <p>这一整套叫一层 ${Lab.term('transformer')}。真实模型把它叠几十层。</p>`,
      key: '注意力负责“词与词之间”，FFN 负责“每个词自己”，交替堆叠。',
      real: '研究发现大量事实知识存储在 FFN 的权重里；注意力更多负责“该去哪里找”。',
    },
    {
      title: '最后：给词表里每个词打分',
      body: `<p>最后一层的最后一个向量，会和词表里每个词比一比，得到一个分数，再经过 ${Lab.term('softmax')} 变成概率。</p>
             <p>“小猫坐在”后面，“垫子”最可能，“月亮”几乎不可能。调一调${Lab.term('temperature', '温度')}和 top-p：</p>`,
      key: '温度低 → 更确定、更死板；温度高 → 更平均、更有创意也更容易胡说。top-p 只保留累计概率前 p 的候选。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '温度 T', min: .2, max: 2, step: .05, value: S.T, fmt: v => v.toFixed(2), onInput: v => { S.T = v; } });
        Lab.ui.slider(el, { label: 'top-p', min: .3, max: 1, step: .01, value: S.top, fmt: v => v.toFixed(2), onInput: v => { S.top = v; } });
      },
    },
    {
      title: '然后，抽一个',
      body: `<p>模型不是每次都选第一名，而是按概率<b>抽签</b>。所以同一个问题问两遍，回答可能不一样。</p>
             <p>按下按钮抽签，右边的小点记录每个词被抽中的次数——抽得越多，越接近概率本身。</p>`,
      key: '采样让回答有变化；温度和 top-p 控制变化的幅度。',
      ui(el, S) {
        const r = Lab.ui.row(el);
        Lab.ui.button(r, { label: '抽 1 次', primary: true, onClick: () => S.draw(1) });
        Lab.ui.button(r, { label: '抽 30 次', onClick: () => S.draw(30) });
        Lab.ui.button(r, { label: '清空', onClick: () => { S.tally.fill(0); S.last = -1; } });
      },
    },
    {
      title: '一个字一个字，接下去',
      body: `<p>抽出来的词接到句子末尾，整句再送回模型，预测下一个……直到抽到句号。这就是${Lab.term('autoregressive')}生成。</p>
             <p>按“生成”看它写一句话；换个温度再试几次。</p>`,
      key: '你和 AI 聊天时看到的“打字机效果”，就是这个循环在一圈圈地转。',
      real: '每生成一个字都要把全部权重读一遍，所以生成速度主要取决于内存带宽，而不是算力。',
      ui(el, S) {
        const r = Lab.ui.row(el);
        Lab.ui.button(r, { label: '生成', primary: true, onClick: () => S.gen() });
        Lab.ui.button(r, { label: '重来', onClick: () => S.reset() });
        Lab.ui.seg(el, { options: [{ value: .35, label: '保守 T=0.35' }, { value: 1, label: '正常 T=1' }, { value: 1.8, label: '奔放 T=1.8' }], value: 1, onChange: v => { S.genT = v; } });
      },
    },
    {
      title: '同一台机器，大小差一百万倍',
      body: `<p>从你能在笔记本上训练的 nanoGPT，到 DeepSeek-V4-Pro，原理完全一样：嵌入、注意力、FFN、打分、抽签。</p>
             <p>不同的只是层数、宽度和参数量。点下面的模型，镜头会缩放到它的尺度（圆的面积 = 参数量）。</p>`,
      key: '规模变大，原理不变。下一章讲：读完互联网之后，它怎么变成助手。',
      real: 'DeepSeek-V4-Pro 总共 1.6 万亿参数，但每个 token 只激活其中 490 亿——这叫 MoE（混合专家）。',
      ui(el, S) { S.mChips = Lab.ui.chips(el, { options: MODELS.map((m, i) => ({ value: i, label: m.name })), value: 0, onChange: v => { S.focus = v; } }); },
    },
  ],

  setup(api) {
    const { ctx } = api, C = L.C, g = L.g, chip = Lab.tokChip;
    const rnd = L.rng(42);
    const S = { T: 1, top: 1, tally: new Array(CAND.length).fill(0), last: -1, lastAt: 0, vis: [0, 0, 0, 0, 0], dP: CAND.map(() => 0), focus: 0, zoom: 0, genT: 1, sent: ['小猫', '坐', '在'], born: [], running: false, cur: null, timer: 0 };
    S.born = S.sent.map(() => -10);
    const probs = () => { const p = L.softmax(CAND.map(c => c[1]), S.T); return nucleus(p, S.top); };
    S.draw = n => { const { q } = probs(); for (let k = 0; k < n; k++) { const i = sample(q, rnd); S.tally[i]++; S.last = i; } S.lastAt = performance.now(); };
    S.reset = () => { S.sent = ['小猫', '坐', '在']; S.born = S.sent.map(() => -10); S.running = false; S.cur = null; };
    S.gen = () => { if (S.sent[S.sent.length - 1] === '。' || S.sent.length > 14) S.reset(); S.running = true; S.timer = .2; };
    S.reset();

    const easeLog = (a, b, t) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * t);
    S.scale = 1;

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile, step = api.step;
      for (let i = 0; i < 5; i++) S.vis[i] = L.damp(S.vis[i], step === i ? 1 : 0, 5, dt);

      // ---------- step 0: pipeline
      if (S.vis[0] > .01) {
        const a0 = S.vis[0];
        const nodes = [
          { t: '小猫坐在', s: '输入', kind: 'in' }, { t: 'Embedding', s: '查表 + 位置' },
          { t: '注意力', s: '词 ↔ 词', blk: true }, { t: 'FFN', s: '每个词自己想', blk: true },
          { t: '输出头', s: '和词表比对' }, { t: 'softmax', s: '变成概率' }, { t: '垫子 38%', s: '下一个词', kind: 'out' },
        ];
        const n = nodes.length;
        const pos = nodes.map((_, i) => mob
          ? [A.x + A.w / 2, A.y + 14 + i * (A.h - 28) / (n - 1)]
          : [A.x + 40 + i * (A.w - 80) / (n - 1), A.y + A.h * .5 + (i % 2 ? -1 : 1) * 0]);
        const bw = mob ? 120 : Math.min(118, (A.w - 80) / (n - 1) - 18), bh = mob ? Math.min(34, (A.h - 28) / n - 6) : 64;
        ctx.globalAlpha = a0;
        // transformer block container with stacked shadows (×36)
        const b0 = pos[2], b1 = pos[3];
        const bx = mob ? b0[0] - bw / 2 - 14 : b0[0] - bw / 2 - 18, by = mob ? b0[1] - bh / 2 - 12 : b0[1] - bh / 2 - 46;
        const bW = mob ? bw + 28 : b1[0] - b0[0] + bw + 36, bH = mob ? b1[1] - b0[1] + bh + 24 : bh + 92;
        for (let k = 3; k >= 0; k--) {
          ctx.globalAlpha = a0 * (k ? .18 : 1);
          g.rrect(ctx, bx + k * 7, by - k * 7, bW, bH, 18); ctx.fillStyle = k ? 'rgba(20,24,38,.6)' : 'rgba(14,18,30,.75)'; ctx.fill();
          ctx.strokeStyle = L.rgba(api.A, k ? .25 : .5); ctx.lineWidth = 1; ctx.stroke();
        }
        ctx.globalAlpha = a0;
        g.text(ctx, '× 36 层', bx + bW - 12, by + 16, { align: 'right', size: 12, font: 'mono', color: api.A });
        g.text(ctx, 'Transformer 层', bx + 14, by + 16, { size: 12, color: C.fg3 });
        // residual bypass arcs
        if (!mob) {
          [[2, 3], [3, 4]].forEach(([i, j], k) => {
            const xa = pos[i][0] - bw / 2 - 6, xb = pos[i][0] + bw / 2 + 4;
            ctx.beginPath(); ctx.moveTo(xa, pos[i][1] + bh / 2 + 4); ctx.bezierCurveTo(xa, pos[i][1] + bh / 2 + 34, xb + 10, pos[i][1] + bh / 2 + 34, xb + 10, pos[i][1] + 6);
            ctx.strokeStyle = L.rgba(api.A2, .5); ctx.setLineDash([3, 4]); ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
            g.text(ctx, '+ 加回', (xa + xb) / 2, pos[i][1] + bh / 2 + 30, { align: 'center', size: 10.5, color: L.rgba(api.A2, .9) });
          });
        }
        // connectors + pulses
        for (let i = 0; i < n - 1; i++) {
          const [x1, y1] = pos[i], [x2, y2] = pos[i + 1];
          const sx = mob ? x1 : x1 + bw / 2, sy = mob ? y1 + bh / 2 : y1, ex = mob ? x2 : x2 - bw / 2, ey = mob ? y2 - bh / 2 : y2;
          g.line(ctx, sx, sy, ex, ey, C.fg4, 1.2);
          const u = (t * .7 - i * .14) % 1; const uu = u < 0 ? u + 1 : u;
          g.glow(ctx, L.lerp(sx, ex, uu), L.lerp(sy, ey, uu), 9, api.A, .8);
        }
        nodes.forEach((nd, i) => {
          const [x, y] = pos[i];
          const hot = nd.kind;
          g.rrect(ctx, x - bw / 2, y - bh / 2, bw, bh, 12);
          ctx.fillStyle = hot ? L.rgba(api.A, .14) : 'rgba(16,19,30,.92)'; ctx.fill();
          ctx.strokeStyle = L.rgba(hot ? api.A : nd.blk ? api.A2 : '#ffffff', hot ? .6 : nd.blk ? .45 : .15); ctx.lineWidth = 1.1; ctx.stroke();
          g.text(ctx, nd.t, x, y - (mob ? 0 : 8), { align: 'center', size: mob ? 12.5 : 14.5, weight: 500, color: C.fg });
          if (!mob) g.text(ctx, nd.s, x, y + 14, { align: 'center', size: 11, color: C.fg3 });
        });
        ctx.globalAlpha = 1;
      }

      // ---------- steps 1 & 2: probability bars (+ tally)
      const pb = Math.max(S.vis[1], S.vis[2]);
      if (pb > .01) {
        const { q, keep } = probs();
        q.forEach((v, i) => { S.dP[i] = L.damp(S.dP[i], v, 8, dt); });
        ctx.globalAlpha = pb;
        const top = A.y + (mob ? 6 : A.h * .08);
        // prompt with blank
        const pick = S.vis[2] > .5 && S.last >= 0 ? CAND[S.last][0] : '___';
        const fresh = L.clamp((performance.now() - S.lastAt) / 400, 0, 1);
        g.text(ctx, '小猫坐在', A.x + A.w / 2 - 6, top + 14, { align: 'right', size: mob ? 20 : 30, font: 'sc', weight: 500, color: C.fg });
        g.text(ctx, pick, A.x + A.w / 2 + 6, top + 14 - (1 - L.ease.out(fresh)) * 10, { size: mob ? 20 : 30, font: 'sc', weight: 500, color: api.A, alpha: pb * (pick === '___' ? .5 : fresh) });
        const rowsTop = top + (mob ? 40 : 64), rowH = Math.min(mob ? 19 : 34, (A.y + A.h - rowsTop - 10) / CAND.length);
        const labW = mob ? 56 : 80, barMax = A.w - labW - (mob ? 90 : 170);
        const bx = A.x + (mob ? 0 : (A.w - labW - barMax - 140) / 2) + labW;
        const maxT = Math.max(1, ...S.tally);
        CAND.forEach(([w], i) => {
          const y = rowsTop + i * rowH, v = S.dP[i], out = !keep.has(i);
          ctx.globalAlpha = pb * (out ? .35 : 1);
          g.text(ctx, w, bx - 12, y + rowH / 2, { align: 'right', size: mob ? 12 : 14, color: S.last === i && S.vis[2] > .5 ? api.A : C.fg });
          g.rrect(ctx, bx, y + rowH * .2, barMax, rowH * .6, rowH * .3); ctx.fillStyle = 'rgba(255,255,255,.04)'; ctx.fill();
          const grd = ctx.createLinearGradient(bx, 0, bx + barMax, 0); grd.addColorStop(0, L.rgba(api.A, .35)); grd.addColorStop(1, L.rgba(api.A, .95));
          g.rrect(ctx, bx, y + rowH * .2, Math.max(2, v * barMax), rowH * .6, rowH * .3); ctx.fillStyle = grd; ctx.fill();
          g.text(ctx, (v * 100).toFixed(v < .1 ? 1 : 0) + '%', bx + Math.max(2, v * barMax) + 8, y + rowH / 2, { size: mob ? 10.5 : 12, font: 'mono', color: C.fg2 });
          // tally dots
          if (S.vis[2] > .02 && S.tally[i]) {
            ctx.globalAlpha = S.vis[2];
            const tx = bx + barMax + (mob ? 34 : 60), maxDots = mob ? 12 : 24;
            const nd = Math.round(S.tally[i] / Math.max(1, maxT / maxDots));
            for (let k = 0; k < Math.min(nd, maxDots); k++) g.circle(ctx, tx + k * (mob ? 4 : 6), y + rowH / 2, mob ? 1.6 : 2.3, api.A2);
            g.text(ctx, S.tally[i], tx - 8, y + rowH / 2, { align: 'right', size: 10.5, font: 'mono', color: C.fg3 });
          }
        });
        ctx.globalAlpha = pb;
        if (S.top < .999) g.text(ctx, `灰色 = 被 top-p ${S.top.toFixed(2)} 剪掉`, bx, rowsTop + CAND.length * rowH + 10, { size: 11.5, color: C.fg3 });
        ctx.globalAlpha = 1;
      }

      // ---------- step 3: autoregressive generation
      if (S.vis[3] > .01) {
        const a3 = S.vis[3];
        if (S.running) {
          S.timer -= dt;
          if (S.timer <= 0) {
            const lastW = S.sent[S.sent.length - 1];
            const opts = Object.entries(nextOf(lastW));
            const p = L.softmax(opts.map(o => o[1]), S.genT);
            const i = sample(p, rnd);
            S.cur = { opts: opts.map((o, k) => [o[0], p[k]]).sort((x, y) => y[1] - x[1]), pick: opts[i][0], at: performance.now() };
            S.sent.push(opts[i][0]); S.born.push(performance.now());
            S.timer = .95;
            if (opts[i][0] === '。' || S.sent.length > 14) S.running = false;
          }
        }
        ctx.globalAlpha = a3;
        const sz = mob ? 13 : 17;
        g.font(ctx, sz, 'sans', 500);
        const ws = S.sent.map(w => Math.max(sz * 2.1, ctx.measureText(w).width + sz * 1.3));
        const gap = mob ? 4 : 8;
        // wrap into lines
        const maxW = A.w - 20; const lines = [[]]; let lw = 0;
        S.sent.forEach((w, i) => { if (lw + ws[i] > maxW && lines[lines.length - 1].length) { lines.push([]); lw = 0; } lines[lines.length - 1].push(i); lw += ws[i] + gap; });
        const lineH = sz * 2.6, y0 = A.y + A.h * (mob ? .18 : .28);
        lines.forEach((ln, li) => {
          const tw = ln.reduce((s, i) => s + ws[i] + gap, -gap); let x = A.x + A.w / 2 - tw / 2;
          ln.forEach(i => {
            const e = L.ease.out(L.clamp((performance.now() - S.born[i]) / 450, 0, 1));
            const isPrompt = i < 3;
            ctx.save(); ctx.translate(x + ws[i] / 2, y0 + li * lineH - (1 - e) * 16);
            chip(ctx, 0, 0, S.sent[i], { size: sz, col: isPrompt ? '#9aa3b8' : api.A, alpha: a3 * e, fill: i === S.sent.length - 1 && !isPrompt ? L.rgba(api.A, .18) : undefined });
            ctx.restore();
            x += ws[i] + gap;
          });
        });
        // cursor
        const blink = (Math.sin(t * 6) > 0 && S.sent[S.sent.length - 1] !== '。') ? 1 : 0;
        // current distribution
        if (S.cur) {
          const by = y0 + lines.length * lineH + 10, bw = Math.min(A.w * .7, 360), bx = A.x + A.w / 2 - bw / 2;
          g.text(ctx, `接在“${S.sent[S.sent.length - 2]}”后面的候选（T = ${S.genT}）`, A.x + A.w / 2, by, { align: 'center', size: 12, color: C.fg3 });
          S.cur.opts.slice(0, 4).forEach(([w, p], k) => {
            const y = by + 22 + k * (mob ? 20 : 26), isP = w === S.cur.pick;
            g.text(ctx, w, bx + 50, y, { align: 'right', size: mob ? 11.5 : 13, color: isP ? api.A : C.fg2 });
            g.rrect(ctx, bx + 60, y - 6, (bw - 110) * p, 12, 6); ctx.fillStyle = L.rgba(api.A, isP ? .9 : .3); ctx.fill();
            g.text(ctx, Math.round(p * 100) + '%', bx + 66 + (bw - 110) * p, y, { size: 11, font: 'mono', color: C.fg3 });
          });
        } else {
          g.text(ctx, '按“生成”开始', A.x + A.w / 2, y0 + lineH + 10, { align: 'center', size: 13, color: C.fg3, alpha: a3 * (.5 + .5 * blink) });
        }
        ctx.globalAlpha = 1;
      }

      // ---------- step 4: scale (area ∝ params), log-zoom between models
      if (S.vis[4] > .01) {
        const a4 = S.vis[4];
        S.zoom = L.damp(S.zoom, S.focus, 2.2, dt);
        const baseX = A.x + A.w * (mob ? .5 : .5), baseY = A.y + A.h - (mob ? 10 : 30);
        const fitR = Math.min(A.h * .42, A.w * .3);
        // pixels-per-sqrt(param) so that the focused model has radius fitR
        const i0 = Math.floor(S.zoom), i1 = Math.min(MODELS.length - 1, i0 + 1), fz = S.zoom - i0;
        const k0 = fitR / Math.sqrt(MODELS[i0].p), k1 = fitR / Math.sqrt(MODELS[i1].p);
        const k = easeLog(k0, k1, fz);
        ctx.globalAlpha = a4;
        const sorted = MODELS.map((m, i) => ({ ...m, i })).reverse();
        sorted.forEach(m => {
          const r = Math.sqrt(m.p) * k;
          if (r < .6) return;
          const cy = baseY - r;
          const vis = r > A.h * 3 ? 0 : 1;
          if (!vis) return;
          ctx.globalAlpha = a4;
          g.circle(ctx, baseX, cy, r, L.rgba(m.col, .07), L.rgba(m.col, .75), 1.3);
          if (m.act) { const ra = Math.sqrt(m.act) * k; g.circle(ctx, baseX, baseY - ra, ra, L.rgba(m.col, .18), L.rgba(m.col, .5), 1); if (ra > 30 && ra < A.h) g.text(ctx, '激活 49B', baseX, baseY - ra, { align: 'center', size: 11.5, color: m.col }); }
          // label at circle top (or beside when small)
          if (r > 14 && cy - r - 30 >= A.y + 34) {
            const ly = cy - r - 30;
            g.text(ctx, m.name, baseX, ly, { align: 'center', size: mob ? 13 : 16, weight: 500, color: m.col });
            g.text(ctx, `${human(m.p)} 参数 · ${m.layers} 层 · ${m.sub}`, baseX, ly + 18, { align: 'center', size: mob ? 10.5 : 12, color: C.fg3 });
          } else if (r <= 14 && r > 1.5) {
            g.text(ctx, m.name, baseX + r + 8, cy, { size: 11, color: m.col });
          }
        });
        ctx.globalAlpha = a4;
        const ratio = MODELS[3].p / MODELS[0].p;
        g.text(ctx, `最大 / 最小 ≈ ${Math.round(ratio).toLocaleString()} 倍`, A.x + (mob ? 4 : 10), A.y + (mob ? 8 : 16), { size: 12, color: C.fg3 });
        ctx.globalAlpha = 1;
      }

      api.cap.textContent = step === 4 ? '圆的面积 ∝ 参数量 · 参数来自公开配置' : step === 0 ? '一层 Transformer · 示意' : '候选词的分数为示意 · softmax 与抽样为真实计算';
    };
    return S;
  },
});
})();
