/* 20 · 工程 · 推理服务 — one running example: one 8×H100 node serving a 70B model to many users */
(() => {
const L = window.Lab, C = L.C, g = L.g;

// decode roofline (示意): 8×H100, tensor parallel
const BWe = 8 * 3.35e12 * .8, FLe = 8 * 989e12 * .3, WB = 140e9, KVU = 0.328e6 * 2000, FPT = 2 * 70e9;
const stepT = B => Math.max((WB + B * KVU) / BWe, B * FPT / FLe);
const thr = B => B / stepT(B), per = B => 1 / stepT(B);
const KV_TOK = 2 * 80 * 8 * 128 * 2; // bytes per token

const PRECS = { bf16: { w: 140, sp: 1, label: 'BF16' }, fp8: { w: 70, sp: 1.7, label: 'FP8' }, int4: { w: 39, sp: 2.6, label: 'INT4' } };
const TRICKS = [['spec', '投机解码', 2.0], ['flash', 'FlashAttention', 1.15], ['moe', '换成 MoE 模型', 2.2]];

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  prefill:  { name: 'Prefill', def: '推理第一阶段：把整段提示词一次性并行算完。拼算力，决定首字延迟（TTFT）。', ch: 'serving' },
  decode:   { name: 'Decode', def: '推理第二阶段：一次生成一个 token，每一步都要把全部权重从显存读一遍。拼显存带宽。', ch: 'serving' },
  kvcache:  { name: 'KV Cache', def: '把已经读过的每个 token 的 K、V 向量存起来，生成下一个字时不必重算。代价是占显存。', ch: 'serving' },
  paged:    { name: 'PagedAttention', def: 'vLLM 的做法：把 KV cache 切成小块按需分配，像操作系统的内存分页，几乎不浪费显存。', ch: 'serving' },
  contbatch:{ name: '连续批处理', def: '每生成一步都检查：写完的请求让出位置，排队的请求立刻补上，GPU 不空转。', ch: 'serving' },
  specdec:  { name: '投机解码', def: '小模型先快速猜几个 token，大模型一次前向就能验证它们，猜对的直接收下。', ch: 'serving' },
});

