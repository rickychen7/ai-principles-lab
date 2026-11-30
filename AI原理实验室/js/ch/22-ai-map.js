/* 21 · 全景 · AI 全景图谱 — one layered stack, bottom (silicon) to top (apps), carried through every step */
(() => {
// bottom → top
const LAYERS = [
  { k: 'chip',    name: '芯片与硬件',     short: '芯片',    en: 'Silicon',        col: '#9fbaff', note: '做乘法的硅片，和喂它数据的显存',
    items: ['GPU（NVIDIA H100 / B200）', 'TPU', 'Apple Silicon（M5）', 'HBM 高带宽显存', '先进制程晶圆厂'], chs: ['compute', 'gpu-cluster'] },
  { k: 'cluster', name: '集群与系统',     short: '集群',    en: 'Clusters',       col: '#8fb2ff', note: '上万张卡连成一台“超级计算机”',
    items: ['数据中心与电力', 'NVLink / InfiniBand 互联', 'CUDA、NCCL 通信库', '调度、监控与容错'], chs: ['gpu-cluster', 'serving'] },
  { k: 'fw',      name: '框架',           short: '框架',    en: 'Frameworks',     col: '#b79bff', note: '把数学写成能在 GPU 上跑的代码',
    items: ['PyTorch', 'JAX', 'MLX', '推理引擎 vLLM / SGLang', '自动求导'], chs: ['backprop', 'training', 'mac-train'] },
  { k: 'data',    name: '数据',           short: '数据',    en: 'Data',           col: '#ff8fd0', note: '模型要读的“课本”',
    items: ['网页文本', '代码', '书籍与论文', '图像、视频、三维', '去重、过滤与清洗', '分词'], chs: ['tokens', 'multimodal'] },
  { k: 'base',    name: '基座模型',       short: '基座',    en: 'Base Models',    col: '#ffd36e', note: '读完课本后，留下的那一大堆权重',
    items: ['预训练', 'Transformer', '语言模型', '图像 / 多模态 / 三维模型', '开源权重 vs 闭源'],
    chs: ['weighted-sum', 'matrix', 'network', 'attention', 'generate', 'diffusion', 'multimodal', 'gen3d'] },
  { k: 'post',    name: '后训练与对齐',   short: '后训练',  en: 'Post-training',  col: '#f4b86f', note: '教它好好回答、守规矩、会推理',
    items: ['SFT 指令微调', '偏好优化（RLHF / DPO）', '推理强化学习', '安全对齐', 'LoRA 等轻量微调'], chs: ['alignment', 'mac-train'] },
  { k: 'serve',   name: '推理服务与 API', short: '服务',    en: 'Serving & API',  col: '#6fe3f0', note: '把同一个模型同时送到无数人面前',
    items: ['KV cache', '连续批处理', '量化', '负载均衡与扩容', '按 token 计费的 API'], chs: ['serving', 'compute', 'generate'] },
  { k: 'harness', name: 'Harness 与智能体', short: 'Harness', en: 'Harness & Agents', col: '#c6f36f', note: '给模型一双手：工具、记忆、循环',
    items: ['智能体循环', '工具调用', 'MCP 工具协议', '上下文与记忆', '权限与沙箱'], chs: ['agent', 'harness', 'harness-lab'] },
  { k: 'app',     name: '应用',           short: '应用',    en: 'Apps',           col: '#ff8fa3', note: '你每天打开的那个产品',
    items: ['聊天助手', '编程智能体', '个人智能体', '图像 / 视频 / 3D 创作', '行业应用'], chs: ['agent', 'harness', 'gen3d'] },
];
const N = LAYERS.length;
// step 2 · a request's journey (down path skips data & post-training: they already live in the weights)
const PATH = [8, 7, 6, 4, 2, 1, 0];
const JOURNEY = [
  ['Tensor Core 乘加，每秒上千万亿次', 'Tensor Core 乘加'],
  ['权重切在 8 张卡上，一起算', '权重分在多张卡'],
  ['调用 GPU 算子（kernel）', '调用 GPU 算子'],
  ['训练时用过 · 这次不经过', '这次不经过'],
  ['几十亿个权重做矩阵乘法', '权重做矩阵乘法'],
  ['早已写进权重 · 这次不经过', '这次不经过'],
  ['排队，和别人的请求拼成一批', '排队、拼批'],
  ['拼上系统提示、工具和记忆', '拼上提示与工具'],
  ['你：明天要带伞吗？', '你：要带伞吗？'],
];
const ANSWER = ['会', '下雨', '，', '带上', '伞', '。'];
// step 4 · 示意 relative shares
const COST = [1, .86, .14, .32, .72, .3, .55, .1, .2];
const PEOPLE = [.05, .07, .2, .14, .1, .16, .26, .55, 1];
// step 5 · what you touch on a MacBook Pro M5
const MAC = [
  ['M5 芯片 · 32GB 统一内存', 'M5 · 32GB'],
  ['跳过：一台电脑就够', '跳过'],
  ['MLX / PyTorch（MPS）', 'MLX / PyTorch'],
  ['你自己的几 MB 文本', '自己的小数据'],
  ['从零训练 nanoGPT，或下载开源小模型', 'nanoGPT / 开源小模型'],
  ['LoRA 微调，学会你的风格', 'LoRA 微调'],
  ['本地推理：mlx_lm.generate', '本地推理'],
  ['可选：给它写个工具循环', '可选：工具循环'],
  ['你自己用', '你自己用'],
];

if (!document.getElementById('css-ch21')) {
  const st = document.createElement('style'); st.id = 'css-ch21';
  st.textContent = `
  .am-detail{padding:14px 16px;border-radius:14px;background:rgba(255,255,255,.035);border:1px solid var(--hair);transition:border-color .4s}
  .am-detail .am-h{display:flex;align-items:baseline;gap:10px;margin-bottom:6px}
  .am-detail .am-h b{font-family:var(--serif-sc);font-weight:500;font-size:17px;color:var(--fg)}
  .am-detail .am-h i{font-style:normal;font-family:var(--mono);font-size:11px;color:var(--fg3);letter-spacing:.06em}
  .am-detail p{margin:0 0 10px;font-size:13.5px;line-height:1.7;color:var(--fg2)}
  .am-links{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
  .am-links small{font-size:11px;letter-spacing:.16em;color:var(--fg3);margin-right:2px}
  .am-links a{font-size:12.5px;padding:3px 10px;border-radius:99px;border:1px solid var(--hair2);color:var(--fg2);text-decoration:none;transition:all .25s var(--ease)}
  .am-links a:hover{color:var(--fg);border-color:currentColor}
  .am-links a em{font-style:normal;font-family:var(--mono);font-size:10.5px;opacity:.6;margin-right:5px}
  `;
  document.head.appendChild(st);
}

const chLink = id => {
  const m = Lab.byId[id]; if (!m) return '';
  return `<a href="#/c/${id}"><em>${String(m.n).padStart(2, '0')}</em>${m.title}</a>`;
};
const macN = () => (Lab.byId['mac-train'] || {}).n || '';

Lab.chapter('ai-map', {
  learn: ['九层全景', '一次请求的往返', '每层讲在哪一章', '钱和人在哪', '你的位置'],
  takeaway: 'AI 不是一个东西，而是一整摞：芯片、集群、框架、数据、模型、对齐、服务、Harness、应用。每一层都站在下一层的肩上。',
  steps: [
    {
      title: '从硅片到智能体，一共九层',
      body: `<p>你在聊天框里打一句话，背后站着一整条链路，从最底下的芯片，一直到最上面的应用。</p>
             <p>前面的每一章，都落在这张图的某一层里。</p>`,
      key: '越往下越“重”：要工厂、电力和巨额资金。越往上越“轻”：一个人一台电脑也能做。',
    },
    {
      title: '一句话的往返',
      body: `<p>你问“明天要带伞吗？”。这句话一路往下：Harness 给它拼上提示和工具，服务层把它和别人的请求拼成一批，模型的权重在 GPU 上做矩阵乘法。</p>
             <p>答案再一个 token 一个 token 地爬回来。数据和后训练这两层，这次没有经过：它们在训练时就已经写进了权重。</p>`,
      key: '训练只做一次；推理每来一个请求，都要把这条路走一遍。',
      ui(el, S) {
        Lab.ui.button(Lab.ui.row(el), { label: '再问一次', onClick: () => { S.jt = 0; } });
      },
    },
    {
      title: '点开任意一层',
      body: `<p>点图里的任意一层，或者下面的按钮：看看这一层里有什么，以及本站哪几章讲的是它。</p>`,
      ui(el, S) {
        const order = LAYERS.map((L, i) => i).reverse();
        S.chips = Lab.ui.chips(el, {
          options: order.map(i => ({ value: i, label: LAYERS[i].short })), value: S.sel,
          onChange: v => S.select(v),
        });
        S.detailEl = Lab.h('div', 'am-detail'); el.appendChild(S.detailEl);
        S.renderDetail();
      },
    },
    {
      title: '钱压在底下，人聚在上面',
      body: `<p>琥珀色的条是投入：芯片工厂、数据中心、电力、训练费，几乎全压在最底下几层，只有少数公司做得起。</p>
             <p>粉色的条是在这一层做事的人：越往上越多。绝大多数产品，都站在下面几层的肩膀上。（条的长短是示意，不是统计数字。）</p>`,
      key: '底层决定能力的上限；上层决定有多少人用得上。',
    },
    {
      title: '你在这张图里的位置',
      body: `<p>在一台 MacBook Pro M5 上，九层里你能亲手碰到八层：芯片是 M5，框架用 ${Lab.term('mlx')}，数据是你自己的，模型从零训练，或者拿开源小模型做 ${Lab.term('lora')} 微调。</p>
             <p>唯一跳过的是集群：一台电脑就够了。</p>`,
      key: '下一章，把这条亮起来的路线真正走一遍。',
      ui(el) {
        const m = Lab.byId['mac-train'];
        if (m) Lab.ui.button(Lab.ui.row(el), { label: `开始：第 ${macN()} 章 ${m.title} →`, primary: true, onClick: () => { location.hash = '#/c/mac-train'; } });
      },
    },
  ],

  setup(api) {
    const { ctx } = api, C = Lab.C, g = Lab.g;
    const S = {
      sel: 4, hover: -1, reveal: 0, jt: 0,
      dnar: 0, dbars: 0, dmac: 0, djour: 0, dexp: 0,
      dh: LAYERS.map(() => 1), dim: LAYERS.map(() => 1), lit: LAYERS.map(() => 0),
    };
    let rects = [];

    S.renderDetail = () => {
      if (!S.detailEl) return;
      const L = LAYERS[S.sel];
      S.detailEl.style.borderColor = Lab.rgba(L.col, .35);
      S.detailEl.innerHTML = `<div class="am-h"><b style="color:${L.col}">${L.name}</b><i>${L.en}</i></div>
        <p>${L.items.join(' · ')}</p>
        <div class="am-links"><small>本站</small>${L.chs.map(chLink).join('')}</div>`;
    };
    S.select = i => { S.sel = i; S.chips && S.chips.set(i); S.renderDetail(); };

    // ---------- layout ----------
    const layout = () => {
      const A = api.area, mob = api.mobile;
      const top = A.y + (mob ? 14 : 40);
      let bot = A.y + A.h - (mob ? 6 : 14);
      if (mob && S.dbot) bot = Math.max(top + 250, S.dbot);
      const fullW = mob ? A.w : Math.min(A.w, 780);
      const narW = mob ? A.w * .5 : Math.min(A.w * .5, 460);
      const sw = Lab.lerp(fullW, narW, S.dnar);
      const sx = A.x + (A.w - fullW) / 2 * (1 - S.dnar);
      const gap = mob ? 4 : 7, avail = bot - top - gap * (N - 1);
      const sum = S.dh.reduce((a, b) => a + b, 0);
      let y = bot; const out = [];
      for (let i = 0; i < N; i++) {
        const h = avail * S.dh[i] / sum, taper = .84 + .16 * (1 - i / (N - 1));
        const w = sw * taper, x = sx + (sw - w) / 2;
        out.push({ x, y: y - h, w, h, cy: y - h / 2 }); y -= h + gap;
      }
      const colX = sx + sw + (mob ? 10 : 34);
      return { out, top, bot, sx, sw, colX, colW: A.x + A.w - colX, mob };
    };

    const fit = (s, maxW) => {
      if (ctx.measureText(s).width <= maxW) return s;
      let t = s; while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
      return t + '…';
    };

    // ---------- pointer: pick a layer ----------
    const local = e => { const r = api.el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const hitLayer = e => {
      const [x, y] = local(e);
      for (let i = 0; i < rects.length; i++) { const r = rects[i]; if (x >= r.x && x <= r.x + r.w && y >= r.y - 3 && y <= r.y + r.h + 3) return i; }
      return -1;
    };
    const down = e => { if (api.step !== 2) return; const i = hitLayer(e); if (i >= 0) S.select(i); };
    const move = e => { const i = api.step === 2 ? hitLayer(e) : -1; S.hover = i; api.el.style.cursor = i >= 0 ? 'pointer' : ''; };
    const leave = () => { S.hover = -1; api.el.style.cursor = ''; };
    api.el.addEventListener('pointerdown', down); api.el.addEventListener('pointermove', move); api.el.addEventListener('pointerleave', leave);
    S.destroy = () => { api.el.removeEventListener('pointerdown', down); api.el.removeEventListener('pointermove', move); api.el.removeEventListener('pointerleave', leave); api.el.style.cursor = ''; };

    S.step = (i, prev) => {
      if (i === 0 && prev !== 0) S.reveal = 0;
      if (i === 1 && prev !== 1) S.jt = 0;
      api.cap.textContent = ['九层 · 从下往上', '一次请求 · 下行与回传', '点任意一层', '示意 · 非精确数据', `MacBook Pro M5 · 第 ${macN()} 章`][i] || '';
    };

    // ---------- journey timeline ----------
    const HOP = .5, DOWN = HOP * (PATH.length - 1), FLASH = .45, TOK_GAP = .34, TOK_T = 1.15;
    const UP_END = DOWN + FLASH + TOK_GAP * (ANSWER.length - 1) + TOK_T, LOOP = UP_END + 2.2;

    const scrolly = api.el.closest('.scrolly');
    S.frame = (dt, t) => {
      const st = api.step, mob = api.mobile;
      if (mob) {
        const c = scrolly && scrolly.querySelector('.step.active .card');
        const target = Math.min(api.area.y + api.area.h, c ? c.getBoundingClientRect().top - 14 : 1e9); // the stack yields to the rising card
        S.dbot = S.dbot ? Lab.damp(S.dbot, target, 8, dt) : target;
      } else S.dbot = 0;
      S.reveal += dt;
      if (st === 1) S.jt = (S.jt + dt) % LOOP;
      S.dnar = Lab.damp(S.dnar, st === 1 || st === 3 || st === 4 ? 1 : 0, 6, dt);
      S.djour = Lab.damp(S.djour, st === 1 ? 1 : 0, 6, dt);
      S.dbars = Lab.damp(S.dbars, st === 3 ? 1 : 0, 5, dt);
      S.dmac = Lab.damp(S.dmac, st === 4 ? 1 : 0, 5, dt);
      S.dexp = Lab.damp(S.dexp, st === 2 ? 1 : 0, 7, dt);
      for (let i = 0; i < N; i++) {
        S.dh[i] = Lab.damp(S.dh[i], st === 2 && i === S.sel ? (mob ? 2.3 : 2.7) : 1, 8, dt);
        let dim = 1;
        if (st === 1 && (i === 3 || i === 5)) dim = .32;
        if (st === 4 && i === 1) dim = .28;
        if (st === 2 && i !== S.sel) dim = i === S.hover ? .95 : .62;
        S.dim[i] = Lab.damp(S.dim[i], dim, 6, dt);
        S.lit[i] = Lab.damp(S.lit[i], 0, 3.2, dt);
      }
      const Lo = layout(); rects = Lo.out;
      const { out, sx, sw, colX, colW } = Lo;

      // ambient: warm heat under the silicon, faint data streams rising through the stack
      const b0 = out[0];
      g.glow(ctx, sx + sw / 2, b0.y + b0.h, sw * .55, '#f4b86f', .1);
      g.glow(ctx, sx + sw / 2, out[N - 1].y, sw * .45, '#ff8fa3', .06);
      for (let s = 0; s < 7; s++) {
        const x = sx + sw * (.12 + s * .126), ph = (((t * (.05 + s * .007) + s * .37) % 1) + 1) % 1;
        const yTop = out[N - 1].y, yBot = b0.y + b0.h, y = yBot - (yBot - yTop) * ph;
        g.line(ctx, x, yTop, x, yBot, 'rgba(255,255,255,.025)', 1);
        g.glow(ctx, x, y, 10, LAYERS[Math.min(N - 1, Math.floor(ph * N))].col, .22);
      }

      // ---------- slabs ----------
      for (let i = 0; i < N; i++) {
        const L = LAYERS[i], r = out[i];
        const ap = Lab.ease.out(Lab.clamp((S.reveal - i * .13) / .6, 0, 1));
        if (ap <= 0) continue;
        const yo = (1 - ap) * 18, a = ap * S.dim[i], lit = S.lit[i];
        ctx.save(); ctx.globalAlpha = a; ctx.translate(0, yo);
        if (lit > .02) g.glow(ctx, r.x + r.w * .5, r.cy, r.w * .45, L.col, .18 * lit);
        const grd = ctx.createLinearGradient(r.x, 0, r.x + r.w, 0);
        grd.addColorStop(0, Lab.rgba(L.col, .2 + lit * .25)); grd.addColorStop(.5, Lab.rgba(L.col, .06 + lit * .1)); grd.addColorStop(1, 'rgba(14,15,24,.55)');
        g.rrect(ctx, r.x, r.y, r.w, r.h, Math.min(12, r.h / 2.4)); ctx.fillStyle = 'rgba(10,11,19,.7)'; ctx.fill(); ctx.fillStyle = grd; ctx.fill();
        const sel = st === 2 && i === S.sel;
        ctx.strokeStyle = Lab.rgba(L.col, sel ? .85 : .28 + lit * .5); ctx.lineWidth = sel ? 1.4 : 1; ctx.stroke();
        // left accent
        g.rrect(ctx, r.x + 6, r.y + r.h * .22, 2.5, r.h * .56, 1.2); ctx.fillStyle = L.col; ctx.fill();

        // text
        const pad = mob ? 14 : 20, nameSize = mob ? 12.5 : 15;
        const single = r.h < (mob ? 50 : 66) || S.dexp * (sel ? 1 : 0) < .35;
        const ny = single ? r.cy : r.y + (mob ? 15 : 20);
        g.text(ctx, L.name, r.x + pad, ny, { size: nameSize, font: 'sc', weight: 500, color: C.fg });
        g.font(ctx, nameSize, 'sc', 500); const nw = ctx.measureText(L.name).width;
        const roomy = r.w > (mob ? 999 : 360);
        if (roomy) g.text(ctx, L.en, r.x + pad + nw + 10, ny + 1, { size: 10.5, font: 'mono', color: C.fg3 });
        // note (full-width mode)
        const noteA = (1 - S.dnar) * (1 - (sel ? S.dexp : 0));
        if (noteA > .02 && !mob) {
          g.font(ctx, 12.5, 'sans');
          const avail = r.w - pad * 2 - nw - (roomy ? 90 : 20);
          if (avail > 60) g.text(ctx, fit(L.note, avail), r.x + r.w - pad, r.cy, { size: 12.5, color: C.fg2, align: 'right', alpha: noteA * a });
        } else if (noteA > .02 && mob && S.dnar < .5) {
          g.font(ctx, 10.5, 'sans');
          const avail = r.w - pad * 2 - nw - 12;
          if (avail > 50 && r.h > 26) g.text(ctx, fit(L.note, avail), r.x + r.w - pad + 4, r.cy, { size: 10.5, color: C.fg3, align: 'right', alpha: noteA * a });
        }
        // expanded: item pills
        if (sel && S.dexp > .35 && !single) {
          ctx.globalAlpha = a * Lab.clamp((S.dexp - .35) / .5, 0, 1);
          const fs = mob ? 10.5 : 12, ph = mob ? 19 : 24, gx = mob ? 5 : 7;
          let px = r.x + pad, py = ny + (mob ? 15 : 22);
          g.font(ctx, fs, 'sans');
          for (const it of L.items) {
            const w = ctx.measureText(it).width + (mob ? 14 : 20);
            if (px + w > r.x + r.w - pad) { px = r.x + pad; py += ph + 5; }
            if (py + ph > r.y + r.h - 4) break;
            g.rrect(ctx, px, py, w, ph, ph / 2); ctx.fillStyle = Lab.rgba(L.col, .1); ctx.fill(); ctx.strokeStyle = Lab.rgba(L.col, .4); ctx.lineWidth = 1; ctx.stroke();
            g.text(ctx, it, px + w / 2, py + ph / 2 + .5, { size: fs, align: 'center', color: C.fg });
            px += w + gx;
          }
          if (!mob && py + ph + 30 < r.y + r.h) g.text(ctx, fit(L.note, r.w - pad * 2), r.x + pad, r.y + r.h - 18, { size: 12.5, color: C.fg2 });
        }
        ctx.restore();
      }

      // ---------- step 2: a request's round trip ----------
      if (S.djour * S.dnar > .02 && colW > 60) {
        const ja = S.djour * S.dnar * S.dnar, wx = sx + sw / 2 + sw * .84 / 2 - (mob ? 16 : 30), T = S.jt;
        const cyOf = i => out[i].cy;
        const yTop = cyOf(8), yBot = cyOf(0);
        ctx.save(); ctx.globalAlpha = ja;
        g.line(ctx, wx, yTop, wx, yBot, 'rgba(255,255,255,.14)', 1, [2, 4]);
        // down pulse
        if (T < DOWN) {
          const k = Math.min(PATH.length - 2, Math.floor(T / HOP)), u = Lab.ease.inOut((T - k * HOP) / HOP);
          const y = Lab.lerp(cyOf(PATH[k]), cyOf(PATH[k + 1]), u);
          for (let q = 0; q < N; q++) if (Math.abs(y - out[q].cy) < out[q].h / 2 && q !== 3 && q !== 5) S.lit[q] = Math.max(S.lit[q], 1);
          for (let tr = 0; tr < 8; tr++) g.circle(ctx, wx, y - tr * 5, 3.2 - tr * .3, Lab.rgba(api.A, .5 - tr * .06));
          g.glow(ctx, wx, y, 26, api.A, .55); g.circle(ctx, wx, y, 4, '#fff');
        } else if (T < DOWN + FLASH) {
          const u = (T - DOWN) / FLASH; S.lit[0] = 1;
          g.glow(ctx, wx, yBot, 30 + u * 60, '#ffffff', .5 * (1 - u));
          g.circle(ctx, wx, yBot, 8 + u * 26, null, Lab.rgba(api.A, 1 - u), 1.5);
        }
        // tokens rising
        let shown = 0;
        ANSWER.forEach((tk, j) => {
          const t0 = DOWN + FLASH + j * TOK_GAP, u = (T - t0) / TOK_T;
          if (u < 0) return;
          if (u >= 1) { shown = j + 1; return; }
          const y = Lab.lerp(yBot, yTop, Lab.ease.inOut(u));
          for (let q = 0; q < N; q++) if (Math.abs(y - out[q].cy) < out[q].h / 2 && q !== 3 && q !== 5) S.lit[q] = Math.max(S.lit[q], .7);
          g.font(ctx, mob ? 11 : 12.5, 'sc', 500);
          const w = ctx.measureText(tk).width + 12, h = mob ? 18 : 21;
          g.rrect(ctx, wx - w / 2, y - h / 2, w, h, 6); ctx.fillStyle = 'rgba(12,13,22,.92)'; ctx.fill(); ctx.strokeStyle = api.A2; ctx.lineWidth = 1; ctx.stroke();
          g.text(ctx, tk, wx, y + .5, { size: mob ? 11 : 12.5, font: 'sc', weight: 500, align: 'center', color: C.fg });
        });
        // answer accumulating above the stack
        const qy = out[8].y - (mob ? 12 : 18);
        const ph = T < DOWN ? 0 : T < DOWN + FLASH ? 1 : shown < ANSWER.length ? 2 : 3;
        const phase = (mob ? ['↓ 下行', '· 计算', '↑ 回传', '✓ 完成'] : ['↓ 请求下行', '· GPU 计算', '↑ token 逐个回传', '✓ 完成'])[ph];
        g.text(ctx, phase, sx + sw * .08 + 6, qy, { size: mob ? 10.5 : 12, font: 'mono', color: api.A });
        if (shown) {
          const ans = 'AI：' + ANSWER.slice(0, shown).join('');
          if (mob) g.text(ctx, ans, colX, qy, { size: 11.5, font: 'sc', color: C.fg });
          else g.text(ctx, ans, wx, qy, { size: 13, font: 'sc', color: C.fg, align: 'right' });
        }
        // right column: what happens at each layer
        for (let i = 0; i < N; i++) {
          const skip = i === 3 || i === 5, s = JOURNEY[i][mob ? 1 : 0];
          g.font(ctx, mob ? 10.5 : 12.5, 'sans');
          const a2 = (skip ? .4 : .55 + S.lit[i] * .45) * ja;
          g.text(ctx, fit(s, colW - 6), colX, out[i].cy, { size: mob ? 10.5 : 12.5, color: skip ? C.fg3 : C.fg, alpha: a2 });
          if (!skip) g.circle(ctx, colX - (mob ? 6 : 14), out[i].cy, 2.2, Lab.rgba(LAYERS[i].col, .5 + S.lit[i] * .5));
        }
        ctx.restore();
      }

      // ---------- step 4: cost vs people (示意) ----------
      if (S.dbars * S.dnar > .02 && colW > 60) {
        const ba = S.dbars * S.dnar * S.dnar, half = (colW - (mob ? 8 : 20)) / 2, x1 = colX, x2 = colX + half + (mob ? 8 : 20);
        ctx.save(); ctx.globalAlpha = ba;
        const hy = Lo.top - (mob ? 12 : 20);
        g.text(ctx, mob ? '投入' : '投入 · 芯片、电力、资金', x1, hy, { size: mob ? 10.5 : 12, color: C.amber });
        g.text(ctx, mob ? '做事的人' : '在这一层做事的人', x2, hy, { size: mob ? 10.5 : 12, color: C.rose });
        for (let i = 0; i < N; i++) {
          const r = out[i], bh = Math.min(r.h * .42, mob ? 9 : 13), grow = Lab.ease.out(Lab.clamp(ba * 1.2 - i * .02, 0, 1));
          [[x1, COST[i], C.amber], [x2, PEOPLE[i], C.rose]].forEach(([x, v, col]) => {
            g.rrect(ctx, x, r.cy - bh / 2, half, bh, bh / 2); ctx.fillStyle = 'rgba(255,255,255,.04)'; ctx.fill();
            const w = Math.max(bh, half * v * grow);
            const lg = ctx.createLinearGradient(x, 0, x + w, 0); lg.addColorStop(0, Lab.rgba(col, .35)); lg.addColorStop(1, col);
            g.rrect(ctx, x, r.cy - bh / 2, w, bh, bh / 2); ctx.fillStyle = lg; ctx.fill();
            if (v > .6) g.glow(ctx, x + w, r.cy, 18, col, .35);
          });
        }
        ctx.restore();
      }

      // ---------- step 5: your route on the M5 ----------
      if (S.dmac * S.dnar > .02 && colW > 60) {
        const ma = S.dmac * S.dnar * S.dnar, mx = colX - (mob ? 4 : 10);
        ctx.save(); ctx.globalAlpha = ma;
        const pts = out.map((r, i) => [mx, r.cy, i]).filter(p => p[2] !== 1);
        // glowing route
        ctx.beginPath(); pts.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
        ctx.strokeStyle = Lab.rgba(api.A, .25); ctx.lineWidth = 6; ctx.stroke();
        ctx.setLineDash([3, 7]); ctx.lineDashOffset = -t * 18;
        ctx.strokeStyle = api.A; ctx.lineWidth = 1.6; ctx.stroke(); ctx.setLineDash([]);
        // skipped cluster: a gentle bypass mark
        g.line(ctx, mx - 5, out[1].cy - 5, mx + 5, out[1].cy + 5, C.fg3, 1.2);
        g.line(ctx, mx - 5, out[1].cy + 5, mx + 5, out[1].cy - 5, C.fg3, 1.2);
        for (let i = 0; i < N; i++) {
          const r = out[i], on = i !== 1, s = MAC[i][mob ? 1 : 0];
          if (on) { g.glow(ctx, mx, r.cy, 14, LAYERS[i].col, .45); g.circle(ctx, mx, r.cy, 3.6, '#fff'); }
          g.font(ctx, mob ? 10.5 : 12.5, 'sans');
          g.text(ctx, fit(s, colW - (mob ? 12 : 22)), mx + (mob ? 9 : 16), r.cy, { size: mob ? 10.5 : 12.5, color: on ? C.fg : C.fg3 });
        }
        // a traveller climbing the route
        const u = (t * .16) % 1, segF = u * (pts.length - 1), k = Math.floor(segF), f = segF - k;
        const [ax, ay] = pts[k], [, by] = pts[Math.min(pts.length - 1, k + 1)];
        g.glow(ctx, ax, Lab.lerp(ay, by, f), 20, api.A, .7);
        ctx.restore();
      }
    };
    return S;
  },
});
})();
