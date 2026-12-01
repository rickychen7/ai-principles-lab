/* 工程 · KV Cache — one running sentence: why old K/V never change, why Q is thrown away, what the cache belongs to, and what it costs */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const TOK = [...'小猫坐在垫子上，它很舒服'];
const N = TOK.length;
const KVM = [
  { id: '8b',   name: 'Llama 3.1 8B',  short: '8B',   Lyr: 32, qh: 32, kvh: 8, hd: 128, P: 8,   per: 2 * 32 * 8 * 128 * 2, how: '32 层 × 8 个 KV 头 × 128 维' },
  { id: '70b',  name: 'Llama 3.1 70B', short: '70B',  Lyr: 80, qh: 64, kvh: 8, hd: 128, P: 70,  per: 2 * 80 * 8 * 128 * 2, how: '80 层 × 8 个 KV 头 × 128 维' },
  { id: 'dsv3', name: 'DeepSeek-V3',   short: 'DeepSeek-V3', tag: 'DS-V3', Lyr: 61, P: 37, per: 61 * 576 * 2, mla: true, how: '61 层 × 576 维压缩向量（MLA）' },
];

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  kvcache: { name: 'KV Cache', def: '把已经读过的每个 token 的 K、V 向量存起来，生成下一个字时不必重算。代价是占显存。', ch: 'kv-cache' },
  causal:  { name: '因果遮罩', def: '生成式语言模型里，每个词只能看见它前面的词，看不见后面的。所以旧词算出来的东西，不会因为后面多了新词而改变。', ch: 'kv-cache' },
  prefixcache: { name: '前缀缓存', def: '两次请求开头完全相同（比如同一段系统提示词）时，开头那段的 KV 可以直接复用。只要差一个字，从那个字往后就都要重算。', ch: 'kv-cache' },
  gqa:     { name: 'GQA 分组查询注意力', def: '让好几个注意力头共用同一组 K、V。Llama 3 70B 有 64 个 Q 头，只有 8 组 K、V，缓存小了 8 倍。', ch: 'kv-cache' },
});