L.chapter('serving', {
  learn: ['Prefill 与 Decode', '批处理为什么划算', 'KV cache 与分页', '连续批处理', '量化与投机解码', '把权重部署上线'],
  takeaway: '训练拼的是总算力；推理拼的是每个字的成本和延迟——核心是让每一次读权重服务尽量多的人。',
  steps: [
    {
      title: '两个阶段：先读题，再一个字一个字写',
      body: `<p>一台 8 卡 H100 服务器，跑一个 70B 模型。用户发来一段提问。</p>
             <p>第一步 ${Lab.term('prefill')}：整段提示词一次性并行算完，算力被占满，决定“首字要等多久”。第二步 ${Lab.term('decode')}：每次只生成一个字，却要把 140 GB 权重从显存完整读一遍——算力闲着，卡在带宽上。</p>`,
      key: 'Prefill 拼算力，Decode 拼带宽。推理优化的大部分技巧，都在对付 Decode。',
    },
    {
      title: '批处理：读一次权重，服务一群人',
      body: `<p>既然每一步都要把权重读一遍，那就让 B 个用户共用这一次读取：一步给 B 个人各生成一个字。</p>
             <p>拖动批大小：总吞吐几乎跟着 B 往上涨，每个人只慢一点点，直到算力被吃满，曲线变平。</p>`,
      key: '一个人用和三百个人用，读的是同一份权重。把批做大，是推理服务省钱的第一原理。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '批大小 B（同时生成的用户数）', min: 0, max: 9, step: 1, value: S.logB, fmt: v => String(2 ** v), onInput: v => { S.logB = v; S.syncB(); } });
        S.roB = Lab.ui.readouts(el, [['all', '总吞吐 · 字/秒'], ['one', '每人 · 字/秒']]);
        S.syncB();
      },
    },
    {
      title: 'KV Cache：每段对话都占一块显存',
      body: `<p>为了不重算，模型把每个读过的 token 的 K、V 向量（${Lab.term('attention')}里的）存下来，叫 ${Lab.term('kvcache')}。70B 模型每个 token 约 0.33 MB：</p>
             ${Lab.formula('2\\times 80_{\\text{层}}\\times 8_{\\text{头}}\\times 128_{\\text{维}}\\times 2_{\\text{字节}}\\approx 0.33\\,\\text{MB}')}
             <p>朴素做法按最长上下文给每人预留一整块，大半空着。${Lab.term('paged')} 像内存分页，用多少借多少。</p>`,
      key: '能同时服务多少人，常常不是算力说了算，而是 KV cache 装得下多少。',
      real: '很多请求开头是同一段系统提示词，它的 KV 可以只存一份，所有人共用（前缀缓存）。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 'naive', label: '朴素预留' }, { value: 'paged', label: '分页' }, { value: 'prefix', label: '分页 + 前缀共享' }], value: S.kvMode, onChange: v => { S.kvMode = v; S.kvReset(); } });
        S.roK = Lab.ui.readouts(el, [['use', '显存真正在用'], ['n', '同时在服务']]);
      },
    },
    {
      title: '连续批处理：有人写完，马上有人补上',
      body: `<p>回答有长有短。<b>静态批处理</b>要等这一批里最长的回答写完才换下一批，先写完的位置只能空转。</p>
             <p>${Lab.term('contbatch')} 每一步都检查：谁写完了就让位，排队的请求立刻补上。上下两条，处理的是同一串请求。</p>`,
      key: 'GPU 一刻都不该闲着。连续批处理通常能把吞吐提高好几倍。',
      ui(el, S) { S.roC = Lab.ui.readouts(el, [['s', '静态 · 完成'], ['c', '连续 · 完成']]); Lab.ui.button(Lab.ui.row(el), { label: '换一串请求', onClick: () => S.cbReset(true) }); },
    },
    {
      title: '更快、更省：几个常用手段',
      body: `<p><b>${Lab.term('quant', '量化')}</b>：权重从 16 位压到 8 位、4 位，每步要读的字节少了，自然更快。<b>${Lab.term('specdec')}</b>：小模型先猜几个字，大模型一次验证。</p>
             <p><b>FlashAttention</b>：注意力切块在芯片缓存里算完，少走显存。<b>MoE</b>：每个字只激活一小部分专家。</p>`,
      key: '没有免费午餐：量化可能掉一点效果，投机解码要多跑一个小模型，MoE 总权重一样要放得下。',
      real: 'DeepSeek-V3 总参数 671B，每个 token 只激活约 37B。',
      ui(el, S) {
        Lab.ui.seg(el, { options: Object.entries(PRECS).map(([v, p]) => ({ value: v, label: p.label })), value: S.prec, onChange: v => { S.prec = v; S.demo = 'prec'; } });
        const w = Lab.h('div', 'chips'); el.appendChild(w);
        TRICKS.forEach(([k, label]) => {
          const b = Lab.h('button', 'chip', label); b.type = 'button';
          b.onclick = () => { S.on[k] = !S.on[k]; b.classList.toggle('on', S.on[k]); S.demo = k; };
          w.appendChild(b);
        });
      },
    },
    {
      title: '部署：把 140 GB 权重送上线',
      body: `<p>权重以 safetensors 分片存在对象存储里。上线时下载到机器，按张量并行切开：8 张卡各拿每个矩阵的 1/8。</p>
             <p>推理引擎（vLLM、SGLang、TensorRT-LLM）把它包装成 OpenAI 兼容的 API。路由器把请求分给多个副本，流量涨了自动加副本——但每次冷启动都要搬 140 GB。</p>`,
      key: '训练是一次性的大工程；推理是每天亿万次的小生意，拼的是成本和延迟。',
      ui(el, S) {
        const r = Lab.ui.row(el);
        S.surgeBtn = Lab.ui.button(r, { label: '流量暴涨', primary: true, onClick: () => S.surge() });
        S.roD = Lab.ui.readouts(el, [['r', '副本 / H100'], ['c', '冷启动（估算）']]);
      },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { logB: 4, kvMode: 'naive', prec: 'bf16', on: { spec: false, flash: false, moe: false }, demo: 'prec', vis: [1, 0, 0, 0, 0, 0], dB: 16, dm: { w: 140, sp: 40, kv: 460 } };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); } };
    const fmtK = v => v >= 1000 ? (v / 1000).toFixed(1) + 'k' : v.toFixed(0);
    S.syncB = () => { if (!S.roB) return; const B = 2 ** S.logB; S.roB.set('all', fmtK(thr(B))); S.roB.set('one', per(B).toFixed(0), per(B) < 40 ? 'bad' : ''); };

    /* ---------- scene 0: prefill vs decode ---------- */
    const PROMPT = [...'请帮我写一首关于秋天的短诗要押韵'], OUT = [...'秋风起落叶黄雁南飞稻花香'];
    const drawPhases = (A, t, mob) => {
      const CY = 8.5, u = t % CY, pre = u < 1.3, nOut = pre ? 0 : Math.min(OUT.length, Math.floor((u - 1.3) / .45) + 1), tokU = pre ? 0 : ((u - 1.3) % .45) / .45;
      const done = nOut >= OUT.length && tokU > .9;
      const mw = A.w * (mob ? .62 : .5), mx = A.x + (mob ? 0 : A.w * .08), my = A.y + (mob ? A.h * .24 : Math.min(A.h * .2, 130) + 40), mh = A.h * (mob ? .24 : .26);
      // prompt row
      const n = PROMPT.length, cw = Math.min(26, mw / n), px = mx + (mw - cw * n) / 2;
      T('提示词（一次性全部读入）', mx, A.y + 8, { size: mob ? 10.5 : 12, color: C.fg3 });
      const drawPrompt = fly => PROMPT.forEach((c, i) => {
        const k = fly ? L.ease.inOut(L.clamp(u / 1.1 - i * .012, 0, 1)) : 0, y = L.lerp(A.y + 30, my + mh * .5, k);
        const a = fly ? (1 - k) : (pre ? .25 : .45);
        if (a < .02) return;
        box(px + i * cw + 1, y - 10, cw - 2, 20, 5, L.rgba(C.ice, .14 * a + .03), L.rgba(C.ice, .55 * a));
        T(c, px + i * cw + cw / 2, y, { align: 'center', size: mob ? 10.5 : 12, font: 'sc', color: C.fg, alpha: Math.max(.2, a) });
      });
      drawPrompt(false);
      // model
      const glow = pre ? .35 + .25 * Math.sin(t * 20) : .05 + .15 * (1 - tokU);
      g.glow(ctx, mx + mw / 2, my + mh / 2, mw * .6, pre ? C.ice : C.violet, glow * .5);
      box(mx, my, mw, mh, 14, 'rgba(14,17,28,.92)', L.rgba(pre ? C.ice : C.violet, .3 + glow));
      for (let k = 1; k < 20; k++) g.line(ctx, mx + 10, my + mh * k / 20, mx + mw - 10, my + mh * k / 20, 'rgba(255,255,255,.05)', 1);
      if (pre) drawPrompt(true);
      T('70B 模型 · 8 × H100', mx + mw / 2, my + mh / 2, { align: 'center', size: mob ? 12 : 14, color: C.fg, weight: 500 });
      // HBM band + weight stream on decode
      const hy = my + mh + 12;
      box(mx, hy, mw, 16, 8, 'rgba(159,186,255,.08)', 'rgba(159,186,255,.3)');
      T(mob ? 'HBM：140 GB 权重' : 'HBM 显存：140 GB 权重', mx + mw / 2, hy + 8, { align: 'center', size: 10.5, font: 'sc', color: C.fg2 });
      if (!pre && !done) for (let k = 0; k < 18; k++) { const v = (tokU * 1.4 + k / 18) % 1, x = mx + 12 + (mw - 24) * (k / 18), y = L.lerp(hy, my + mh - 4, v); g.circle(ctx, x, y, 1.6, L.rgba(C.ice, .9 * (1 - v))); }
      // output row
      const oy = hy + (mob ? 52 : 72), ow = Math.min(26, mw / OUT.length), ox = mx + (mw - ow * OUT.length) / 2;
      T('输出（一次一个字）', mx, oy - 24, { size: mob ? 10.5 : 12, color: C.fg3 });
      OUT.forEach((c, i) => {
        const on = i < nOut, fresh = i === nOut - 1 && !done;
        box(ox + i * ow + 1, oy - 10, ow - 2, 20, 5, on ? L.rgba(C.violet, fresh ? .35 : .15) : 'rgba(255,255,255,.02)', on ? L.rgba(C.violet, .6) : 'rgba(255,255,255,.06)');
        if (on) T(c, ox + i * ow + ow / 2, oy, { align: 'center', size: mob ? 10.5 : 12, font: 'sc', color: C.fg });
      });
      // meters
      const meters = [['算力', pre ? .92 : .12, C.ice], ['显存带宽', pre ? .3 : (done ? .05 : .9), C.violet]];
      const gx = mob ? mx + mw + 14 : mx + mw + A.w * .08, gw = A.x + A.w - gx;
      meters.forEach(([nm, v, col], i) => {
        const y = my + i * (mh / 2) + 8, bw = Math.min(gw - 4, 200);
        T(nm, gx, y, { size: mob ? 10.5 : 12, color: C.fg2 });
        box(gx, y + 12, bw, 10, 5, 'rgba(255,255,255,.05)');
        box(gx, y + 12, Math.max(6, bw * v), 10, 5, L.rgba(col, .75));
      });
      T(pre ? 'Prefill' : done ? '完成' : 'Decode', gx, my + mh + 8, { size: mob ? 13 : 18, font: 'serif', color: pre ? C.ice : C.violet, italic: true });
      // timeline
      const ty = oy + (mob ? 40 : 62), tx = A.x + (mob ? 0 : A.w * .08), tw = A.w * (mob ? 1 : .84), X = s => tx + s / (CY - .5) * tw;
      if (ty < A.y + A.h + 10) {
        g.line(ctx, tx, ty, tx + tw, ty, 'rgba(255,255,255,.15)', 1);
        box(tx, ty - 5, X(1.3) - tx, 10, 3, L.rgba(C.ice, .5));
        for (let i = 0; i < OUT.length; i++) { const x = X(1.3 + i * .45 + .45); g.line(ctx, x, ty - 6, x, ty + 6, L.rgba(C.violet, i < nOut ? .9 : .2), 1.5); }
        g.line(ctx, X(Math.min(u, CY - .5)), ty - 12, X(Math.min(u, CY - .5)), ty + 12, C.fg, 1);
        T('首字延迟 TTFT', tx, ty + 18, { size: 10.5, color: C.ice });
        if (mob) T('之后每字一个刻度', tx + tw, ty + 18, { align: 'right', size: 10.5, color: C.violet }); else T('之后每个字：读一遍全部权重（约 20–30 毫秒）', X(1.5), ty + 18, { size: 10.5, color: C.violet });
      }
    };

    /* ---------- scene 1: batching ---------- */
    const drawBatch = (A, t, mob, dt) => {
      S.dB = L.damp(S.dB, 2 ** S.logB, 6, dt); const B = S.dB;
      // fan
      const fx = A.x, fw = mob ? A.w : A.w * .34, fh = mob ? A.h * .34 : A.h * .7, fy = A.y + (mob ? 0 : A.h * .12);
      const wx = fx + (mob ? fw * .08 : 0), wy = fy + fh / 2, ww = mob ? 64 : 76, wh = mob ? 46 : 92;
      box(wx, wy - wh / 2, ww, wh, 10, 'rgba(159,186,255,.12)', 'rgba(159,186,255,.45)');
      T('权重', wx + ww / 2, wy - 8, { align: 'center', size: 12, color: C.fg });
      T('读 1 次', wx + ww / 2, wy + 10, { align: 'center', size: 10.5, font: 'sc', color: C.fg3 });
      const shown = Math.min(32, Math.round(B)), ux = fx + fw - 8, cyc = (t * 1.1) % 1;
      for (let i = 0; i < shown; i++) {
        const y = fy + 12 + (fh - 24) * (shown === 1 ? .5 : i / (shown - 1));
        ctx.beginPath(); ctx.moveTo(wx + ww, wy); ctx.bezierCurveTo(wx + ww + (ux - wx - ww) * .5, wy, wx + ww + (ux - wx - ww) * .5, y, ux, y);
        ctx.strokeStyle = L.rgba(C.violet, .25); ctx.lineWidth = 1; ctx.stroke();
        const p = cyc, bx = L.lerp(wx + ww, ux, p), by = L.lerp(wy, y, p * p * (3 - 2 * p));
        g.circle(ctx, bx, by, 1.6, L.rgba(C.ice, .9));
        g.circle(ctx, ux, y, shown > 16 ? 2.5 : 4, L.rgba(C.mint, .85));
      }
      T(`${Math.round(B)} 位用户${B > 32 ? '（只画 32 个）' : ''}`, ux, fy - 4 + (mob ? 2 : 0), { align: 'right', size: 11, color: C.fg3 });
      // chart
      const cx = mob ? A.x + 40 : A.x + A.w * .44, cy = mob ? A.y + A.h * .44 : A.y + 30, cw = mob ? A.w - 80 : A.w * .5, chh = mob ? A.h * .44 : A.h * .66;
      const V = L.view({ x: cx, y: cy, w: cw, h: chh }, 0, 9, 0, 20000), V2 = L.view({ x: cx, y: cy, w: cw, h: chh }, 0, 9, 0, 160);
      g.axes(ctx, V, { xt: [0, 3, 6, 9], yt: [0, 10000, 20000], grid: true, fmtx: v => String(2 ** v), fmty: v => v ? v / 1000 + 'k' : '0', xl: mob ? '' : '批大小 B（对数）', yl: '总吞吐 字/秒' });
      [80, 160].forEach(v => T(String(v), cx + cw + 8, V2.Y(v), { size: 11, font: 'mono', color: L.rgba(C.mint, .8) }));
      T('每人 字/秒', cx + cw, cy - 16, { align: 'right', size: 11.5, color: C.mint });
      const curve = (f, VV, col) => { ctx.beginPath(); for (let k = 0; k <= 90; k++) { const lb = k / 10, y = VV.Y(f(2 ** lb)); k ? ctx.lineTo(VV.X(lb), y) : ctx.moveTo(VV.X(lb), y); } ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1; };
      curve(thr, V, C.ice); curve(per, V2, L.rgba(C.mint, .8));
      const lb = Math.log2(B);
      g.line(ctx, V.X(lb), V.y, V.X(lb), V.y + V.h, 'rgba(255,255,255,.2)', 1, [3, 3]);
      g.glow(ctx, V.X(lb), V.Y(thr(B)), 16, C.ice, .6); g.circle(ctx, V.X(lb), V.Y(thr(B)), 4.5, C.fg);
      g.circle(ctx, V2.X(lb), V2.Y(per(B)), 4, C.mint);
      const knee = Math.log2(232);
      if (!mob) { T('带宽瓶颈 ←', V.X(knee) - 6, V.y + V.h - 14, { align: 'right', size: 10.5, color: C.fg3 }); T('→ 算力', V.X(knee) + 6, V.y + V.h - 14, { size: 10.5, color: C.fg3 }); }
      g.line(ctx, V.X(knee), V.y + 4, V.X(knee), V.y + V.h, 'rgba(255,255,255,.12)', 1);
      T('示意 · 按 H100 峰值的 80% 带宽、30% 算力估算', cx, cy + chh + (mob ? 30 : 46), { size: 10.5, color: C.fg4 });
    };

    /* ---------- scene 2: KV cache paging ---------- */
    const KCOL = 32, KROW = 12, NB = KCOL * KROW, RES = 24, PFX = 4;
    const hues = [C.ice, C.violet, C.pink, C.mint, C.cyan, C.rose, C.coral, C.blue];
    const kr = L.rng(11);
    const K = { reqs: [], owner: new Int16Array(NB).fill(-1), id: 0, acc: 0 };
    S.kvReset = () => { K.reqs = []; K.owner.fill(-1); K.acc = 0; };
    const kvAdmit = () => {
      const mode = S.kvMode, pf = mode === 'prefix';
      const free = []; for (let i = pf ? PFX : 0; i < NB; i++) if (K.owner[i] < 0) free.push(i);
      if (mode === 'naive') {
        const slots = Math.floor(NB / RES);
        for (let s = 0; s < slots; s++) if (!K.reqs.some(r => r.slot === s)) {
          const r = { id: K.id++, slot: s, len: 1, target: 5 + ((kr() * 15) | 0), blocks: [], col: hues[K.id % hues.length] };
          for (let b = 0; b < RES; b++) K.owner[s * RES + b] = r.id;
          K.reqs.push(r); return true;
        }
        return false;
      }
      if (free.length < 6) return false;
      const r = { id: K.id++, len: pf ? PFX + 1 : 1, target: (pf ? PFX : 0) + 5 + ((kr() * 15) | 0), blocks: [], col: hues[K.id % hues.length] };
      const b = free[(kr() * free.length) | 0]; K.owner[b] = r.id; r.blocks.push(b); K.reqs.push(r); return true;
    };
    const kvTick = () => {
      const mode = S.kvMode, pf = mode === 'prefix';
      K.reqs.forEach(r => {
        if (r.len >= r.target) { r.done = true; return; }
        r.len++;
        if (mode !== 'naive') {
          const need = r.len - (pf ? PFX : 0);
          if (need > r.blocks.length) {
            const free = []; for (let i = pf ? PFX : 0; i < NB; i++) if (K.owner[i] < 0) free.push(i);
            if (free.length) { const b = free[(kr() * free.length) | 0]; K.owner[b] = r.id; r.blocks.push(b); } else r.len--;
          }
        }
      });
      K.reqs.filter(r => r.done).forEach(r => { for (let i = 0; i < NB; i++) if (K.owner[i] === r.id) K.owner[i] = -1; });
      K.reqs = K.reqs.filter(r => !r.done);
      for (let k = 0; k < 3; k++) if (!kvAdmit()) break;
      if (S.roK) {
        const used = K.reqs.reduce((s, r) => s + (mode === 'naive' ? r.len : r.blocks.length), 0) + (pf ? PFX : 0);
        const alloc = mode === 'naive' ? K.reqs.length * RES : NB - K.owner.reduce((s, o, i) => s + (o < 0 && (!pf || i >= PFX) ? 1 : 0), 0);
        S.roK.set('use', `${Math.round(used / Math.max(1, alloc) * 100)}%`, used / Math.max(1, alloc) > .85 ? 'good' : 'bad');
        S.roK.set('n', `${K.reqs.length} 人`);
      }
    };
    const drawKV = (A, t, mob, dt) => {
      if (api.step === 2) { K.acc += dt; while (K.acc > .22) { K.acc -= .22; kvTick(); } }
      // memory bar
      const bw = A.w, by = A.y + 14, segs = [[140, C.ice, '权重 140 GB'], [40, 'rgba(255,255,255,.25)', '其他'], [460, C.mint, 'KV cache 池 460 GB']];
      T('8 × 80 GB = 640 GB 显存', A.x, A.y, { size: 11.5, color: C.fg3 });
      let x = A.x;
      segs.forEach(([v, col, nm]) => { const w = bw * v / 640; box(x + 1, by + 6, w - 2, 16, 4, col.startsWith('#') ? L.rgba(col, .45) : col); if (w > 70) T(mob && v < 100 ? '' : nm, x + 8, by + 14, { size: 10.5, color: 'rgba(5,6,11,.85)', weight: 500 }); x += w; });
      // KV pool zoom
      const gy = by + (mob ? 40 : 56), cs = Math.min(bw / KCOL, (A.y + A.h - gy - (mob ? 26 : 50)) / KROW), gw = cs * KCOL;
      const gx = A.x + (bw - gw) / 2;
      g.line(ctx, A.x + bw * 180 / 640, by + 22, gx, gy - 4, 'rgba(143,240,184,.18)', 1); g.line(ctx, A.x + bw, by + 22, gx + gw, gy - 4, 'rgba(143,240,184,.18)', 1);
      const byId = Object.fromEntries(K.reqs.map(r => [r.id, r]));
      for (let i = 0; i < NB; i++) {
        const c = i % KCOL, r = (i / KCOL) | 0, x0 = gx + c * cs, y0 = gy + r * cs, o = K.owner[i];
        if (S.kvMode === 'prefix' && i < PFX) { box(x0 + 1, y0 + 1, cs - 2, cs - 2, 2, L.rgba(C.gold, .85), '#fff'); continue; }
        if (o < 0) { ctx.fillStyle = 'rgba(255,255,255,.04)'; ctx.fillRect(x0 + 1, y0 + 1, cs - 2, cs - 2); continue; }
        const q = byId[o]; if (!q) continue;
        const used = S.kvMode === 'naive' ? (i - q.slot * RES) < q.len : true;
        if (used) { ctx.fillStyle = L.rgba(q.col, .7); ctx.fillRect(x0 + 1, y0 + 1, cs - 2, cs - 2); }
        else { ctx.fillStyle = L.rgba(q.col, .09); ctx.fillRect(x0 + 1, y0 + 1, cs - 2, cs - 2); ctx.strokeStyle = L.rgba(q.col, .45); ctx.setLineDash([2, 2]); ctx.strokeRect(x0 + 1.5, y0 + 1.5, cs - 3, cs - 3); ctx.setLineDash([]); }
      }
      const ly = gy + KROW * cs + (mob ? 14 : 22);
      const msg = S.kvMode === 'naive' ? '虚线 = 预留了却没用上的显存' : S.kvMode === 'paged' ? '每人的块散落各处，用一块借一块' : '金色 = 系统提示词，所有人共用一份';
      T(msg, A.x, ly, { size: mob ? 10.5 : 12, color: C.fg2 });
      if (!mob) T(`每个 token ${(KV_TOK / 1e6).toFixed(2)} MB · 4,000 字的对话 ≈ ${(KV_TOK * 4000 / 1e9).toFixed(1)} GB`, A.x + A.w, ly, { align: 'right', size: 11, font: 'mono', color: C.fg3 });
    };

    /* ---------- scene 3: static vs continuous batching ---------- */
    const SL = 8, COLS = 64;
    const CB = { lens: [], st: null, ct: null, cur: 0 };
    const sched = (lens, cont) => {
      const grid = Array.from({ length: SL }, () => new Int16Array(COLS).fill(-1)); let next = 0, fin = [];
      if (cont) {
        const end = new Array(SL).fill(0);
        while (next < lens.length) { let s = 0; for (let k = 1; k < SL; k++) if (end[k] < end[s]) s = k; if (end[s] >= COLS) break; const id = next++, l = lens[id]; for (let k = 0; k < l && end[s] + k < COLS; k++) grid[s][end[s] + k] = id; if (end[s] + l <= COLS) fin.push(end[s] + l); end[s] += l; }
      } else {
        let tm = 0;
        while (tm < COLS && next < lens.length) { const ids = []; for (let s = 0; s < SL && next < lens.length; s++) ids.push(next++); const mx = Math.max(...ids.map(i => lens[i])); ids.forEach((id, s) => { for (let k = 0; k < lens[id] && tm + k < COLS; k++) grid[s][tm + k] = id; if (tm + lens[id] <= COLS) fin.push(tm + lens[id]); }); tm += mx; }
      }
      return { grid, fin };
    };
    const cr = L.rng(23);
    S.cbReset = reroll => {
      if (reroll || !CB.lens.length) CB.lens = Array.from({ length: 80 }, () => { const v = cr(); return v < .6 ? 3 + ((cr() * 8) | 0) : 12 + ((cr() * 26) | 0); });
      CB.st = sched(CB.lens, false); CB.ct = sched(CB.lens, true); CB.cur = 0;
    };
    S.cbReset(true);
    const drawCB = (A, t, mob, dt) => {
      if (api.step === 3) { CB.cur += dt * 9; if (CB.cur > COLS + 14) CB.cur = 0; }
      const cur = Math.min(COLS, CB.cur);
      const lx = mob ? 0 : 92, gx = A.x + lx, gw = A.w - lx, cw = gw / COLS, lane = Math.min((A.h - 70) / 2, mob ? 150 : 220), rh = (lane - 24) / SL;
      [[CB.st, '静态批处理', 0], [CB.ct, '连续批处理', 1]].forEach(([sc, name, k]) => {
        const y0 = A.y + k * (lane + 28);
        let busy = 0;
        T(name, mob ? A.x : A.x, y0 + 4, { size: mob ? 11.5 : 13, color: k ? C.mint : C.fg, weight: 500 });
        for (let s = 0; s < SL; s++) for (let c = 0; c < COLS; c++) {
          const id = sc.grid[s][c], x = gx + c * cw, y = y0 + 20 + s * rh;
          if (c >= cur) { ctx.fillStyle = 'rgba(255,255,255,.025)'; ctx.fillRect(x + .5, y + .5, cw - 1, rh - 1.5); continue; }
          if (id >= 0) { busy++; const st = c === 0 || sc.grid[s][c - 1] !== id; ctx.fillStyle = L.rgba(hues[id % hues.length], .62); ctx.fillRect(x + (st ? 2 : 0), y + .5, cw - (st ? 2 : 0), rh - 1.5); }
          else { ctx.fillStyle = 'rgba(255,122,122,.13)'; ctx.fillRect(x + .5, y + .5, cw - 1, rh - 1.5); }
        }
        if (!mob) T('8 个位置', A.x, y0 + 20 + SL * rh / 2, { size: 11, color: C.fg3 });
        const util = cur > 0 ? busy / (SL * Math.floor(cur) || 1) : 0, done = sc.fin.filter(f => f <= cur).length;
        T(`利用率 ${Math.round(Math.min(1, util) * 100)}%`, A.x + A.w, y0 + 4, { align: 'right', size: 11.5, font: 'mono', color: k ? C.mint : C.fg2 });
        if (S.roC) S.roC.set(k ? 'c' : 's', `${done} 个`, k ? 'good' : '');
      });
      const cx = gx + cur * cw; g.line(ctx, cx, A.y + 16, cx, A.y + 2 * lane + 40, 'rgba(255,255,255,.45)', 1);
      const ly = A.y + 2 * lane + (mob ? 46 : 58);
      if (ly < A.y + A.h + 16) { ctx.fillStyle = 'rgba(255,122,122,.3)'; ctx.fillRect(A.x, ly - 5, 10, 10); T('空转：这个位置的请求已写完，却在等别人', A.x + 16, ly, { size: mob ? 10.5 : 11.5, color: C.fg3 }); }
    };

    /* ---------- scene 4: tricks ---------- */
    const drawTricks = (A, t, mob, dt) => {
      const p = PRECS[S.prec]; let sp = 40 * p.sp; TRICKS.forEach(([k, , m]) => { if (S.on[k]) sp *= m; });
      const kv = 640 - 40 - p.w;
      S.dm.w = L.damp(S.dm.w, p.w, 6, dt); S.dm.sp = L.damp(S.dm.sp, sp, 6, dt); S.dm.kv = L.damp(S.dm.kv, kv, 6, dt);
      const rows = [['权重占显存', S.dm.w, 140, `${S.dm.w.toFixed(0)} GB`, C.ice], ['留给 KV cache', S.dm.kv, 640, `${S.dm.kv.toFixed(0)} GB`, C.mint], ['每人生成速度', S.dm.sp, 1000, `${S.dm.sp.toFixed(0)} 字/秒`, C.amber]];
      const lx = mob ? 84 : 120, bw = A.w - lx - (mob ? 70 : 100), rh = mob ? 30 : 40;
      rows.forEach(([nm, v, mx, txt, col], i) => {
        const y = A.y + 10 + i * rh;
        T(nm, A.x, y, { size: mob ? 11 : 12.5, color: C.fg2 });
        box(A.x + lx, y - 6, bw, 12, 6, 'rgba(255,255,255,.05)');
        box(A.x + lx, y - 6, Math.max(6, bw * Math.min(1, v / mx)), 12, 6, L.rgba(col, .7));
        T(txt, A.x + lx + bw + 10, y, { size: mob ? 11 : 12.5, font: 'mono', color: col });
      });
      T('示意 · 各手段的倍数随模型、批大小、上下文长度变化很大', A.x, A.y + 10 + 3 * rh, { size: 10.5, color: C.fg4 });
      // demo panel
      const py = A.y + 10 + 3 * rh + (mob ? 20 : 30), ph = Math.min(A.y + A.h - py, mob ? 210 : 300), pw = A.w;
      box(A.x, py, pw, ph, 14, 'rgba(12,14,24,.55)', 'rgba(255,255,255,.08)');
      const cx = A.x + pw / 2, cy = py + ph / 2;
      if (S.demo === 'prec') {
        const bits = p.w === 140 ? 16 : p.w === 70 ? 8 : 4, n = mob ? 6 : 10, cw = Math.min(46, (pw - 40) / n), rhh = Math.min(30, ph / 6);
        T(`每个权重用 ${bits} 位存 → 每步要读的字节是原来的 ${bits / 16 === 1 ? '1' : bits === 8 ? '1/2' : '1/4'}`, cx, py + 22, { align: 'center', size: mob ? 11 : 13, color: C.fg });
        for (let r = 0; r < 3; r++) for (let c = 0; c < n; c++) {
          const x = cx - n * cw / 2 + c * cw, y = cy - 30 + r * (rhh + 8);
          for (let b = 0; b < 16; b++) { const on = b < bits; ctx.fillStyle = on ? L.rgba(C.ice, .25 + .5 * ((b + c + r) % 3 === 0)) : 'rgba(255,255,255,.035)'; ctx.fillRect(x + b * (cw - 6) / 16, y, (cw - 6) / 16 - .5, rhh); }
        }
      } else if (S.demo === 'spec') {
        const W = [...'秋风起落叶黄'], ok = 4, u = (t * .5) % 1, n = W.length, cw = Math.min(40, (pw - 60) / n), x0 = cx - n * cw / 2;
        T(S.on.spec ? '小模型猜 6 个字 → 大模型一次前向验证 → 收下猜对的前 4 个' : '投机解码已关闭：一次只出一个字', cx, py + 22, { align: 'center', size: mob ? 10.5 : 13, color: C.fg });
        T('小模型', x0 - 8, cy - 18, { align: 'right', size: 11, color: C.fg3 }); T('大模型', x0 - 8, cy + 26, { align: 'right', size: 11, color: C.fg3 });
        W.forEach((c, i) => {
          const a = L.clamp(u * 3 - i * .3, 0, 1);
          box(x0 + i * cw + 2, cy - 30, cw - 4, 24, 5, L.rgba(C.violet, .15 * a), L.rgba(C.violet, .5 * a));
          T(c, x0 + i * cw + cw / 2, cy - 18, { align: 'center', size: 12, font: 'sc', color: C.fg2, alpha: a });
          const v = L.clamp(u * 3 - 1.5, 0, 1);
          if (v > 0) { const good = i < ok; T(good ? '✓' : i === ok ? '✗' : '·', x0 + i * cw + cw / 2, cy + 26, { align: 'center', size: 15, color: good ? C.mint : C.red, alpha: v }); }
        });
      } else if (S.demo === 'flash') {
        const n = 8, s = Math.min(ph - 60, 150) / n, x0 = cx - n * s - 20, y0 = py + 40;
        T('注意力矩阵切成小块，在芯片缓存里算完再写回', cx, py + 22, { align: 'center', size: mob ? 10.5 : 13, color: C.fg });
        const k = Math.floor(t * 6) % (n * n);
        for (let i = 0; i < n * n; i++) { const r = (i / n) | 0, c = i % n; ctx.fillStyle = i < k ? L.rgba(C.cyan, .4) : i === k ? L.rgba(C.cyan, .95) : 'rgba(255,255,255,.05)'; ctx.fillRect(x0 + c * s + .5, y0 + r * s + .5, s - 1, s - 1); }
        const bx = cx + 30; box(bx, y0 + s * 2, Math.min(120, pw / 2 - 40), s * 3, 8, 'rgba(111,227,240,.1)', L.rgba(C.cyan, .5));
        T('SRAM 缓存', bx + 10, y0 + s * 3.5, { size: 11, color: C.cyan });
        g.line(ctx, x0 + (k % n) * s + s, y0 + ((k / n) | 0) * s + s / 2, bx, y0 + s * 3.5, L.rgba(C.cyan, .4), 1, [3, 3]);
      } else if (S.demo === 'moe') {
        const n = 8, ew = Math.min(64, (pw - 60) / n), x0 = cx - n * ew / 2, ey = cy + 18, pick = [(Math.floor(t * 1.2) * 3) % n, (Math.floor(t * 1.2) * 5 + 2) % n];
        T('路由器为每个字挑 2 个专家，其他专家这一步不用算', cx, py + 22, { align: 'center', size: mob ? 10.5 : 13, color: C.fg });
        g.circle(ctx, cx, cy - 28, 9, L.rgba(C.gold, .8));
        for (let i = 0; i < n; i++) {
          const on = pick.includes(i), x = x0 + i * ew;
          if (on) g.line(ctx, cx, cy - 20, x + ew / 2, ey, L.rgba(C.gold, .6), 1.4);
          box(x + 3, ey, ew - 6, 34, 6, on ? L.rgba(C.gold, .35) : 'rgba(255,255,255,.04)', on ? L.rgba(C.gold, .7) : 'rgba(255,255,255,.1)');
          T(`E${i + 1}`, x + ew / 2, ey + 17, { align: 'center', size: 10.5, font: 'mono', color: on ? C.fg : C.fg3 });
        }
      }
    };

    /* ---------- scene 5: deploy ---------- */
    const DPL = { reps: [{ load: 1 }, { load: 1 }], users: 6, reqs: [], acc: 0, pending: 0 };
    S.surge = () => {
      if (DPL.users < 20) { DPL.users = 22; DPL.pending = 1.2; if (S.surgeBtn) S.surgeBtn.textContent = '流量回落'; }
      else { DPL.users = 6; if (DPL.reps.length > 2) DPL.reps.length = 2; if (S.surgeBtn) S.surgeBtn.textContent = '流量暴涨'; }
    };
    const dr = L.rng(31);
    const drawDeploy = (A, t, mob, dt) => {
      const live = api.step === 5;
      if (live) {
        if (DPL.pending > 0) { DPL.pending -= dt; if (DPL.pending <= 0 && DPL.reps.length < 4) { DPL.reps.push({ load: 0 }); if (DPL.reps.length < 4 && DPL.users > 20) DPL.pending = 2.5; } }
        DPL.reps.forEach(r => { if (r.load < 1) r.load = Math.min(1, r.load + dt / 4); });
        DPL.acc += dt * DPL.users * .5;
        while (DPL.acc > 1) { DPL.acc--; const ready = DPL.reps.map((r, i) => r.load >= 1 ? i : -1).filter(i => i >= 0); DPL.reqs.push({ u: (dr() * DPL.users) | 0, rep: ready[(dr() * ready.length) | 0], p: 0 }); }
        DPL.reqs.forEach(q => { q.p += dt * .7; }); DPL.reqs = DPL.reqs.filter(q => q.p < 1);
      }
      if (S.roD) { S.roD.set('r', `${DPL.reps.length} / ${DPL.reps.length * 8}`); S.roD.set('c', '约 15–60 秒'); }
      const sw = A.w * (mob ? .2 : .2), rx = A.x + A.w * (mob ? .27 : .3), rw = A.w * (mob ? .4 : .34), ux = A.x + A.w * (mob ? .82 : .8);
      // storage
      const sy = A.y + 20, sh = A.h * .62;
      box(A.x, sy, sw, sh, 12, 'rgba(255,211,110,.06)', 'rgba(255,211,110,.3)');
      T(mob ? '对象存储' : '对象存储', A.x + sw / 2, sy - 10, { align: 'center', size: 11.5, color: C.gold });
      const ns = 10;
      for (let i = 0; i < ns; i++) {
        const y = sy + 12 + i * (sh - 24) / ns;
        box(A.x + 8, y, sw - 16, (sh - 24) / ns - 4, 3, L.rgba(C.gold, .14));
        if (!mob && sw > 120) T(`model-${String(i * 3 + 1).padStart(5, '0')}-of-00030`, A.x + 14, y + ((sh - 24) / ns - 4) / 2, { size: 9.5, font: 'mono', color: C.fg3 });
      }
      T(mob ? '30 个分片' : '.safetensors × 30', A.x + sw / 2, sy + sh + 14, { align: 'center', size: 10.5, font: 'mono', color: C.fg3 });
      // replicas
      const n = DPL.reps.length, rh = Math.min(84, (A.h * .8 - 10 * (n - 1)) / 4), ry0 = A.y + 20;
      const repY = i => ry0 + i * (rh + 12);
      DPL.reps.forEach((r, i) => {
        const y = repY(i), ready = r.load >= 1;
        box(rx, y, rw, rh, 10, 'rgba(14,16,28,.85)', ready ? 'rgba(159,186,255,.35)' : L.rgba(C.gold, .5 + .3 * Math.sin(t * 6)));
        const cw = (rw - 18) / 8;
        for (let k = 0; k < 8; k++) {
          const x = rx + 9 + k * cw, cy = y + 22, chh = rh - 32, f = L.clamp(r.load * 1.1 - k * .012, 0, 1);
          ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(x + 1, cy, cw - 2, chh);
          ctx.fillStyle = L.rgba([C.ice, C.violet, C.pink, C.rose, C.amber, C.gold, C.mint, C.cyan][k], .55); ctx.fillRect(x + 1, cy + chh * (1 - f), cw - 2, chh * f);
        }
        T(ready ? (mob ? `副本 ${i + 1}` : `副本 ${i + 1} · vLLM · 8×H100`) : `冷启动 ${Math.round(r.load * 100)}%`, rx + 9, y + 11, { size: 10.5, color: ready ? C.fg2 : C.gold });
        if (!ready) for (let k = 0; k < 6; k++) { const v = (t * 1.3 + k / 6) % 1; g.circle(ctx, L.lerp(A.x + sw, rx, v), L.lerp(sy + sh / 2, y + rh / 2, v), 2, L.rgba(C.gold, .9)); }
      });
      if (!mob) T('每张卡拿每个矩阵的 1/8（张量并行）', rx + rw / 2, repY(n - 1) + rh + 16, { align: 'center', size: 10.5, color: C.fg3 });
      // router + users
      const rtx = rx + rw + (ux - rx - rw) * .45, rty = A.y + 20 + A.h * .31;
      g.glow(ctx, rtx, rty, 26, C.ice, .35); g.circle(ctx, rtx, rty, 12, 'rgba(14,16,28,.9)', L.rgba(C.ice, .7), 1.2);
      T('路由', rtx, rty + 26, { align: 'center', size: 10.5, color: C.fg2 });
      const uy = i => A.y + 24 + (A.h * .62) * (i / Math.max(1, DPL.users - 1));
      for (let i = 0; i < DPL.users; i++) g.circle(ctx, ux + 10, uy(i), 3, L.rgba(C.mint, .8));
      T(DPL.users === 6 ? '用户 · 平时' : '用户 · 高峰', ux + 10, A.y + 8, { align: 'center', size: 10.5, color: C.mint });
      DPL.reqs.forEach(q => {
        if (q.rep == null || q.u >= DPL.users) return;
        const ry = repY(q.rep) + rh / 2, uyy = uy(q.u);
        let x, y; if (q.p < .5) { const v = q.p * 2; x = L.lerp(ux + 10, rtx, v); y = L.lerp(uyy, rty, v); } else { const v = (q.p - .5) * 2; x = L.lerp(rtx, rx + rw, v); y = L.lerp(rty, ry, v); }
        g.glow(ctx, x, y, 7, C.mint, .5); g.circle(ctx, x, y, 2.2, C.fg);
      });
      const by = A.y + A.h - (mob ? 6 : 14);
      T(mob ? 'API：OpenAI 兼容 · /v1/chat/completions' : '对外：OpenAI 兼容 API（/v1/chat/completions）· 冷启动 = 下载 140 GB + 装进 8 张卡（示意，动画已加速）', A.x, by, { size: mob ? 10 : 11, color: C.fg3 });
    };

    const scenes = [drawPhases, drawBatch, drawKV, drawCB, drawTricks, drawDeploy];
    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      scenes.forEach((f, i) => {
        S.vis[i] = L.damp(S.vis[i], api.step === i ? 1 : 0, 6, dt);
        if (S.vis[i] < .01) return;
        ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1;
      });
      api.cap.textContent = ['Llama-3-70B 级模型 · 8 × H100 · 示意', '解码吞吐 · 示意', 'KV cache · 示意', '同一串请求 · 示意', '优化手段 · 示意', '部署 · 示意'][api.step] || '';
    };
    S.step = i => { if (i === 2 && !K.reqs.length) for (let k = 0; k < 4; k++) kvAdmit(); };
    return S;
  },
});
})();
