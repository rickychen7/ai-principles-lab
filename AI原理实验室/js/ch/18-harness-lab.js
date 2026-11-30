/* 18 · 应用 · 解剖 Harness — three skeletons, call budgets, skill loading, local vs cloud on an M5 */
(() => {
const L = Lab, C = Lab.C;

if (!document.getElementById('css-ch18')) {
  const st = document.createElement('style'); st.id = 'css-ch18';
  st.textContent = `
  .hl-note{font-size:12.5px;color:var(--fg3);line-height:1.6}
  .hl-hide{display:none!important}
  .hl-others{display:flex;flex-wrap:wrap;gap:6px;font-size:12px;color:var(--fg3)}
  .hl-others span{padding:3px 9px;border-radius:999px;border:1px solid var(--hair2);background:rgba(255,255,255,.03)}
  .hl-others b{color:var(--fg2);font-weight:500}
  `;
  document.head.appendChild(st);
}

const nk = id => L.byId[id] ? L.byId[id].n : '';
const add = {};
if (!L.glossary.heartbeat) add.heartbeat = { name: '心跳 Heartbeat', def: '定时叫醒智能体跑一轮（OpenClaw 默认每 30 分钟），让它没人说话时也能主动检查、提醒、干活。代价是每天固定几十次模型调用。', ch: 'harness-lab' };
if (!L.glossary.promptcache) add.promptcache = { name: '提示缓存', def: '上下文开头不变的部分（系统提示、工具定义、旧对话）被服务器缓存起来，下一轮直接复用：更便宜，首字也更快。', ch: 'harness-lab' };
if (!L.glossary.progressive) add.progressive = { name: '渐进加载', def: 'Skill 的加载方式：平时只放一行简介；任务对上了才读正文；附带文件和脚本用到时才读或执行。', ch: 'harness-lab' };
L.defineTerms(add);

/* ---------------- step 1: three skeletons ---------------- */
const ARCH = {
  cc: {
    name: 'Claude Code', trait: '会话型：你发起一个任务，看着它做完', traitS: '会话型：发起任务，看它做完',
    nodes: [
      { x: .08, y: .5, w: .13, t: '你', s: '终端 / IDE', col: '#ffffff' },
      { x: .38, y: .5, w: .2, t: '主循环', s: '一个主智能体', col: '#c6f36f', big: 1 },
      { x: .38, y: .13, w: .2, t: '模型', s: 'Claude · 云端', col: '#6fe3f0' },
      { x: .7, y: .28, w: .25, t: '内置工具 ×十几个', ts: '内置工具', s: '读改文件 · Bash · 搜索 · 网页', ss: '读改 · Bash · 搜索', col: '#f4b86f' },
      { x: .7, y: .58, w: .2, t: 'Task 子智能体', ts: '子智能体', s: '各自全新的上下文', ss: '新上下文', col: '#b79bff' },
      { x: .93, y: .58, w: .1, t: '子', s: '', col: '#b79bff', tiny: 1 },
      { x: .38, y: .87, w: .22, t: 'CLAUDE.md · 压缩', ts: 'CLAUDE.md', s: '项目记忆 · 自动瘦身', ss: '记忆 · 压缩', col: '#8ff0b8' },
      { x: .72, y: .87, w: .3, t: 'MCP · Skills · Hooks', ts: 'MCP · Skills', s: '权限模式 · 插件', ss: 'Hooks · 权限', col: '#ff8fa3' },
    ],
    edges: [[0, 1], [1, 2], [1, 3], [1, 4], [4, 5], [1, 6], [1, 7]],
    paths: [[0, 1, 2, 1, 3, 1, 2, 1, 4, 5, 4, 1, 0]],
  },
  oc: {
    name: 'OpenClaw', trait: '常驻型：24 小时在线，没人说话也会被心跳叫醒', traitS: '常驻型：24 小时在线，心跳叫醒',
    nodes: [
      { x: .07, y: .5, w: .12, t: '你', s: '手机聊天', col: '#ffffff' },
      { x: .25, y: .5, w: .16, mx: .27, t: '聊天渠道', ts: '渠道', s: 'Telegram 等', ss: 'TG 等', col: '#8fb2ff' },
      { x: .47, mx: .5, y: .5, w: .2, t: 'Gateway', s: '常驻 · 会话 · 路由', ss: '常驻·路由', col: '#c6f36f', big: 1 },
      { x: .47, y: .13, w: .2, t: '心跳 ⏱', s: '默认每 30 分钟', col: '#ffd36e' },
      { x: .72, y: .5, w: .17, t: 'Pi 核心', s: '极简循环', col: '#c6f36f' },
      { x: .72, y: .13, w: .2, t: '模型', s: '任意：云端 / 本地', col: '#6fe3f0' },
      { x: .93, y: .5, w: .12, t: '4 个工具', ts: '4 工具', s: 'read·write·edit·bash', ss: 'r·w·e·bash', col: '#f4b86f' },
      { x: .6, y: .87, w: .3, t: '工作区 Markdown', ts: '工作区 .md', s: 'SOUL · AGENTS · USER · MEMORY', ss: 'SOUL · MEMORY…', col: '#8ff0b8' },
      { x: .9, y: .87, w: .17, t: 'Skills', s: 'ClawHub', col: '#ff8fa3' },
    ],
    edges: [[0, 1], [1, 2], [3, 2], [2, 4], [4, 5], [4, 6], [4, 7], [4, 8]],
    paths: [[3, 2, 4, 7, 4, 5, 4, 6, 4, 2, 1, 0], [0, 1, 2, 4, 5, 4, 8, 4, 2, 1, 0]],
  },
  mini: {
    name: '自己写一个最小的', trait: '最小可用：一切可控，适合把一个 Skill 做成产品', traitS: '最小可用：把一个 Skill 做成产品',
    nodes: [
      { x: .1, y: .5, w: .14, t: '你', s: '命令行 / 网页', col: '#ffffff' },
      { x: .44, y: .5, w: .24, t: 'while 循环', s: '≈ 150 行代码', col: '#c6f36f', big: 1 },
      { x: .44, y: .14, w: .22, t: '模型 API', s: '云端或本地端点', col: '#6fe3f0' },
      { x: .8, y: .36, w: .24, t: '3 个工具', s: '读文件 · 写文件 · 跑脚本', col: '#f4b86f' },
      { x: .8, y: .72, w: .2, t: 'SKILL.md', s: '你的业务流程', col: '#ff8fa3' },
    ],
    edges: [[0, 1], [1, 2], [1, 3], [1, 4]],
    paths: [[0, 1, 4, 1, 2, 1, 3, 1, 2, 1, 0]],
  },
};

/* ---------------- step 3: skills ---------------- */
const SKLIST = ['写周报', '整理发票', '产品图出图', '客服回复', '剪辑字幕', '做 PPT', '部署网站', '查快递', '合同比对', '读财报', '翻译校对', '海报排版', '数据清洗', '会议纪要', '邮件分类', '竞品监控', '报价单', '招聘筛选', '库存预警', '小红书文案'];
const SK_HIT = 2;

/* ---------------- step 4/5: local models (4-bit, 示意) ---------------- */
// w: weights GB, kv: KB per token (fp16 KV), act: GB read per generated token, pp: prefill tok/s on M5 (示意)
const MODELS = [
  { k: 'q8', n: 'Qwen3-8B', s: '8B 稠密', w: 5, kv: 144, act: 4.6, pp: 700 },
  { k: 'oss', n: 'gpt-oss-20b', s: '21B MoE · 激活 3.6B', w: 13, kv: 48, act: 2.0, pp: 800 },
  { k: 'q30', n: 'Qwen3-30B-A3B', s: '30B MoE · 激活 3B', w: 17, kv: 96, act: 1.85, pp: 600 },
  { k: 'q70', n: '70B 稠密', s: '比如 Llama-3-70B', w: 40, kv: 320, act: 40, pp: 90 },
];
const MACH = { m5: { n: 'M5 · 32GB', ram: 32 }, m16: { n: '16GB Mac', ram: 16 }, m8: { n: '8GB Mac', ram: 8 } };

/* ---------------- step 6: routes ---------------- */
const TASKS = [
  { k: 'code', n: '长链路编程' }, { k: 'pa', n: '24 小时个人助理' }, { k: 'biz', n: '固定流程的业务' }, { k: 'priv', n: '隐私数据离线处理' },
];
const MK = ['m5', 'm16', 'm8'];
// v: verdict of the recommended setup; lv: verdict of a fully-local setup. 2 = 流畅, 1 = 能用但慢, 0 = 不建议
const REC = {
  code: {
    m5: { v: 2, lv: 1, h: 'Claude Code / Codex', m: '云端强模型', sk: '把团队约定写进 CLAUDE.md 和几个 Skill', note: '本地 30B-A3B 能做小改动；几十轮的长任务容易迷路。' },
    m16: { v: 2, lv: 0, h: 'Claude Code / Codex', m: '云端强模型', sk: '同上', note: 'Harness 很轻，16GB 跑得飞快；本地模型撑不起长链路。' },
    m8: { v: 2, lv: 0, h: 'Claude Code / Codex', m: '云端强模型', sk: '同上', note: '脑子在云端，8GB 也够用。' },
  },
  pa: {
    m5: { v: 2, lv: 1, h: 'OpenClaw', m: '云端模型；简单的心跳检查可交给本地小模型', sk: '把常用操作写成自己的 Skill，别装来路不明的', note: '要 24 小时在线：笔记本会合盖睡眠，常驻最好放一台闲置 Mac 或云主机。' },
    m16: { v: 2, lv: 1, h: 'OpenClaw', m: '云端模型', sk: '同上', note: '本地 8B 只适合提醒、查日程这种短任务。' },
    m8: { v: 2, lv: 0, h: 'OpenClaw', m: '云端模型', sk: '同上', note: '8GB 只跑 Gateway 没问题，模型放云端。' },
  },
  biz: {
    m5: { v: 2, lv: 2, h: '现成 Harness 或自己写的最小循环', m: '云端；流程固定时本地 gpt-oss-20b 也够', sk: '核心资产：SKILL.md + 脚本，打包就是产品', note: '链路短、步骤固定，最适合本地化和打包出售。' },
    m16: { v: 2, lv: 1, h: '现成 Harness 或最小循环', m: '云端为主', sk: '同上', note: '本地 8B 能跑固定步骤，复杂判断交给云端。' },
    m8: { v: 2, lv: 0, h: '现成 Harness 或最小循环', m: '云端', sk: '同上：重活交给脚本，模型只做判断', note: '脚本做得越多，对模型的要求越低。' },
  },
  priv: {
    m5: { v: 2, lv: 2, h: '最小循环，或 OpenClaw 指向本地端点', m: '本地 Qwen3-30B-A3B / gpt-oss-20b', sk: '数据不出电脑；Skill 照常用', note: '32GB 是本地智能体的舒适区：MoE 模型又快又装得下。' },
    m16: { v: 1, lv: 1, h: '最小循环 + 本地端点', m: '本地 8B 级', sk: '步骤拆细，让脚本多干活', note: '能用，但慢，复杂推理要人兜底。' },
    m8: { v: 0, lv: 0, h: '—', m: '本地模型装不下像样的', sk: '只能让脚本做绝大部分', note: '真要离线，建议换内存更大的机器。' },
  },
};
const VCOL = ['#ff8fa3', '#ffd36e', '#8ff0b8'], VTXT = ['✕ 不建议', '△ 能用但慢', '✓ 流畅'];

const fit = (ctx, s, maxW) => { if (ctx.measureText(s).width <= maxW) return s; let t = s; while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1); return t + '…'; };
const wrap = (ctx, s, maxW) => { const out = []; let cur = ''; for (const ch of s) { if (ctx.measureText(cur + ch).width > maxW && cur) { out.push(cur); cur = ch; } else cur += ch; } if (cur) out.push(cur); return out; };
const kfmt = v => v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(v >= 1e5 ? 0 : 1) + 'k' : String(Math.round(v));
const sfmt = s => s >= 90 ? (s / 60).toFixed(1) + ' 分钟' : s.toFixed(s < 10 ? 1 : 0) + ' 秒';

L.chapter('harness-lab', {
  learn: ['三副骨架', '调用次数与缓存', 'Skill 的渐进加载', '本地还是云端', '给小团队的路线'],
  takeaway: '对个人和小工作室，杠杆最大的组合是：云端强模型 + 现成的 Harness + 你自己打包的 Skill。M5 上的本地模型，留给隐私、离线和短链路的活。',
  steps: [
    {
      title: '三副骨架',
      body: `<p>同样叫 ${L.term('agent', '智能体')}，骨架完全不同。切换看看：消息从哪进来、在哪里转圈、碰到哪些零件。</p>
             <p>Claude Code 是一个工具很全的主循环；OpenClaw 外面多了一个常驻的 Gateway 和${L.term('heartbeat', '心跳')}；你自己写的，可以小到一百多行。</p>`,
      key: '模型都是“大脑”；真正的差别在外壳：什么时候被叫醒、手上有几样工具、记忆放在哪。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 'cc', label: 'Claude Code' }, { value: 'oc', label: 'OpenClaw' }, { value: 'mini', label: '最小自制' }], value: S.arch, onChange: v => S.setArch(v) });
        const o = Lab.h('div', 'hl-others', '<span><b>Codex CLI</b> · OpenAI 的编程智能体</span><span><b>OpenCode</b> · 开源、多模型</span><span><b>Pi</b> · 极简内核</span>'); el.appendChild(o);
        S.codeBox = Lab.ui.code(el, `while True:
    reply = model(context, tools=TOOLS)   # 调一次模型
    if not reply.tool_calls: break        # 没要工具 → 完成
    for call in reply.tool_calls:
        result = run(call)                # 读文件 / 跑脚本
        context.append(result)            # 结果塞回上下文`);
        S.codeBox.classList.toggle('hl-hide', S.arch !== 'mini');
      },
    },
    {
      title: '一次任务，要调用几次模型',
      body: `<p>模型不记得上一轮。每调用一次，Harness 都要把<b>整段上下文</b>重新发一遍：系统提示和工具定义就有一万多 token，后面跟着越来越长的历史。</p>
             <p>${L.term('promptcache', '提示缓存')}让重复的开头只算一小部分钱，也算得更快。</p>`,
      key: '花费 ≈ 调用次数 × 每次的上下文长度。缓存打掉的，正是那段一直重复的开头。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 'bug', label: '修一个 bug' }, { value: 'day', label: '个人助理的一天' }], value: S.scene, onChange: v => { S.scene = v; S.sBug.el.classList.toggle('hl-hide', v !== 'bug'); S.sDay.el.classList.toggle('hl-hide', v !== 'day'); } });
        S.sBug = Lab.ui.slider(el, { label: '轮数（每轮一次模型调用）', min: 1, max: 40, step: 1, value: S.turns, fmt: v => `${v} 轮`, onInput: v => { S.turns = v; } });
        S.sDay = Lab.ui.slider(el, { label: '今天你发了几条消息', min: 0, max: 30, step: 1, value: S.msgs, fmt: v => `${v} 条`, onInput: v => { S.msgs = v; } });
        S.sDay.el.classList.add('hl-hide');
        Lab.ui.seg(el, { options: [{ value: 1, label: '提示缓存：开' }, { value: 0, label: '关' }], value: S.cache, onChange: v => { S.cache = v; } });
        S.cro = Lab.ui.readouts(el, [['calls', '模型调用'], ['tok', '输入 token 合计'], ['cost', '折算成全价']]);
      },
    },
    {
      title: 'Skill 是怎么被装进脑子的',
      body: `<p>一个 ${L.term('skill', 'Skill')} 就是一个文件夹：<code>SKILL.md</code> 写清楚“什么时候用、怎么做”，旁边放脚本和参考资料。</p>
             <p>它是${L.term('progressive', '渐进加载')}的：① 平时只露出简介；② 任务对上了才读正文；③ 资料用到才读，脚本直接<b>执行</b>，代码一个字都不进上下文。</p>`,
      key: '同一个文件夹，Claude Code、Codex、OpenClaw 都能用——对小团队，这是最便宜的产品形态。',
      ui(el, S) {
        Lab.ui.code(el, `---
name: product-shots
description: 为电商产品批量出主图和场景图。
  用户提到“出图”“主图”“产品图”时使用。
---
1. 读 products.csv，每行一个 SKU
2. 白底主图：运行 scripts/render.py
3. 场景图：按 references/style.md 的风格
4. 汇报成功张数和失败的 SKU`);
        const r = Lab.ui.row(el);
        Lab.ui.button(r, { label: '▶ 任务：30 个 SKU 出图', primary: true, onClick: () => { S.skHit = 1; S.skT = 0; } });
        Lab.ui.button(r, { label: '无关任务：写首诗', onClick: () => { S.skHit = 0; S.skT = 0; } });
      },
    },
    {
      title: '脑子在哪：云端还是本地',
      body: `<p>Harness 本身很轻：一个 Node 或 Python 进程，几百 MB，任何一台 Mac 都跑得动。重的是模型。</p>
             <p>模型放在云端，你的电脑只负责收发；放在本地，就要装得下<b>权重</b>，还要装下随上下文变长的 ${L.term('kvcache', 'KV Cache')}。显存怎么算见第 ${nk('compute')} 章。</p>`,
      key: '智能体的上下文动辄几万 token，KV Cache 常常比你想的大。',
      ui(el, S) {
        Lab.ui.seg(el, { options: Object.entries(MACH).map(([k, v]) => ({ value: k, label: v.n })), value: S.mach, onChange: v => { S.mach = v; } });
        Lab.ui.slider(el, { label: '上下文长度', min: 8, max: 64, step: 8, value: S.ctx, fmt: v => `${v}k token`, onInput: v => { S.ctx = v; } });
        el.appendChild(Lab.h('div', 'hl-note', '4-bit 量化、KV 用 fp16 的估算值，仅示意。'));
      },
    },
    {
      title: '本地跑智能体，慢在哪',
      body: `<p>每一轮先要把上下文读一遍（${L.term('prefill', 'prefill')}），再一个字一个字地写（decode）。智能体每轮只写几百字，却要读几万字——<b>慢在读</b>。</p>
             <p>写的速度 ≈ 内存带宽 ÷ 每个字要搬动的权重。MoE 只动一小部分专家，所以 30B-A3B 反而比 8B 写得快。</p>`,
      key: '本地能否流畅，看两件事：引擎会不会复用上一轮的 KV Cache，以及模型在长链路里会不会把工具调用写错。',
      real: '部分本地端点（比如 Ollama 的 Anthropic 兼容接口）目前不支持提示缓存，每轮都要从头 prefill；llama.cpp、LM Studio、MLX 的服务器会复用缓存，快很多。',
      ui(el, S) {
        Lab.ui.seg(el, { options: MODELS.slice(0, 3).map(m => ({ value: m.k, label: m.n.replace('Qwen3-', '') })), value: S.mdl, onChange: v => { S.mdl = v; } });
        Lab.ui.slider(el, { label: '上下文长度', min: 8, max: 64, step: 4, value: S.ctx2, fmt: v => `${v}k token`, onInput: v => { S.ctx2 = v; } });
        Lab.ui.seg(el, { options: [{ value: 1, label: '复用 KV Cache' }, { value: 0, label: '每轮从头读' }], value: S.reuse, onChange: v => { S.reuse = v; } });
      },
    },
    {
      title: '给个人和小工作室的路线',
      body: `<p>选一个你要做的事，再选一台机器。左边每格两个点：推荐方案能不能用好，以及“全部放本地”能不能用好。</p>
             <p>想让本地小模型专精某个 Skill，第 ${nk('mac-train')} 章教你在 M5 上微调它。</p>`,
      key: '底座模型交给大厂，Harness 用现成的，你的价值写进 Skill。',
      ui(el, S) {
        S.tChips = Lab.ui.chips(el, { options: TASKS.map(t => ({ value: t.k, label: t.n })), value: S.task, onChange: v => { S.task = v; } });
        S.mSeg = Lab.ui.seg(el, { options: MK.map(k => ({ value: k, label: MACH[k].n })), value: S.mach6, onChange: v => { S.mach6 = v; } });
      },
    },
  ],

  setup(api) {
    const { ctx } = api, g = L.g;
    const S = {
      arch: 'cc', prevArch: null, af: 1, pt: 0, pathI: 0, lit: {},
      scene: 'bug', turns: 18, msgs: 8, cache: 1, dmax: 60000,
      skHit: 1, skT: 0,
      mach: 'm5', ctx: 32, dUse: 22.4,
      mdl: 'q30', ctx2: 24, reuse: 1,
      task: 'biz', mach6: 'm5', cellT: 0,
    };
    S.setArch = v => { if (v === S.arch) return; S.prevArch = S.arch; S.arch = v; S.af = 0; S.pt = 0; S.pathI = 0; S.lit = {}; if (S.codeBox) S.codeBox.classList.toggle('hl-hide', v !== 'mini'); };
    S.step = i => { if (i === 2) { S.skT = 0; } if (i === 0) { S.pt = 0; } };

    const glass = (x, y, w, h, r, col, a, lit) => {
      g.rrect(ctx, x, y, w, h, r);
      ctx.fillStyle = `rgba(16,18,30,${.72 * a})`; ctx.fill();
      ctx.fillStyle = L.rgba(col, (.05 + lit * .14) * a); ctx.fill();
      ctx.strokeStyle = L.rgba(col, (.28 + lit * .6) * a); ctx.lineWidth = 1 + lit * .6; ctx.stroke();
    };

    /* ---------- step 1 ---------- */
    const archLayout = (key, A, mob) => {
      const top = A.y + (mob ? 40 : 54), bot = A.y + A.h - (mob ? 36 : 48), h = bot - top;
      const nh = mob ? 40 : 54;
      return ARCH[key].nodes.map(n => {
        const w = Math.max(n.tiny ? 30 : (mob ? 50 : 64), A.w * n.w * (mob ? 1.08 : 1)), cx = A.x + A.w * ((mob && n.mx) || n.x), cy = top + h * n.y;
        const ww = Math.min(w, A.w * .34);
        return { ...n, cx: L.clamp(cx, A.x + ww / 2, A.x + A.w - ww / 2), cy, w: ww, h: n.tiny ? nh * .7 : nh };
      });
    };
    const drawArch = (key, A, mob, alpha, t, dt) => {
      const def = ARCH[key], N = archLayout(key, A, mob);
      def.edges.forEach(([a, b]) => {
        const p = N[a], q = N[b];
        g.line(ctx, p.cx, p.cy, q.cx, q.cy, `rgba(255,255,255,${.12 * alpha})`, 1, [3, 5]);
      });
      // pulse
      const path = def.paths[S.pathI % def.paths.length];
      let pos = null;
      if (alpha > .5) {
        const seg = .62, k = Math.max(0, Math.floor(S.pt / seg));
        if (k >= path.length - 1) { S.pt = 0; S.pathI++; }
        else {
          const u = L.ease.inOut((S.pt % seg) / seg), a = N[path[k]], b = N[path[k + 1]];
          pos = [L.lerp(a.cx, b.cx, u), L.lerp(a.cy, b.cy, u)];
          S.lit[path[k + 1]] = Math.max(S.lit[path[k + 1]] || 0, u);
          g.line(ctx, a.cx, a.cy, b.cx, b.cy, L.rgba(b.col === '#ffffff' ? api.A : b.col, .55), 1.6);
        }
      }
      N.forEach((n, i) => {
        S.lit[i] = L.damp(S.lit[i] || 0, 0, 2.2, dt);
        const lit = S.lit[i] || 0;
        if (lit > .05) g.glow(ctx, n.cx, n.cy, n.w * .75, n.col, .22 * lit * alpha);
        glass(n.cx - n.w / 2, n.cy - n.h / 2, n.w, n.h, mob ? 10 : 13, n.col, alpha, lit + (n.big ? .25 : 0));
        g.font(ctx, n.tiny ? 11 : (mob ? 11.5 : 14), 'sans', 500);
        const tt = fit(ctx, (mob && n.ts) || n.t, n.w - 12);
        if (n.s && !n.tiny) {
          g.text(ctx, tt, n.cx, n.cy - (mob ? 7 : 9), { size: mob ? 11.5 : 14, weight: 500, color: C.fg, align: 'center', alpha });
          g.font(ctx, mob ? 9.5 : 11, 'sans');
          g.text(ctx, fit(ctx, (mob && n.ss) || n.s, n.w - 10), n.cx, n.cy + (mob ? 8 : 11), { size: mob ? 9.5 : 11, color: L.rgba(n.col === '#ffffff' ? '#eef0f7' : n.col, .8), align: 'center', alpha });
        } else g.text(ctx, tt, n.cx, n.cy, { size: n.tiny ? 11 : 14, weight: 500, color: C.fg, align: 'center', alpha });
      });
      if (pos) { g.glow(ctx, pos[0], pos[1], 22, '#ffffff', .5); g.circle(ctx, pos[0], pos[1], 3.6, '#fff'); }
      g.text(ctx, def.name, A.x + 2, A.y + 14, { size: mob ? 19 : 26, font: 'serif', color: C.fg, alpha });
      g.font(ctx, mob ? 11 : 13, 'sc');
      g.text(ctx, fit(ctx, mob ? def.traitS : def.trait, A.w - 4), A.x + 2, A.y + A.h - 12, { size: mob ? 11 : 13, font: 'sc', color: api.A, alpha });
    };

    /* ---------- step 2 ---------- */
    const calls = () => {
      const out = [];
      if (S.scene === 'bug') {
        for (let i = 0; i < S.turns; i++) { const ctxT = 12000 + 2600 * i; out.push({ c: ctxT, nw: i === 0 ? ctxT : 2600, x: i / 40, hb: 0 }); }
      } else {
        const rnd = L.rng(11); const times = Array.from({ length: S.msgs }, () => 7.5 + rnd() * 15.5).sort((a, b) => a - b);
        for (let h = 0; h < 48; h++) out.push({ c: 9500, nw: 9500, x: (h * .5 + .25) / 24, hb: 1 });
        let hist = 0;
        times.forEach(tm => { for (let k = 0; k < 3; k++) { const c = Math.min(60000, 9500 + hist); out.push({ c, nw: k === 0 ? Math.min(c, 9500 + 1500) : 1500, x: (tm + k * .08) / 24, hb: 0 }); hist += 1500; } });
      }
      return out;
    };

    /* ---------- frame ---------- */
    const onDown = e => {
      if (api.step !== 5 || !S.cells) return;
      const r = api.el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      const c = S.cells.find(([cx, cy, w, h]) => x > cx && x < cx + w && y > cy && y < cy + h);
      if (c) { S.task = c[4]; S.mach6 = c[5]; S.tChips && S.tChips.set(c[4]); S.mSeg && S.mSeg.set(c[5]); }
    };
    const onMove = e => {
      if (api.step !== 5 || !S.cells) { if (api.step === 5) api.el.style.cursor = ''; return; }
      const r = api.el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      api.el.style.cursor = S.cells.some(([cx, cy, w, h]) => x > cx && x < cx + w && y > cy && y < cy + h) ? 'pointer' : '';
    };
    api.el.addEventListener('pointerdown', onDown); api.el.addEventListener('pointermove', onMove);
    S.destroy = () => { api.el.removeEventListener('pointerdown', onDown); api.el.removeEventListener('pointermove', onMove); api.el.style.cursor = ''; };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile, step = api.step;

      if (step === 0) {
        S.af = Math.min(1, S.af + dt * 2.2); S.pt += dt;
        if (S.prevArch && S.af < 1) drawArch(S.prevArch, A, mob, 1 - L.ease.out(S.af), t, dt);
        drawArch(S.arch, A, mob, L.ease.out(S.af), t, dt);
        api.cap.textContent = '白点 = 一条消息走过的路';
      }

      if (step === 1) {
        const cs = calls(), bug = S.scene === 'bug';
        const top = A.y + (mob ? 52 : 74), bot = A.y + A.h - (mob ? 30 : 40), x0 = A.x + (mob ? 34 : 46), x1 = A.x + A.w - 6, ch = bot - top;
        const mx = Math.max(20000, ...cs.map(c => c.c)) * 1.12; S.dmax = L.damp(S.dmax, mx, 5, dt);
        const Y = v => bot - v / S.dmax * ch;
        // grid
        const stepV = S.dmax > 80000 ? 40000 : 20000;
        for (let v = 0; v <= S.dmax; v += stepV) { g.line(ctx, x0, Y(v), x1, Y(v), 'rgba(255,255,255,.05)', 1); g.text(ctx, kfmt(v), x0 - 6, Y(v), { size: 10, font: 'mono', color: C.fg3, align: 'right' }); }
        g.line(ctx, x0, bot, x1, bot, 'rgba(255,255,255,.2)', 1);
        const bw = bug ? Math.min(22, (x1 - x0) / 40 * .7) : Math.max(2, (x1 - x0) / 48 * .34);
        let tot = 0, cached = 0, cost = 0;
        cs.forEach(c => {
          const x = x0 + (x1 - x0) * c.x + (bug ? (x1 - x0) / 80 : 0) - bw / 2;
          const nw = S.cache ? c.nw : c.c, hit = c.c - nw;
          tot += c.c; cached += hit; cost += nw + hit * .1;
          const colN = c.hb ? C.gold : api.A;
          // cached part (dim) then new part (bright)
          if (hit > 0) { g.rrect(ctx, x, Y(c.c), bw, Y(nw) - Y(c.c) + .5, 2); ctx.fillStyle = L.rgba(api.A2, .38); ctx.fill(); }
          g.rrect(ctx, x, Y(nw), bw, bot - Y(nw), 2); ctx.fillStyle = L.rgba(colN, .85); ctx.fill();
        });
        if (!bug) [0, 6, 12, 18, 24].forEach(h => g.text(ctx, `${h}:00`, x0 + (x1 - x0) * h / 24, bot + 13, { size: 10, font: 'mono', color: C.fg3, align: 'center' }));
        else g.text(ctx, '第 1 轮 → 第 40 轮', x0, bot + 13, { size: 10.5, color: C.fg3 });
        g.text(ctx, bug ? '修一个 bug · 每轮的上下文长度' : '个人助理的一天 · 每次调用的上下文', A.x + 2, A.y + 12, { size: mob ? 14 : 17, font: 'sc', color: C.fg });
        // legend
        const ly = A.y + (mob ? 32 : 42); let lx = A.x + 2;
        const leg = (col, s) => { g.rrect(ctx, lx, ly - 5, 10, 10, 2); ctx.fillStyle = col; ctx.fill(); g.text(ctx, s, lx + 15, ly, { size: mob ? 10 : 11.5, color: C.fg3 }); g.font(ctx, mob ? 10 : 11.5); lx += 26 + ctx.measureText(s).width; };
        leg(L.rgba(api.A, .85), S.cache ? '新内容（全价）' : '全价');
        if (S.cache) leg(L.rgba(api.A2, .45), '命中缓存（约 1/10 价）');
        if (!bug) leg(L.rgba(C.gold, .85), '心跳');
        g.text(ctx, '示意 · 估算', x1, A.y + 12, { size: 10.5, color: C.fg3, align: 'right' });
        if (!bug) g.text(ctx, '心跳间隔常比缓存有效期长，所以心跳几乎每次全价', x1, top - 8, { size: mob ? 9.5 : 11, color: L.rgba(C.gold, .8), align: 'right' });
        if (S.cro) { S.cro.set('calls', `${cs.length} 次`); S.cro.set('tok', kfmt(tot)); S.cro.set('cost', `${kfmt(cost)}（${Math.round(cost / tot * 100)}%）`, S.cache ? 'good' : ''); }
        api.cap.textContent = '每根柱子 = 一次模型调用';
      }

      if (step === 2) {
        S.skT += dt;
        const ph = S.skT, hit = S.skHit;
        const pBody = hit ? L.clamp((ph - 1) / .8, 0, 1) : 0, pRef = hit ? L.clamp((ph - 2.2) / .7, 0, 1) : 0;
        const pRun = hit ? L.clamp((ph - 3.1) / 1.8, 0, 1) : 0, pRes = hit ? L.clamp((ph - 5) / .6, 0, 1) : 0;
        // context bar
        const bx = A.x, by = A.y + (mob ? 30 : 40), bwid = A.w, bh = mob ? 22 : 28, TOT = 40000;
        g.text(ctx, '上下文窗口', bx, A.y + 10, { size: mob ? 12 : 14, font: 'sc', color: C.fg });
        g.text(ctx, '示意 · 按 token 比例', bx + bwid, A.y + 10, { size: 10.5, color: C.fg3, align: 'right' });
        g.rrect(ctx, bx, by, bwid, bh, 8); ctx.fillStyle = 'rgba(255,255,255,.03)'; ctx.fill(); ctx.strokeStyle = C.hair; ctx.stroke();
        const segs = [['系统 + 工具 ≈ 12k', 12000, 'rgba(255,255,255,.14)'], ['① 20 个简介 ≈ 2k', 2000, L.rgba(api.A, .55)], ['② 正文 ≈ 1.5k', 1500 * pBody, L.rgba(C.rose, .8)], ['③ style.md ≈ 0.8k', 800 * pRef, L.rgba(C.amber, .8)], ['结果 ≈ 50', 400 * pRes, L.rgba(C.mint, .95)]];
        let cx = bx + 2; const lbl = [];
        segs.forEach(([s, v, col]) => { const w = (bwid - 4) * v / TOT; if (w < .5) return; g.rrect(ctx, cx, by + 2, w, bh - 4, 5); ctx.fillStyle = col; ctx.fill(); lbl.push([s, cx + w / 2, col]); cx += w + 1.5; });
        { // legend row (sequential, wraps on narrow screens)
          let lx = bx, ly = by + bh + 14; const fs = mob ? 9.5 : 11;
          lbl.forEach(([s2, , col]) => {
            g.font(ctx, fs); const w = ctx.measureText(s2).width + 22;
            if (lx + w > bx + bwid) { lx = bx; ly += 16; }
            g.rrect(ctx, lx, ly - 4, 8, 8, 2); ctx.fillStyle = col; ctx.fill();
            g.text(ctx, s2, lx + 12, ly, { size: fs, color: C.fg3 }); lx += w;
          });
          S.legY = ly;
        }
        const areaTop = Math.max(S.legY + (mob ? 22 : 34), by + bh + 40);
        // skill index (left)
        const listW = mob ? 0 : Math.min(250, A.w * .34);
        if (!mob) {
          g.text(ctx, '① 平时：只有一行简介', A.x, areaTop, { size: 12.5, color: C.fg2, font: 'sc' });
          const cols = 2, rowH = Math.min(34, (A.y + A.h - areaTop - 70) / 10), cw = (listW - 8) / cols;
          SKLIST.forEach((s, i) => {
            const c = i % cols, r = Math.floor(i / cols), x = A.x + c * (cw + 8), y = areaTop + 16 + r * rowH;
            const on = hit && i === SK_HIT && ph > .3, k = on ? L.clamp((ph - .3) * 3, 0, 1) : 0;
            glass(x, y, cw, rowH - 5, 7, on ? C.rose : '#ffffff', 1, k);
            g.text(ctx, s, x + 9, y + (rowH - 5) / 2, { size: 11.5, color: on ? C.fg : C.fg3 });
          });
        }
        // folder tree (right)
        const fx = A.x + listW + (mob ? 0 : 30), fw = A.x + A.w - fx, fy = areaTop;
        g.text(ctx, mob ? 'product-shots/' : '②③ 对上任务：才打开这个文件夹', fx, fy, { size: mob ? 12 : 12.5, color: C.fg2, font: mob ? 'mono' : 'sc' });
        const rows = [['product-shots/', 0, '', 1], ['SKILL.md', 1, '② 正文', pBody], ['references/style.md', 1, '③ 用到才读', pRef], ['scripts/render.py', 1, '③ 直接执行', pRun > 0 ? 1 : 0], ['assets/logo.png', 1, '', 0]];
        const rh = mob ? 20 : Math.min(34, Math.max(24, (A.y + A.h - areaTop - 180) / 6));
        rows.forEach(([n, ind, tag, k], i) => {
          if (mob && i === 0) return;
          const y = fy + 18 + (mob ? i - 1 : i) * rh, x = fx + ind * 18;
          if (k > 0) g.glow(ctx, x + 60, y, 70, i === 3 ? C.cyan : C.rose, .12 * k);
          g.text(ctx, (ind ? '└ ' : '') + n, x, y, { size: mob ? 11 : 12.5, font: 'mono', color: k > .1 ? C.fg : C.fg3 });
          if (tag) g.text(ctx, tag, fx + fw, y, { size: mob ? 10 : 11, color: k > .1 ? (i === 3 ? C.cyan : C.rose) : C.fg4, align: 'right' });
        });
        // sandbox running the script
        const sy = fy + 18 + (mob ? 4 : 5) * rh + 6, sh = mob ? 54 : 80, sw = fw;
        glass(fx, sy, sw, sh, 12, C.cyan, 1, pRun > 0 && pRun < 1 ? .6 : .1);
        g.text(ctx, '$ python scripts/render.py', fx + 12, sy + 16, { size: mob ? 10.5 : 12, font: 'mono', color: C.fg2 });
        const pw = sw - 24; g.rrect(ctx, fx + 12, sy + (mob ? 30 : 34), pw, 5, 2.5); ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fill();
        if (pRun > 0) { g.rrect(ctx, fx + 12, sy + (mob ? 30 : 34), pw * pRun, 5, 2.5); ctx.fillStyle = C.cyan; ctx.fill(); }
        g.text(ctx, pRun >= 1 ? '✓ 28 张 · ✕ 2 个 SKU 失败' : pRun > 0 ? `渲染中 ${Math.round(pRun * 30)} / 30` : (hit ? '等待中' : '没被打开'), fx + 12, sy + sh - (mob ? 12 : 16), { size: mob ? 10.5 : 12, font: 'mono', color: pRun >= 1 ? C.mint : C.fg3 });
        if (!mob) g.text(ctx, '400 行代码在沙箱里跑完，只有这一行结果回到上下文', fx + sw, sy + sh + 14, { size: 11, color: C.fg3, align: 'right' });
        // result flies into context
        if (pRes > 0 && pRes < 1) { const u = L.ease.inOut(pRes), x = L.lerp(fx + 60, cx - 4, u), y = L.lerp(sy + sh - 16, by + bh / 2, u); g.glow(ctx, x, y, 18, C.mint, .6); g.circle(ctx, x, y, 3.5, '#fff'); }
        if (!hit && ph > .4) g.text(ctx, '没对上任何 Skill：只花了 20 行简介的钱', A.x + A.w / 2, A.y + A.h - (mob ? 34 : 40), { size: mob ? 11.5 : 13, font: 'sc', color: C.gold, align: 'center' });
        // portability badges
        const yb = A.y + A.h - 12, names = ['Claude Code', 'Codex', 'OpenClaw'];
        g.font(ctx, mob ? 10 : 11.5); let bx2 = A.x;
        g.text(ctx, '同一个文件夹 →', bx2, yb, { size: mob ? 10 : 11.5, color: C.fg3 }); bx2 += ctx.measureText('同一个文件夹 →').width + 10;
        names.forEach(n => { g.font(ctx, mob ? 10 : 11.5); const w = ctx.measureText(n).width + 16; glass(bx2, yb - 10, w, 20, 10, api.A, 1, .2); g.text(ctx, n, bx2 + w / 2, yb, { size: mob ? 10 : 11.5, color: C.fg2, align: 'center' }); bx2 += w + 6; });
        api.cap.textContent = '渐进加载：用到才读，脚本只回结果';
      }

      if (step === 3) {
        const usable = MACH[S.mach].ram * .7; S.dUse = L.damp(S.dUse, usable, 6, dt);
        const top = A.y + (mob ? 56 : 92), nameW = mob ? 92 : 150, bx = A.x + nameW, bw = A.x + A.w - bx - (mob ? 30 : 64), MAXG = 64;
        const X = v => bx + bw * Math.min(v, MAXG) / MAXG;
        // harness pill
        glass(A.x, A.y, mob ? A.w : 360, mob ? 30 : 34, 10, api.A, 1, .3);
        g.text(ctx, mob ? 'Harness 进程 ≈ 0.3 GB：哪台 Mac 都行' : 'Harness 进程 ≈ 0.3 GB · 任何一台 Mac 都跑得动', A.x + 12, A.y + (mob ? 15 : 17), { size: mob ? 11 : 13, color: C.fg });
        // axis
        const rows = [{ n: '云端模型', s: '本地只占网络', w: 0, kv: 0, cloud: 1 }, ...MODELS];
        const rh = Math.min(mob ? 50 : 86, (A.y + A.h - top - 50) / rows.length);
        [0, 16, 32, 48, 64].forEach(v => { g.line(ctx, X(v), top - 6, X(v), top + rh * rows.length, 'rgba(255,255,255,.05)', 1); g.text(ctx, v + ' GB', X(v), top + rh * rows.length + 12, { size: 10, font: 'mono', color: C.fg3, align: 'center' }); });
        // usable line
        const ux = X(S.dUse);
        ctx.fillStyle = 'rgba(255,143,163,.05)'; ctx.fillRect(ux, top - 8, X(MAXG) - ux, rh * rows.length + 6);
        g.line(ctx, ux, top - 14, ux, top + rh * rows.length, C.rose, 1.4, [4, 4]);
        g.text(ctx, `${MACH[S.mach].n} 可用 ≈ ${usable.toFixed(1)} GB`, Math.min(ux, A.x + A.w - 4), top - 22, { size: mob ? 10.5 : 12, color: C.rose, align: ux > A.x + A.w * .6 ? 'right' : 'left' });
        rows.forEach((m, i) => {
          const y = top + i * rh + rh / 2, kvG = m.kv * S.ctx * 1024 / 1e6, totG = m.w + kvG, ok = totG <= usable;
          g.text(ctx, mob ? m.n.replace('Qwen3-', '') : m.n, A.x, y - (mob ? 6 : 7), { size: mob ? 11.5 : 13.5, color: C.fg, weight: 500 });
          g.font(ctx, mob ? 9 : 10.5); g.text(ctx, fit(ctx, m.s, nameW - 8), A.x, y + (mob ? 8 : 10), { size: mob ? 9 : 10.5, color: C.fg3 });
          const bh2 = mob ? 14 : 18;
          if (m.cloud) {
            g.text(ctx, '0 GB · 权重在服务器上', bx + 4, y, { size: mob ? 10.5 : 12, color: C.fg3 });
          } else {
            g.rrect(ctx, X(0), y - bh2 / 2, X(m.w) - X(0), bh2, 4); ctx.fillStyle = L.rgba(api.A2, .7); ctx.fill();
            if (kvG > 0) {
              const kx = X(m.w), kw = Math.max(1, X(totG) - X(m.w));
              ctx.save(); g.rrect(ctx, kx + 1, y - bh2 / 2, kw, bh2, 4); ctx.clip();
              ctx.fillStyle = L.rgba(C.gold, .35); ctx.fillRect(kx, y - bh2 / 2, kw + 2, bh2);
              ctx.strokeStyle = L.rgba(C.gold, .7); ctx.lineWidth = 1;
              for (let s = -bh2; s < kw + bh2; s += 6) { ctx.beginPath(); ctx.moveTo(kx + s, y + bh2 / 2); ctx.lineTo(kx + s + bh2, y - bh2 / 2); ctx.stroke(); }
              ctx.restore();
            }
            if (!mob) g.text(ctx, `${m.w} + ${kvG.toFixed(1)} GB`, Math.min(X(totG) + 8, X(MAXG) - 40), y - bh2 / 2 - 7, { size: 10.5, font: 'mono', color: C.fg3 });
          }
          const ok2 = m.cloud || ok;
          g.text(ctx, ok2 ? '✓' : '✕', A.x + A.w - 4, y, { size: mob ? 15 : 18, color: ok2 ? C.mint : C.rose, align: 'right', weight: 600 });
        });
        const ly = A.y + A.h - 8;
        g.rrect(ctx, A.x, ly - 5, 10, 10, 2); ctx.fillStyle = L.rgba(api.A2, .7); ctx.fill(); g.text(ctx, '权重', A.x + 15, ly, { size: 11, color: C.fg3 });
        g.rrect(ctx, A.x + 52, ly - 5, 10, 10, 2); ctx.fillStyle = L.rgba(C.gold, .5); ctx.fill(); g.text(ctx, `KV Cache（${S.ctx}k 上下文）`, A.x + 67, ly, { size: 11, color: C.fg3 });
        if (!mob) g.text(ctx, '4-bit · 示意估算', A.x + A.w - 4, ly, { size: 11, color: C.fg3, align: 'right' });
        api.cap.textContent = '可用显存 ≈ 内存的 70%（示意）';
      }

      if (step === 4) {
        const m = MODELS.find(x => x.k === S.mdl), ctxT = S.ctx2 * 1000, turns = 10, outT = 300, newT = 2000;
        const tg = 153 / m.act * .6, pp = m.pp;
        let local = 0; const segs = [];
        for (let i = 0; i < turns; i++) {
          const full = ctxT + newT * i, pf = (i === 0 || !S.reuse) ? full : newT;
          const a = pf / pp, b = outT / tg; segs.push([a, b]); local += a + b;
        }
        const cloudSeg = Array.from({ length: turns }, () => [1.2, outT / 80]), cloud = cloudSeg.reduce((s, x) => s + x[0] + x[1], 0);
        const blockH = mob ? A.h : 62 + 10 + 74 * 2 + 30 + 150, oy = A.y + Math.max(0, (A.h - blockH) / 2);
        const top = oy + (mob ? 46 : 62), x0 = A.x + (mob ? 54 : 74), x1 = A.x + A.w - 4, W = x1 - x0;
        g.text(ctx, '一个 10 轮的智能体任务，要等多久', A.x, oy + 12, { size: mob ? 14 : 17, font: 'sc', color: C.fg });
        g.text(ctx, '示意 · 估算', x1, oy + 12, { size: 10.5, color: C.fg3, align: 'right' });
        const scale = W / Math.max(local, cloud, 1) * .98;
        const lane = (y, name, sg, tot, col) => {
          g.text(ctx, name, A.x, y, { size: mob ? 11.5 : 13, color: C.fg, weight: 500 });
          let x = x0; const hh = mob ? 18 : 24;
          sg.forEach(([a, b]) => {
            const wa = a * scale, wb = b * scale;
            if (wa > .4) { g.rrect(ctx, x, y - hh / 2, Math.max(1, wa - 1), hh, 3); ctx.fillStyle = L.rgba(C.amber, .8); ctx.fill(); }
            x += wa;
            if (wb > .4) { g.rrect(ctx, x, y - hh / 2, Math.max(1, wb - 1), hh, 3); ctx.fillStyle = L.rgba(col, .8); ctx.fill(); }
            x += wb;
          });
          g.text(ctx, sfmt(tot), Math.min(x + 8, x1 - 50), y + hh / 2 + 12, { size: mob ? 11 : 12.5, font: 'mono', color: C.fg2 });
        };
        const laneGap = mob ? 54 : 74;
        lane(top + 10, mob ? '本地' : `本地 · M5`, segs, local, C.cyan);
        lane(top + 10 + laneGap, '云端', cloudSeg, cloud, C.mint);
        // legend
        const ly = top + 10 + laneGap * 2 - (mob ? 8 : 4);
        g.rrect(ctx, A.x, ly - 5, 10, 10, 2); ctx.fillStyle = L.rgba(C.amber, .8); ctx.fill(); g.text(ctx, '读上下文（prefill）', A.x + 15, ly, { size: 11, color: C.fg3 });
        g.rrect(ctx, A.x + (mob ? 128 : 150), ly - 5, 10, 10, 2); ctx.fillStyle = L.rgba(C.cyan, .8); ctx.fill(); g.text(ctx, '写回复（decode）', A.x + (mob ? 143 : 165), ly, { size: 11, color: C.fg3 });
        // speed card
        const cy = ly + (mob ? 22 : 30), chh = Math.min(A.y + A.h - cy - 4, mob ? 140 : 140);
        if (chh > 60) {
          glass(A.x, cy, A.w, chh, 14, api.A, 1, .15);
          const lx = A.x + 16; let yy = cy + (mob ? 18 : 24); const lh = mob ? 19 : 24, fs = mob ? 11.5 : 13.5;
          g.text(ctx, `${m.n}（${m.s}）`, lx, yy, { size: fs + 1, color: C.fg, weight: 500 }); yy += lh;
          g.font(ctx, fs, 'mono');
          g.text(ctx, fit(ctx, `写：153 GB/s ÷ ${m.act} GB × 0.6 ≈ ${tg.toFixed(0)} 字/秒`, A.w - 32), lx, yy, { size: fs, font: 'mono', color: C.cyan }); yy += lh;
          g.text(ctx, `读：≈ ${pp} token/秒 → 读 ${S.ctx2}k 要 ${sfmt(ctxT / pp)}`, lx, yy, { size: fs, font: 'mono', color: C.amber }); yy += lh;
          if (yy < cy + chh - 10) {
            const q = m.k === 'q8' ? '8B：长链路里工具调用更容易写错格式' : '中等模型：几轮内可靠，几十轮的长任务容易迷路';
            g.font(ctx, fs - 1); g.text(ctx, fit(ctx, (S.reuse ? '' : '每轮从头读：等待随上下文成倍增长 · ') + q, A.w - 32), lx, yy, { size: fs - 1, color: C.fg3 });
          }
        }
        api.cap.textContent = 'M5 内存带宽 153 GB/s · 速度为示意估算';
      }

      if (step === 5) {
        const rec = REC[S.task][S.mach6];
        S.cellT += dt;
        const gw = mob ? A.w : Math.min(A.w * .5, 440), labW = mob ? 92 : 132, cw = (gw - labW) / 3, chh = mob ? 30 : Math.min(72, (A.h - 140) / 4);
        const gridH = 18 + 4 * chh + 30, cardH = mob ? 0 : Math.min(A.h, 400), blk = Math.max(gridH, cardH);
        const oy = mob ? A.y : A.y + Math.max(0, (A.h - blk) / 2), gx = A.x, gy = oy + 26 + (mob ? 0 : Math.max(0, (blk - gridH) / 2));
        g.text(ctx, '每格：● 推荐方案 · ○ 全放本地', gx, gy - 18, { size: mob ? 11 : 12, color: C.fg3 });
        S.cells = [];
        MK.forEach((k, j) => g.text(ctx, MACH[k].n.replace(' · ', ' '), gx + labW + cw * j + cw / 2, gy + 6, { size: mob ? 9.5 : 11, color: k === S.mach6 ? C.fg : C.fg3, align: 'center' }));
        TASKS.forEach((tk, i) => {
          const y = gy + 18 + i * chh;
          g.font(ctx, mob ? 10.5 : 12.5, 'sans');
          g.text(ctx, fit(ctx, tk.n, labW - 6), gx, y + chh / 2, { size: mob ? 10.5 : 12.5, color: tk.k === S.task ? C.fg : C.fg3 });
          MK.forEach((k, j) => {
            const r = REC[tk.k][k], x = gx + labW + cw * j, sel = tk.k === S.task && k === S.mach6;
            S.cells.push([x, y, cw, chh, tk.k, k]);
            glass(x + 3, y + 3, cw - 6, chh - 6, 8, sel ? api.A : '#ffffff', 1, sel ? .9 : 0);
            if (sel) g.glow(ctx, x + cw / 2, y + chh / 2, cw * .7, api.A, .18 + .06 * Math.sin(S.cellT * 3));
            const dr = mob ? 4 : 6, dx = mob ? 8 : 11;
            g.circle(ctx, x + cw / 2 - dx, y + chh / 2, dr, VCOL[r.v]);
            g.circle(ctx, x + cw / 2 + dx, y + chh / 2, dr, 'rgba(0,0,0,0)', VCOL[r.lv], 1.8);
          });
        });
        // recommendation card
        const cx = mob ? A.x : gx + gw + 30, cyy = mob ? gy + 18 + 4 * chh + 12 : oy + Math.max(0, (blk - cardH) / 2), cwid = mob ? A.w : A.x + A.w - cx, chh2 = mob ? A.y + A.h - cyy : cardH;
        if (chh2 > 70) {
          glass(cx, cyy, cwid, chh2, 18, VCOL[rec.v], 1, .35);
          g.glow(ctx, cx + cwid * .85, cyy + 30, 90, VCOL[rec.v], .12);
          let yy = cyy + (mob ? 20 : 34); const lx = cx + (mob ? 14 : 22), mw = cwid - (mob ? 28 : 44), fs = mob ? 11.5 : 14, lh = mob ? 17 : 23;
          const tk = TASKS.find(x => x.k === S.task);
          g.text(ctx, `${tk.n} · ${MACH[S.mach6].n}`, lx, yy, { size: mob ? 14 : 19, font: 'sc', color: C.fg }); yy += mob ? 22 : 34;
          const line = (k, v, col) => {
            g.text(ctx, k, lx, yy, { size: fs - 1.5, color: C.fg3 });
            g.font(ctx, fs); const ls = wrap(ctx, v, mw - (mob ? 56 : 76));
            ls.forEach((s, i) => g.text(ctx, s, lx + (mob ? 56 : 76), yy + i * lh, { size: fs, color: col || C.fg }));
            yy += Math.max(1, ls.length) * lh + (mob ? 3 : 8);
          };
          line('推荐方案', VTXT[rec.v], VCOL[rec.v]);
          line('Harness', rec.h); line('模型', rec.m);
          if (yy < cyy + chh2 - lh * 2) line('Skill', rec.sk);
          if (yy < cyy + chh2 - lh * 2) line('全放本地', VTXT[rec.lv], VCOL[rec.lv]);
          if (yy < cyy + chh2 - lh) { g.font(ctx, fs - 1); wrap(ctx, rec.note, mw).slice(0, 3).forEach((s, i) => { if (yy + i * lh < cyy + chh2 - 8) g.text(ctx, s, lx, yy + i * lh, { size: fs - 1, color: C.fg2 }); }); }
        }
        if (!mob) g.text(ctx, '主观估计 · 点格子切换', gx, gy + 18 + 4 * chh + 18, { size: 11, color: C.fg3 });
        api.cap.textContent = '●/○ 颜色：绿 = 流畅，黄 = 能用但慢，红 = 不建议';
      }
    };
    return S;
  },
});
})();