L.chapter('kv-cache', {
  learn: ['不缓存会怎样', '旧字的 K、V 为什么不变', '为什么不存 Q', '缓存属于谁', '省多少、占多少'],
  takeaway: '旧字看不见新字，所以旧字的 K、V 算一次就定死了，可以放心存起来反复用；Q 只有正在写的那个字需要，用完就扔。',
  steps: [
    {
      title: '不缓存：每写一个字，从头再算一遍',
      body: `<p>模型一次只写一个字（第 ${Lab.byId.generate.n} 章）。每写一个新字，它都要回头看前面所有的字，用的是 ${Lab.term('attention', '注意力')}：拿新字的 Q，去和每个字的 K 比对，再按分数把它们的 V 合起来。</p>
             <p>如果什么都不存，写第 12 个字时，前面 11 个字的 K、V 都得从第一层重新算一遍。右边每一行是一步，<b>亮的格子</b>就是这一步要算的字。</p>`,
      key: '不缓存，计算量随长度平方增长：写到第 n 个字，累计要算约 n²/2 个字。缓存后只要算 n 个。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 0, label: '不缓存' }, { value: 1, label: '用 KV cache' }], value: S.cache, onChange: v => { S.cache = v; } });
        S.ro0 = Lab.ui.readouts(el, [['now', '这一步要算几个字'], ['sum', '累计算了几个字']]);
      },
    },
    {
      title: '为什么可以存？旧字看不见新字',
      body: `<p>大语言模型用的是 ${Lab.term('causal')}：每个字只能看见它前面的字。右边这张表里，第 i 行是第 i 个字在看谁——右上半边全被遮住了。</p>
             <p>所以“坐”这个字在每一层算出来的 K、V，只取决于“小猫坐”这三个字。后面再写多少字，它都看不见，<b>一个数都不会变</b>。</p>`,
      key: '既然不会变，第一次算完存起来，以后每一步直接拿来用——这就是 KV cache。',
      real: '这里的“以后”，指的是同一段文字往后生成的每一步，不是别的句子。',
    },
    {
      title: '为什么只存 K 和 V，不存 Q？',
      body: `<p>注意力里三个向量分工不同：<b>Q</b> 是“我想找什么”，<b>K</b> 是“我能提供什么”，<b>V</b> 是“我的内容”。</p>
             <p>写新字时，只有<b>新字</b>拿着自己的 Q 去提问，和每一个旧字的 K 打分，再按分数取它们的 V。旧字的 Q 已经用过，以后再也用不到；旧字的 K、V 却每一步都要被新字读一次。</p>`,
      key: 'Q 用完就扔，K、V 存起来反复读。每一步只需要为新字补上一份 K、V。',
    },
    {
      title: '缓存属于谁？只属于这一段文字',
      body: `<p>K、V 不只看这个字本身，还混进了它前面的上下文——越往深层混得越多。“我家的小猫”和“邻居说小猫”里，同一个“小猫”的 K 完全不同。</p>
             <p>所以缓存跟着<b>这一整段文字</b>走，换一句话就不能用。只有一种例外：两次请求<b>开头一字不差</b>，开头那段可以共用，这叫 ${Lab.term('prefixcache')}。</p>`,
      key: '前缀缓存只认“从第一个字开始完全相同”。中间差一个字，从那个字往后全部要重算。',
      real: 'Claude、DeepSeek 等 API 的 prompt caching 就是这个：长系统提示词放在最前面不动，后续请求更便宜、更快。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 'diff', label: '同一个词，不同开头' }, { value: 'prefix', label: '相同开头：前缀缓存' }], value: S.mode, onChange: v => { S.mode = v; } });
        Lab.ui.slider(el, { label: '看第几层的 K', min: 1, max: 32, step: 1, value: S.layer, fmt: v => `第 ${v} 层`, onInput: v => { S.layer = v; } });
      },
    },
    {
      title: '算一笔账：省了多少，占了多少',
      body: `<p>算 K、V 那一步本身很便宜，就是乘两个矩阵。贵的是：想拿到第 20 层的 K、V，得先把这个字从第 1 层算到第 19 层——<b>重算一个旧字，等于把它整个跑一遍模型</b>。</p>
             ${Lab.formula('2\\times L\\times H_{kv}\\times d\\times 2\\,\\text{字节}')}
             <p style="margin-top:6px;font-size:13px;color:var(--fg3)">K 和 V 两份 · 层数 · KV 头数 · 每头维度 · BF16 每个数 2 字节</p>
             <p>代价是显存：每个字、每一层都要存一份。${Lab.term('gqa')} 和 DeepSeek 的 MLA，都是在想办法让它变小。</p>`,
      key: '缓存把计算从“平方增长”变成“线性增长”，代价是显存随上下文线性增长——长上下文吃显存，就是因为它。',
      real: '推理服务能同时接待多少人，常常就看 KV cache 装得下多少（下一章）。',
      ui(el, S) {
        Lab.ui.chips(el, { options: KVM.map((m, i) => ({ value: i, label: m.short })), value: S.m, onChange: v => { S.m = v; S.sync4(); } });
        Lab.ui.slider(el, { label: '上下文长度', min: 10, max: 17, step: .5, value: S.logn, fmt: v => { const n = 2 ** v; return n >= 1024 ? `${Math.round(n / 1024)}k 字` : `${Math.round(n)} 字`; }, onInput: v => { S.logn = v; S.sync4(); } });
        S.ro4 = Lab.ui.readouts(el, [['kv', '一段对话的 KV cache'], ['x', '不缓存要多算']]);
        S.sync4();
      },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { cache: 0, mode: 'diff', layer: 16, m: 1, logn: 13, vis: [1, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 7) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));
    const size = b => b >= 1e9 ? `${(b / 1e9).toFixed(b >= 1e10 ? 0 : 1)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(b >= 1e7 ? 0 : 1)} MB` : `${(b / 1e3).toFixed(0)} KB`;

    S.sync4 = () => {
      if (!S.ro4) return;
      const m = KVM[S.m], n = Math.round(2 ** S.logn);
      S.ro4.set('kv', size(m.per * n), m.per * n > 20e9 ? 'bad' : '');
      S.ro4.set('x', `${Math.round((n + 1) / 2).toLocaleString()} 倍`);
    };

    // a stable pseudo-vector for a token in context at a layer
    const vec = (seed, ctxSeed, layer, n = 16) => {
      const r1 = L.rng(seed), r2 = L.rng(ctxSeed), mixk = Math.min(1, layer / 24);
      return Array.from({ length: n }, () => { const a = r1() * 2 - 1, b = r2() * 2 - 1; return a * (1 - mixk * .85) + b * mixk * .85; });
    };
    const vcol = v => v >= 0 ? L.rgba(C.cyan, .15 + .75 * Math.min(1, v)) : L.rgba(C.rose, .15 + .75 * Math.min(1, -v));

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [drawRecompute, drawCausal, drawQKV, drawOwner, drawCost].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      const caps = ['同一句话 · 一步写一个字', '因果遮罩 · 第 i 个字只看前 i 个字', '新字的 Q × 旧字的 K → 分数 → 加权取 V', S.mode === 'diff' ? `示意 · 第 ${S.layer} 层` : '示意 · 金色部分只存一份', '按公开模型结构计算 · BF16'];
      api.cap.textContent = caps[api.step] || '';
    };

    /* ---------- 0: recompute grid ---------- */
    function drawRecompute(A, t, mob, dt) {
      const cyc = N + 3, s = Math.min(N, Math.floor((t * 1.6) % cyc) + 1);   // current step (1..N)
      const cw = Math.min(mob ? 24 : 40, (A.w - (mob ? 40 : 160)) / N), ch = Math.min(mob ? 15 : 26, (A.h - (mob ? 70 : 110)) / N);
      const gx = A.x + (mob ? 30 : 60), gy = A.y + (mob ? 40 : 62);
      // sentence
      TOK.forEach((c, j) => {
        const on = j < s, fresh = j === s - 1;
        box(gx + j * cw + 1, A.y + (mob ? 6 : 14), cw - 2, mob ? 20 : 30, 6, on ? L.rgba(C.ice, fresh ? .35 : .12) : 'rgba(255,255,255,.02)', on ? L.rgba(C.ice, fresh ? .9 : .35) : 'rgba(255,255,255,.06)');
        if (on) T(c, gx + j * cw + cw / 2, A.y + (mob ? 16 : 29), { align: 'center', size: mob ? 11 : 15, font: 'sc', color: C.fg });
      });
      let sum = 0;
      for (let r = 0; r < N; r++) {
        const y = gy + r * ch, live = r < s;
        if (!mob) T(`第 ${r + 1} 步`, gx - 10, y + ch / 2, { align: 'right', size: 10.5, font: 'mono', color: live ? C.fg3 : C.fg4 });
        for (let j = 0; j <= r; j++) {
          const x = gx + j * cw, comp = S.cache ? j === r : true;
          if (live && comp) sum++;
          const cur = r === s - 1;
          const fill = !live ? 'rgba(255,255,255,.03)' : comp ? L.rgba(S.cache ? C.ice : C.amber, cur ? .85 : .45) : L.rgba(C.mint, cur ? .3 : .14);
          box(x + 1.5, y + 1.5, cw - 3, ch - 3, 3, fill, cur && live ? L.rgba(comp ? (S.cache ? C.ice : C.amber) : C.mint, .9) : null);
        }
      }
      const now = S.cache ? 1 : s;
      if (S.ro0) { S.ro0.set('now', `${now} 个`); S.ro0.set('sum', `${sum} 个`, S.cache ? '' : 'bad'); }
      // legend
      const ly = gy + N * ch + (mob ? 14 : 22);
      const items = S.cache ? [[C.ice, '新算：只有新字'], [C.mint, '从缓存里直接读']] : [[C.amber, '这一步要重新算']];
      let lx = gx;
      items.forEach(([c, s2]) => { box(lx, ly - 5, 10, 10, 2, c); T(s2, lx + 16, ly, { size: mob ? 10 : 12, color: C.fg2 }); g.font(ctx, mob ? 10 : 12); lx += ctx.measureText(s2).width + 36; });
      if (!mob) T(S.cache ? `写完 ${N} 个字：一共算 ${N} 个` : `写完 ${N} 个字：一共算 ${N * (N + 1) / 2} 个`, A.x + A.w, ly, { align: 'right', size: 12, font: 'mono', color: S.cache ? C.mint : C.amber });
    }

    /* ---------- 1: causal mask ---------- */
    function drawCausal(A, t, mob) {
      const n = 8, toks = TOK.slice(0, n);
      const cs = Math.min((A.w - (mob ? 50 : 140)) / n, (A.h - (mob ? 60 : 100)) / n, 54);
      const gx = A.x + (A.w - cs * n) / 2 + (mob ? 10 : 20), gy = A.y + (mob ? 34 : 56);
      const grow = n, hot = Math.floor(t * .9) % n;
      // column headers: K/V of each token, with a lock once written
      toks.forEach((c, j) => {
        const on = j < grow;
        T(c, gx + j * cs + cs / 2, gy - (mob ? 18 : 28), { align: 'center', size: mob ? 11 : 15, font: 'sc', color: on ? C.fg : C.fg4 });
        if (!mob && on) T('K V', gx + j * cs + cs / 2, gy - 10, { align: 'center', size: 9.5, font: 'mono', color: C.mint });
      });
      for (let i = 0; i < n; i++) {
        const y = gy + i * cs, live = true, newest = i === hot;
        T(toks[i], gx - (mob ? 12 : 18), y + cs / 2, { align: 'center', size: mob ? 11 : 15, font: 'sc', color: live ? C.fg2 : C.fg4 });
        for (let j = 0; j < n; j++) {
          const x = gx + j * cs;
          if (j > i) { box(x + 2, y + 2, cs - 4, cs - 4, 4, 'rgba(255,255,255,.015)', 'rgba(255,255,255,.05)'); if (!mob && cs > 30) T('×', x + cs / 2, y + cs / 2, { align: 'center', size: 11, color: C.fg4 }); continue; }
          const w = live ? .25 + .6 * Math.abs(Math.sin(i * 3.1 + j * 1.7)) : 0;
          box(x + 2, y + 2, cs - 4, cs - 4, 4, live ? L.rgba(newest ? C.cyan : C.ice, newest ? w : w * .45) : 'rgba(255,255,255,.03)', newest ? L.rgba(C.cyan, .8) : null);
        }
        if (newest && !mob) { g.arrow(ctx, gx + n * cs + 34, y + cs / 2, gx + n * cs + 8, y + cs / 2, C.cyan, 1.4, 7); T('新字只往左看', gx + n * cs + 40, y + cs / 2, { size: 11.5, color: C.cyan }); }
      }
      // highlight one column: its K,V stay fixed
      const jc = 2;
      if (grow > jc) {
        const x = gx + jc * cs;
        box(x, gy + jc * cs - 2, cs, (n - jc) * cs + 4, 6, null, L.rgba(C.mint, .7), 1.5);
        if (!mob) T('“坐”的 K、V：从它出现起就不再变', x + cs / 2, gy + n * cs + 22, { align: 'center', size: 12, color: C.mint });
      }
      if (mob) T('右上角被遮住：看不见后面的字', A.x, gy + n * cs + 18, { size: 10.5, color: C.fg3 });
      else T('右上角 × = 被遮住：看不见后面的字', A.x + A.w, gy + n * cs + 22, { align: 'right', size: 11, color: C.fg3 });
    }

    /* ---------- 2: Q vs K/V ---------- */
    function drawQKV(A, t, mob) {
      const n = 7, toks = TOK.slice(0, n), cyc = 3.2, u = (t % cyc) / cyc;
      const rowH = Math.min(mob ? 26 : 44, (A.h - 60) / n);
      const top = A.y + (mob ? 26 : 40);
      const kx = A.x + A.w * (mob ? .34 : .38), vx = A.x + A.w * (mob ? .64 : .66), bw = mob ? 50 : 78, bh = rowH - 8;
      const qx = A.x + (mob ? 0 : 10), qy = top + n * rowH / 2 - 20;
      // headers
      T('旧字的 Q', A.x + (mob ? 0 : 10), A.y + (mob ? 4 : 12), { size: mob ? 10 : 12, color: C.fg4 });
      T('K · 我能提供什么', kx + bw / 2, A.y + (mob ? 4 : 12), { align: 'center', size: mob ? 10 : 12, color: C.mint });
      T('V · 我的内容', vx + bw / 2, A.y + (mob ? 4 : 12), { align: 'center', size: mob ? 10 : 12, color: C.violet });
      // scores
      const raw = toks.map((_, j) => Math.sin(j * 2.3 + 1) * 1.6 + (j === 0 || j === 1 ? 1.8 : 0));
      const w = L.softmax(raw);
      toks.forEach((c, j) => {
        const y = top + j * rowH;
        box(kx, y + 4, bw, bh, 6, L.rgba(C.mint, .12 + .5 * (u > .3 ? w[j] : 0)), L.rgba(C.mint, .55));
        T(`K ${c}`, kx + bw / 2, y + 4 + bh / 2, { align: 'center', size: mob ? 10 : 12.5, font: 'sc', color: C.fg });
        box(vx, y + 4, bw, bh, 6, L.rgba(C.violet, .12 + .5 * (u > .6 ? w[j] : 0)), L.rgba(C.violet, .55));
        T(`V ${c}`, vx + bw / 2, y + 4 + bh / 2, { align: 'center', size: mob ? 10 : 12.5, font: 'sc', color: C.fg });
        // q -> k beams
        const p = L.clamp(u / .3, 0, 1);
        if (p > 0) {
          const sx = qx + (mob ? 46 : 70), sy = qy + 20;
          g.line(ctx, sx, sy, L.lerp(sx, kx, p), L.lerp(sy, y + 4 + bh / 2, p), L.rgba(C.amber, .25 + .6 * w[j]), 1 + 3 * w[j]);
        }
        // score bars between K and V
        if (u > .3) {
          const k2 = L.clamp((u - .3) / .2, 0, 1), sxx = kx + bw + 6, sw = (vx - kx - bw - 12) * w[j] * k2 * 2.2;
          box(sxx, y + 4 + bh / 2 - 3, Math.max(1, Math.min(vx - kx - bw - 12, sw)), 6, 3, L.rgba(C.amber, .8));
          if (!mob && k2 > .9) T(`${(w[j] * 100).toFixed(0)}%`, sxx, y + 4 + bh / 2 - 12, { size: 9.5, font: 'mono', color: C.amber });
        }
        // V -> output
        if (u > .6) {
          const k3 = L.clamp((u - .6) / .3, 0, 1), ox = A.x + A.w - (mob ? 30 : 50), oy = top + n * rowH / 2;
          g.line(ctx, vx + bw, y + 4 + bh / 2, L.lerp(vx + bw, ox, k3), L.lerp(y + 4 + bh / 2, oy, k3), L.rgba(C.violet, .2 + .7 * w[j]), 1 + 3 * w[j]);
        }
      });
      // new token Q
      g.glow(ctx, qx + (mob ? 23 : 35), qy + 20, 50, C.amber, .35);
      box(qx, qy, mob ? 46 : 70, 40, 10, L.rgba(C.amber, .2), L.rgba(C.amber, .9), 1.5);
      T(`Q ${TOK[n]}`, qx + (mob ? 23 : 35), qy + 20, { align: 'center', size: mob ? 12 : 15, font: 'sc', color: C.fg, weight: 500 });
      T('新字', qx + (mob ? 23 : 35), qy - 12, { align: 'center', size: mob ? 10 : 11.5, color: C.amber });
      // old Qs discarded
      if (!mob) {
        T('旧字的 Q：用过了，扔掉', qx, qy + 72, { size: 11, color: C.fg4 });
        toks.forEach((c, j) => { const x = qx + j * 20, y = qy + 92; box(x, y, 16, 16, 3, 'rgba(255,255,255,.03)', 'rgba(255,255,255,.1)'); g.line(ctx, x + 3, y + 3, x + 13, y + 13, 'rgba(255,122,122,.45)', 1); });
      }
      // output
      {
        const ox = A.x + A.w - (mob ? 30 : 50), oy = top + n * rowH / 2, on = u > .85;
        if (on) g.glow(ctx, ox, oy, 30, C.violet, .5); g.circle(ctx, ox, oy, 7, on ? C.fg : 'rgba(255,255,255,.15)', L.rgba(C.violet, .6));
        if (!mob) T('输出', ox, oy + 22, { align: 'center', size: 11, color: C.fg2 });
      }
      T('缓存里只有 K 和 V', (kx + vx + bw) / 2, top + n * rowH + (mob ? 12 : 22), { align: 'center', size: mob ? 10.5 : 12.5, color: C.fg2 });
    }

    /* ---------- 3: who owns the cache ---------- */
    function drawOwner(A, t, mob) {
      if (S.mode === 'diff') {
        const rows = [{ toks: [...'我家的小猫'], seed: 3 }, { toks: [...'邻居说小猫'], seed: 71 }];
        const cs = Math.min(mob ? 30 : 46, A.w / 7), top = A.y + (mob ? 10 : 30);
        rows.forEach((r, i) => {
          const y = top + i * (mob ? 120 : 170);
          r.toks.forEach((c, j) => {
            const target = j >= 3;
            box(A.x + j * (cs + 6), y, cs, cs, 8, target ? L.rgba(C.gold, .18) : 'rgba(255,255,255,.04)', target ? L.rgba(C.gold, .7) : 'rgba(255,255,255,.12)');
            T(c, A.x + j * (cs + 6) + cs / 2, y + cs / 2, { align: 'center', size: mob ? 13 : 17, font: 'sc', color: C.fg });
          });
          // K strip for 小猫 at chosen layer
          const v = vec(7, r.seed, S.layer), sx = A.x, sy = y + cs + (mob ? 16 : 26), cw = Math.min(mob ? 14 : 22, (A.w - 20) / v.length);
          T(`“小猫”在第 ${S.layer} 层的 K`, sx, sy - 9, { size: mob ? 10 : 11.5, color: C.fg3 });
          v.forEach((x, k) => box(sx + k * (cw + 2), sy, cw, mob ? 18 : 26, 3, vcol(x)));
        });
        // difference meter
        const a = vec(7, 3, S.layer), b = vec(7, 71, S.layer);
        const diff = Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0) / a.length);
        const dy = top + (mob ? 250 : 350);
        if (dy < A.y + A.h + 10) {
          T(`两个“小猫”的 K 相差：${(diff * 100).toFixed(0)}%`, A.x, dy, { size: mob ? 12 : 14, font: 'mono', color: diff > .3 ? C.amber : C.mint });
          if (!mob) T(S.layer <= 2 ? '浅层还差不多：主要看字本身' : '越往深层，前文混进来的越多', A.x, dy + 22, { size: 11.5, color: C.fg3 });
        }
      } else {
        const sys = [...'你是一位耐心的老师。'], qa = [...'什么是KV？'], qb = [...'讲讲显卡'];
        const cs = Math.min(mob ? 18 : 30, (A.w - 20) / (sys.length + qa.length + 1)), top = A.y + (mob ? 30 : 70);
        const gap = mob ? 70 : 110;
        // shared prefix drawn once, linked to both requests
        sys.forEach((c, j) => {
          const x = A.x + j * cs, y = top + gap / 2;
          g.glow(ctx, x + cs / 2, y + cs / 2, cs, C.gold, .12 + .06 * Math.sin(t * 2 + j));
          box(x + 1, y, cs - 2, cs, 5, L.rgba(C.gold, .25), L.rgba(C.gold, .8));
          T(c, x + cs / 2, y + cs / 2, { align: 'center', size: mob ? 10 : 13, font: 'sc', color: C.fg });
        });
        T('系统提示词 · KV 只存一份', A.x, top + gap / 2 - (mob ? 12 : 16), { size: mob ? 10.5 : 12, color: C.gold });
        const bx = A.x + sys.length * cs + (mob ? 10 : 20);
        [[qa, top, '请求 A'], [qb, top + gap, '请求 B']].forEach(([q, y, label]) => {
          g.line(ctx, bx - (mob ? 8 : 16), top + gap / 2 + cs / 2, bx, y + cs / 2, L.rgba(C.gold, .4), 1.2);
          q.forEach((c, j) => { box(bx + j * cs + 1, y, cs - 2, cs, 5, L.rgba(C.ice, .14), L.rgba(C.ice, .6)); T(c, bx + j * cs + cs / 2, y + cs / 2, { align: 'center', size: mob ? 10 : 13, font: 'sc', color: C.fg }); });
          T(`${label} · 自己算`, bx, y - (mob ? 9 : 12), { size: mob ? 10 : 11, color: C.ice });
        });
        const ny = top + gap + cs + (mob ? 30 : 56);
        if (ny < A.y + A.h + 10) {
          T('前缀必须一字不差：', A.x, ny, { size: mob ? 11 : 13, color: C.fg2 });
          const bad = [...'你是一位细心的老师。'];
          bad.forEach((c, j) => {
            const diff = j === 4, after = j >= 4;
            box(A.x + j * cs + 1, ny + 16, cs - 2, cs, 5, after ? L.rgba(C.red, diff ? .3 : .1) : L.rgba(C.gold, .2), after ? L.rgba(C.red, .6) : L.rgba(C.gold, .6));
            T(c, A.x + j * cs + cs / 2, ny + 16 + cs / 2, { align: 'center', size: mob ? 10 : 13, font: 'sc', color: C.fg });
          });
          if (!mob) T('换了一个字（耐→细），从这里往后都要重算', A.x + bad.length * cs + 14, ny + 16 + cs / 2, { size: 11.5, color: C.red });
        }
      }
    }

    /* ---------- 4: cost ---------- */
    function drawCost(A, t, mob, dt) {
      const m = KVM[S.m], n = 2 ** S.logn;
      const half = mob ? A.h * .48 : A.h * .46;
      // per-token breakdown
      T(`${m.name} · 每个字的 KV`, A.x, A.y + 8, { size: mob ? 12 : 15, color: C.fg });
      T(`${m.how} × 2 字节${m.mla ? '' : ' × 2（K 和 V）'} = ${size(m.per)}`, A.x, A.y + (mob ? 26 : 32), { size: mob ? 10 : 12.5, font: 'mono', color: C.mint });
      if (!m.mla && !mob) T(`如果不用 GQA（每个 Q 头都配一组 K、V，共 ${m.qh} 组）：${size(m.per * m.qh / m.kvh)}，大 ${m.qh / m.kvh} 倍`, A.x, A.y + 52, { size: 11.5, color: C.fg3 });
      if (m.mla && !mob) T('MLA 把 K、V 压缩成一个 576 维的小向量，用时再还原', A.x, A.y + 52, { size: 11.5, color: C.fg3 });

      // memory curve
      const V = L.view({ x: A.x + (mob ? 34 : 50), y: A.y + (mob ? 50 : 86), w: A.w * (mob ? .82 : .4), h: half - (mob ? 50 : 86) }, 10, 17, 0, 1);
      const maxB = KVM.reduce((s, mm) => Math.max(s, mm.per), 0) * 2 ** 17;
      const yB = b => V.Y(Math.sqrt(b / maxB));
      g.axes(ctx, V, { xt: [10, 13, 17], fmtx: v => `${Math.round(2 ** v / 1024)}k`, xl: mob ? '' : '上下文（字）' });
      T('KV cache 大小', V.x, V.y - 12, { size: 11, color: C.fg3 });
      KVM.forEach((mm, i) => {
        ctx.beginPath(); for (let k = 0; k <= 70; k++) { const lx = 10 + k / 10, y = yB(mm.per * 2 ** lx); k ? ctx.lineTo(V.X(lx), y) : ctx.moveTo(V.X(lx), y); }
        ctx.strokeStyle = L.rgba(i === S.m ? C.mint : C.fg, i === S.m ? .9 : .18); ctx.lineWidth = i === S.m ? 2 : 1; ctx.stroke(); ctx.lineWidth = 1;
        if (!mob) T(mm.tag || mm.short, V.X(17) + 6, yB(mm.per * 2 ** 17), { size: 10.5, color: i === S.m ? C.mint : C.fg4 });
      });
      const px = V.X(S.logn), py = yB(m.per * n);
      g.glow(ctx, px, py, 16, C.mint, .6); g.circle(ctx, px, py, 4.5, C.fg);
      T(size(m.per * n), px + 8, py - 12, { size: 12, font: 'mono', color: C.fg });
      [['24 GB · RTX 4090', 24e9], ['80 GB · H100', 80e9]].forEach(([s, b]) => { if (b < maxB) { g.line(ctx, V.x, yB(b), V.x + V.w, yB(b), 'rgba(255,255,255,.12)', 1, [4, 4]); if (!mob) T(s, V.x + 4, yB(b) - 8, { size: 10, color: C.fg4 }); } });

      // compute comparison
      const bx = mob ? A.x : A.x + A.w * .56, by = mob ? A.y + half + 40 : A.y + (mob ? 50 : 86), bw = mob ? A.w : A.w * .44;
      const noC = n * (n + 1) / 2, yesC = n;
      T(`写完 ${n >= 1024 ? Math.round(n / 1024) + 'k' : Math.round(n)} 个字，一共要跑几个字`, bx, by - 12, { size: 11, color: C.fg3 });
      const lg = v => Math.log10(v) / Math.log10(2 ** 17 * (2 ** 17 + 1) / 2);
      const a1 = dmp('c1', lg(noC), dt), a2 = dmp('c2', lg(yesC), dt);
      [['不缓存', a1, noC, C.amber], ['KV cache', a2, yesC, C.mint]].forEach(([s, v, raw, col], i) => {
        const y = by + 10 + i * (mob ? 34 : 52);
        T(s, bx, y, { size: mob ? 11 : 13, color: C.fg2 });
        box(bx, y + 10, bw, mob ? 10 : 14, 5, 'rgba(255,255,255,.04)');
        box(bx, y + 10, Math.max(4, bw * v), mob ? 10 : 14, 5, L.rgba(col, .8));
        T(raw >= 1e8 ? `${(raw / 1e8).toFixed(1)} 亿` : raw >= 1e4 ? `${(raw / 1e4).toFixed(1)} 万` : `${Math.round(raw)}`, bx + bw, y, { align: 'right', size: mob ? 11 : 12.5, font: 'mono', color: col });
      });
      if (!mob) {
        T('对数刻度：差距随长度越拉越大', bx, by + 128, { size: 11, color: C.fg4 });
        const secs = (noC - yesC) * 2 * m.P * 1e9 / (989e12 * .5);
        T(`在一张 H100 上大约多花：${secs < 120 ? secs.toFixed(0) + ' 秒' : secs < 7200 ? (secs / 60).toFixed(0) + ' 分钟' : (secs / 3600).toFixed(1) + ' 小时'}（估算）`, bx, by + 152, { size: 12, color: C.amber });
      }
    }

    return S;
  },
});
})();
