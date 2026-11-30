/* 17 · Harness 与生态 — running image: one model core, wrapped in different shells */
(() => {
const L = Lab;

const PRODUCTS = [
  { name: '聊天助手', entry: '网页 / App', items: ['对话历史', '网页搜索', '读上传文件', '画图表'] },
  { name: '编程智能体', entry: '终端 / 编辑器', items: ['读写代码', '运行命令', '跑测试', 'git 提交', '子智能体'] },
  { name: '个人助理', entry: '聊天软件', items: ['收发消息', '日历', '邮件', '操作浏览器', '定时任务'] },
];
const PARTS = [
  { n: '系统提示词', d: '告诉模型：你是谁、手上有什么、做事的规矩。每一轮都放在上下文最前面。' },
  { n: '工具', d: '定义有哪些工具、参数长什么样；模型写出调用后，由这一层真正去执行。' },
  { n: '循环', d: '思考 → 行动 → 观察，一轮接一轮；也由它判断什么时候该停。' },
  { n: '上下文管理', d: '决定每一轮把什么放进窗口；快满时压缩旧内容、裁掉没用的工具结果。' },
  { n: '记忆文件', d: '比如 CLAUDE.md、AGENTS.md：项目约定、个人偏好，每次启动先读一遍。' },
  { n: '权限与沙箱', d: '哪些操作自动放行、哪些先问人；命令在隔离的环境里跑，出错也不伤到别处。' },
  { n: 'Hooks', d: '在固定时刻自动跑你的脚本：比如每次改完代码自动格式化、执行危险命令前拦一下。' },
];
const APPS = ['编程智能体', '聊天助手', '个人助理'];
const TOOLS = ['GitHub', '数据库', '日历', '浏览器'];
const SKILLS = [
  { n: '做 PPT', d: '按模板生成幻灯片' },
  { n: '处理 Excel', d: '读写表格、做透视' },
  { n: '写周报', d: '按团队格式汇总' },
  { n: '查快递', d: '调物流接口查询' },
  { n: '部署网站', d: '打包并发布到服务器' },
  { n: '整理发票', d: '识别金额、归档' },
];
const TASKS = [
  { v: -1, label: '还没任务' },
  { v: 1, label: '把销售数据做成表' },
  { v: 0, label: '做一份周会 PPT' },
  { v: 4, label: '把这个网页上线' },
];
const CMP = {
  cc: {
    name: 'Claude Code', entry: '终端 / 编辑器', entryS: '终端 / 编辑器', where: '在你的项目文件夹里', whereS: '在项目文件夹里', hands: ['读写文件', '运行命令', 'git', '派子智能体'],
    mem: 'CLAUDE.md：项目约定，每次启动先读', when: '你下指令时开始干活', note: '权限模式：改文件、跑命令前可以先问你',
  },
  oc: {
    name: 'OpenClaw', entry: '聊天软件（Telegram 等）', entryS: '聊天软件', where: '常驻在你自己的电脑上（开源）', whereS: '常驻你的电脑（开源）', hands: ['运行命令', '操作浏览器', '读写文件', '代你发消息'],
    mem: 'Markdown 记忆文件，跨对话保留', when: '你发消息时，也会定时“心跳”主动干活', note: '权限很大：来路不明的 skill、暴露到公网，都是风险',
  },
};
// workflow / agent patterns. node: [x, y, label, kind]; edge: [from, to, curve]
const PAT = {
  chain: {
    label: '提示链', tag: '工作流 · 路径由人写死', d: '把任务拆成固定的几步，上一步的输出喂给下一步；中间可以加一道检查。',
    nodes: [[.05, .5, '输入', 'io'], [.27, .5, '步骤 1', 'llm'], [.5, .5, '检查', 'gate'], [.73, .5, '步骤 2', 'llm'], [.95, .5, '输出', 'io']],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4]],
  },
  route: {
    label: '路由', tag: '工作流 · 路径由人写死', d: '先判断是哪一类问题，再交给最合适的流程——简单的问题可以交给更便宜的小模型。',
    nodes: [[.05, .5, '问题', 'io'], [.3, .5, '路由', 'gate'], [.64, .15, '退改签', 'llm'], [.64, .5, '技术问题', 'llm'], [.64, .85, '闲聊', 'llm'], [.95, .5, '回答', 'io']],
    edges: [[0, 1], [1, 2], [1, 3], [1, 4], [2, 5], [3, 5], [4, 5]], pick: true,
  },
  par: {
    label: '并行', tag: '工作流 · 路径由人写死', d: '互不依赖的部分同时跑，最后合并；也可以让几个模型分别作答再投票。',
    nodes: [[.05, .5, '输入', 'io'], [.5, .15, '子任务 1', 'llm'], [.5, .5, '子任务 2', 'llm'], [.5, .85, '子任务 3', 'llm'], [.95, .5, '汇总', 'io']],
    edges: [[0, 1], [0, 2], [0, 3], [1, 4], [2, 4], [3, 4]],
  },
  orch: {
    label: '编排-执行', tag: '介于两者之间', d: '编排者现场决定拆成几份、派给谁，再把结果拼起来。拆法不是事先写死的。',
    nodes: [[.05, .25, '任务', 'io'], [.34, .5, '编排者', 'llm'], [.76, .15, '工人 1', 'llm'], [.76, .5, '工人 2', 'llm'], [.76, .85, '工人 3', 'llm'], [.05, .78, '结果', 'io']],
    edges: [[0, 1], [1, 2, .12], [2, 1, .12], [1, 3, .1], [3, 1, .1], [1, 4, .12], [4, 1, .12], [1, 5]],
  },
  eval: {
    label: '评估-优化', tag: '工作流 · 路径由人写死', d: '一个负责写，一个负责挑错；不合格就带着意见打回重写，直到通过。',
    nodes: [[.05, .5, '输入', 'io'], [.37, .5, '生成者', 'llm'], [.67, .5, '评估者', 'gate'], [.95, .5, '输出', 'io']],
    edges: [[0, 1], [1, 2, .35], [2, 1, .35], [2, 3]],
  },
  agent: {
    label: '智能体', tag: '智能体 · 路径由模型自己决定', d: '不画固定路线：模型每一轮自己决定下一步、要不要继续。最灵活，也最难预测，所以更需要护栏。',
    nodes: [[.08, .5, '你', 'io'], [.44, .5, '模型', 'llm'], [.86, .18, '工具', 'gate'], [.86, .82, '环境反馈', 'gate']],
    edges: [[0, 1, .2], [1, 0, .2], [1, 2, .1], [2, 3, .25], [3, 1, .1]],
  },
};
const PKEYS = ['chain', 'route', 'par', 'orch', 'eval', 'agent'];
// two segs act as one 6-way switch: blank the inactive one
const clearSeg = sg => { sg.value = null; sg.el.querySelectorAll('button').forEach(b => b.classList.remove('on')); const p = sg.el.querySelector('.pill'); p.style.width = '0px'; requestAnimationFrame(() => { if (sg.value == null) p.style.width = '0px'; }); };

const wrap = (ctx, s, maxW) => {
  const out = []; s.split('\n').forEach(par => { let line = ''; for (const ch of par) { if (ctx.measureText(line + ch).width > maxW && line && !'，。、：；）”！？'.includes(ch)) { out.push(line); line = ch; } else line += ch; } out.push(line); });
  return out;
};
const fit = (ctx, s, maxW) => { if (ctx.measureText(s).width <= maxW) return s; let t = s; while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1); return t + '…'; };

Lab.chapter('harness', {
  learn: ['智能体 = 模型 + Harness', '外壳的零件', 'MCP：统一插口', 'Skills：按需加载', '两个真实的 Harness', '常见范式'],
  takeaway: '模型决定一个智能体有多聪明；Harness 决定它能做什么、记得什么、在哪里停下。',
  steps: [
    {
      title: '同一个模型，套上不同的外壳',
      body: `<p>你用的聊天助手、写代码的智能体、替你回消息的个人助理——里面可以是<b>同一个模型</b>。</p>
             <p>区别在外面那一层程序：给它什么工具、从哪里接收指令、能碰哪些东西。这层东西叫 ${Lab.term('harness')}。</p>`,
      key: '智能体 = 模型 + Harness。',
      ui(el, S) { Lab.ui.seg(el, { options: PRODUCTS.map((p, i) => ({ value: i, label: p.name })), value: 1, onChange: v => { S.prod = v; } }); },
    },
    {
      title: '一层层拆开外壳',
      body: `<p>从里到外，一个 Harness 通常有这几层。点一下，看每一层管什么。</p>`,
      key: '上一章的循环、上下文压缩、权限检查，都住在这一层里——模型本身并不知道它们的存在。',
      ui(el, S) { Lab.ui.chips(el, { options: PARTS.map((p, i) => ({ value: i, label: p.n })), value: 0, onChange: v => { S.part = v; } }); },
    },
    {
      title: 'MCP：给工具定一个统一插口',
      body: `<p>每个应用接每个工具，都要单独写一份接入代码：3 个应用 × 4 个工具 = 12 份。</p>
             <p>${Lab.term('mcp')} 像 USB-C：工具按同一个标准做一次“服务端”，任何支持 MCP 的应用都能直接插上用。</p>`,
      key: '标准把“乘法”变成了“加法”：3 + 4 = 7 份。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: '没有标准' }, { value: 1, label: '有了 MCP' }], value: 1, onChange: v => { S.mcp = v; } }); },
    },
    {
      title: 'Skills：用到时才打开的工具箱',
      body: `<p>一个 ${Lab.term('skill')} 就是一个文件夹：一份说明、几段脚本、一些模板。</p>
             <p>平时，窗口里只放每个技能包的<b>一行简介</b>。接到任务时，模型发现“这个用得上”，才把整包读进来。</p>`,
      key: '装得多不等于塞得多：上下文只为当前任务付费。',
      ui(el, S) { Lab.ui.chips(el, { options: TASKS.map(t => ({ value: t.v, label: t.label })), value: -1, onChange: v => { S.task = v; S.tTask = S.tnow; } }); },
    },
    {
      title: '两个真实的 Harness',
      body: `<p><b>Claude Code</b> 住在你的终端和代码仓库里，读写文件、跑命令、提交代码，是写程序的搭档。</p>
             <p><b>OpenClaw</b> 是开源的个人智能体，常驻在你自己的电脑上，你通过聊天软件和它说话，它还会定时醒来主动干活。</p>`,
      key: '能力越大，护栏越要紧：权限设置是 Harness 设计里最重要的一环。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 'cc', label: 'Claude Code' }, { value: 'oc', label: 'OpenClaw' }], value: 'cc', onChange: v => { S.cmp = v; S.tCmp = S.tnow; } }); },
    },
    {
      title: '范式图谱：先选最简单的那个',
      body: `<p>搭一个 AI 应用，不一定要上“智能体”。很多问题，用路线固定的<b>工作流</b>就够了：更快、更便宜、更好预测。</p>
             <p>只有当步骤没法事先写死时，才把路线交给模型自己决定。</p>`,
      key: '从左往右，灵活性越来越高，可控性越来越低。',
      ui(el, S) {
        S.seg1 = Lab.ui.seg(el, { options: PKEYS.slice(0, 3).map(k => ({ value: k, label: PAT[k].label })), value: S.pat, onChange: v => { S.setPat(v); clearSeg(S.seg2); } });
        S.seg2 = Lab.ui.seg(el, { options: PKEYS.slice(3).map(k => ({ value: k, label: PAT[k].label })), value: null, onChange: v => { S.setPat(v); clearSeg(S.seg1); } });
        clearSeg(S.seg2);
      },
    },
  ],

  setup(api) {
    const { ctx } = api, C = L.C, g = L.g;
    const S = {
      vis: [0, 0, 0, 0, 0, 0], tnow: 0,
      prod: 1, pv: [0, 1, 0],
      part: 0, dpart: 0,
      mcp: 1, dmcp: 1,
      task: -1, tTask: 0, open: SKILLS.map(() => 0),
      cmp: 'cc', tCmp: 0, dcc: 0,
      pat: 'chain', tPat: 0, slots: Array.from({ length: 6 }, () => ({ x: .5, y: .5, a: 0 })),
    };
    S.setPat = v => { S.pat = v; S.tPat = S.tnow; };

    const orb = (x, y, r, col, t) => {
      g.glow(ctx, x, y, r * 3, col, .3);
      const gr = ctx.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(.35, L.rgba(col, .95)); gr.addColorStop(1, L.rgba(col, .18));
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = gr; ctx.fill();
    };
    const node = (x, y, w, h, label, col, a, o = {}) => {
      g.rrect(ctx, x - w / 2, y - h / 2, w, h, o.r || 11); ctx.fillStyle = o.fill || 'rgba(13,15,25,.94)'; ctx.fill();
      ctx.strokeStyle = L.rgba(col, a == null ? .5 : a); ctx.lineWidth = 1.1; ctx.stroke();
      g.font(ctx, o.size || 12.5, o.font || 'sans');
      g.text(ctx, fit(ctx, label, w - 10), x, y + .5, { size: o.size || 12.5, color: o.color || C.fg, align: 'center', font: o.font || 'sans' });
    };
    const flow = (x1, y1, x2, y2, col, t, n = 3, sp = .5, a = 1, cv = 0) => {
      const mx = (x1 + x2) / 2 - (y2 - y1) * cv, my = (y1 + y2) / 2 + (x2 - x1) * cv;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.strokeStyle = L.rgba(col, .22 * a); ctx.lineWidth = 1.2; ctx.stroke();
      for (let k = 0; k < n; k++) {
        const u = (t * sp + k / n) % 1, m = 1 - u;
        const px = m * m * x1 + 2 * m * u * mx + u * u * x2, py = m * m * y1 + 2 * m * u * my + u * u * y2;
        g.glow(ctx, px, py, 7, col, .85 * a);
      }
      return [mx, my];
    };

    S.step = i => {
      if (i === 5) S.tPat = S.tnow;
      api.cap.textContent = ['同一个模型 · 三种外壳（示意）', 'Harness 的七层（示意）', '接入方式对比（示意）', 'Skills 按需加载（token 数为示意）', '两个 Harness 的基本形态', '常见的工作流与智能体范式'][i] || '';
    };

    S.frame = (dt, t) => {
      S.tnow = t;
      const A = api.area, mob = api.mobile, step = api.step;
      for (let i = 0; i < 6; i++) S.vis[i] = L.damp(S.vis[i], step === i ? 1 : 0, 5, dt);

      // =========== step 0: one core, three shells
      if (S.vis[0] > .01) {
        ctx.globalAlpha = S.vis[0];
        const R = mob ? Math.min(A.w * .3, A.h * .32) : Math.min(A.w * .3, A.h * .32);
        const cx = A.x + A.w / 2, cy = mob ? A.y + R + 40 : A.y + A.h * .48;
        // harness band
        ctx.beginPath(); ctx.arc(cx, cy, R * .62, 0, 7); ctx.strokeStyle = L.rgba(api.A, .12); ctx.lineWidth = R * .18; ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.strokeStyle = L.rgba(api.A2, .1); ctx.lineWidth = 1; ctx.stroke();
        g.text(ctx, 'Harness', cx, cy - R * .62, { size: mob ? 10 : 11.5, color: api.A, align: 'center', font: 'mono' });
        PRODUCTS.forEach((p, k) => {
          S.pv[k] = L.damp(S.pv[k], S.prod === k ? 1 : 0, 5, dt);
          const v = S.pv[k]; if (v < .01) return;
          ctx.globalAlpha = S.vis[0] * v;
          const n = p.items.length, rot = (1 - v) * .5 + t * .04;
          p.items.forEach((it, i) => {
            const a0 = -Math.PI / 2 + rot + i * Math.PI * 2 / n + .1, a1 = a0 + Math.PI * 2 / n - .2, am = (a0 + a1) / 2;
            ctx.beginPath(); ctx.arc(cx, cy, R, a0, a1); ctx.strokeStyle = L.rgba(api.A2, .6); ctx.lineWidth = mob ? 5 : 7; ctx.lineCap = 'round'; ctx.stroke(); ctx.lineCap = 'butt';
            const lx = cx + Math.cos(am) * (R + (mob ? 16 : 24)), ly = cy + Math.sin(am) * (R + (mob ? 14 : 22));
            g.text(ctx, it, lx, ly, { size: mob ? 11 : 13.5, color: C.fg, align: Math.abs(Math.cos(am)) < .25 ? 'center' : Math.cos(am) > 0 ? 'left' : 'right' });
            // spoke particles
            const u = (t * .5 + i / n) % 1, rr = L.lerp(R * .2, R, u);
            g.glow(ctx, cx + Math.cos(am) * rr, cy + Math.sin(am) * rr, 6, api.A2, .7 * (1 - u));
          });
          g.text(ctx, p.name, cx, mob ? A.y + 6 : A.y + 14, { size: mob ? 15 : 22, font: 'sc', weight: 500, color: C.fg, align: 'center' });
          g.text(ctx, `你在哪里和它说话：${p.entry}`, cx, cy + R + (mob ? 42 : 64), { size: mob ? 11 : 13, color: C.fg3, align: 'center' });
        });
        ctx.globalAlpha = S.vis[0];
        orb(cx, cy, mob ? 18 : 26, api.A, t);
        g.text(ctx, '同一个模型', cx, cy + (mob ? 30 : 42), { size: mob ? 10.5 : 12, color: C.fg2, align: 'center' });
        ctx.globalAlpha = 1;
      }

      // =========== step 1: harness layers
      if (S.vis[1] > .01) {
        ctx.globalAlpha = S.vis[1];
        S.dpart = L.damp(S.dpart, S.part, 8, dt);
        const Rm = mob ? Math.min(A.w * .38, A.h * .3) : Math.min(A.w * .3, A.h * .42);
        const cx = mob ? A.x + A.w / 2 : A.x + A.w * .32, cy = mob ? A.y + Rm + 8 : A.y + A.h * .5;
        const r0 = mob ? 26 : 36, sp = (Rm - r0) / PARTS.length;
        PARTS.forEach((p, i) => {
          const r = r0 + sp * (i + .5), sel = 1 - Math.min(1, Math.abs(S.dpart - i));
          ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7);
          ctx.strokeStyle = sel > .5 ? L.rgba(api.A, .3 + .55 * sel) : L.rgba(i % 2 ? api.A2 : api.A, .12 + i * .02);
          ctx.lineWidth = sel > .5 ? sp * .7 : Math.max(1.5, sp * .22); ctx.stroke();
          if (sel > .5) { ctx.save(); ctx.shadowColor = api.A; ctx.shadowBlur = 18; ctx.stroke(); ctx.restore(); }
          if (sel > .5) {
            ctx.setLineDash([2, 10]); ctx.lineDashOffset = -t * 20;
            ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
          }
          if (!mob) {
            const y = cy - r;
            g.font(ctx, 11.5); const w = ctx.measureText(p.n).width + 14;
            g.rrect(ctx, cx - w / 2, y - 9, w, 18, 9); ctx.fillStyle = sel > .5 ? L.rgba(api.A, .9) : 'rgba(10,12,20,.9)'; ctx.fill();
            g.text(ctx, p.n, cx, y + .5, { size: 11.5, color: sel > .5 ? '#0b0d14' : C.fg2, align: 'center' });
          }
        });
        orb(cx, cy, r0 * .6, api.A, t);
        if (!mob) g.text(ctx, '模型', cx, cy + .5, { size: 11, color: '#0b0d14', align: 'center' });
        // description panel
        const p = PARTS[S.part];
        const px = mob ? A.x : A.x + A.w * .66, pw = mob ? A.w : A.w * .34, py = mob ? cy + Rm + 14 : cy - 90;
        g.text(ctx, `第 ${S.part + 1} 层 / 共 7 层`, px, py, { size: 11.5, color: C.fg3, font: 'mono' });
        g.text(ctx, p.n, px, py + (mob ? 24 : 34), { size: mob ? 18 : 26, font: 'sc', weight: 500, color: api.A });
        const fs = mob ? 12.5 : 14.5; g.font(ctx, fs);
        wrap(ctx, p.d, pw).forEach((ln, i) => g.text(ctx, ln, px, py + (mob ? 50 : 72) + i * fs * 1.7, { size: fs, color: C.fg2 }));
        ctx.globalAlpha = 1;
      }

      // =========== step 2: MCP
      if (S.vis[2] > .01) {
        ctx.globalAlpha = S.vis[2];
        S.dmcp = L.damp(S.dmcp, S.mcp, 4, dt);
        const m = S.dmcp;
        const ax = A.x + (mob ? 46 : A.w * .12), tx = A.x + A.w - (mob ? 46 : A.w * .12), bx = A.x + A.w / 2;
        const top = mob ? A.y + 40 : A.y + A.h * .18, bot = mob ? A.y + A.h - 40 : A.y + A.h * .8;
        const ay = APPS.map((_, i) => L.lerp(top + 30, bot - 30, APPS.length > 1 ? i / (APPS.length - 1) : .5));
        const ty = TOOLS.map((_, i) => L.lerp(top, bot, i / (TOOLS.length - 1)));
        const nw = mob ? 82 : 128, nh = mob ? 30 : 40;
        g.text(ctx, '应用', ax, top - (mob ? 26 : 34), { size: 11.5, color: C.fg3, align: 'center' });
        g.text(ctx, '工具 / 数据', tx, top - (mob ? 26 : 34), { size: 11.5, color: C.fg3, align: 'center' });
        // tangled wires
        if (m < .99) {
          const a = 1 - m, shapes = ['#ff8fa3', '#ffd36e', '#b79bff', '#8fb2ff'];
          APPS.forEach((_, i) => TOOLS.forEach((__, j) => {
            const x1 = ax + nw / 2, y1 = ay[i], x2 = tx - nw / 2, y2 = ty[j];
            const c = ((i * 4 + j) % 3 - 1) * .18;
            flow(x1, y1, x2, y2, shapes[j], t + i * .3, 1, .35, a, c);
            // custom adapter glyph mid-wire
            const mx = (x1 + x2) / 2 - (y2 - y1) * c * .5, my = (y1 + y2) / 2 + (x2 - x1) * c * .5;
            ctx.globalAlpha = S.vis[2] * a * .9;
            ctx.save(); ctx.translate(mx, my); ctx.rotate((i + j) * .7);
            const sz = mob ? 4 : 5; ctx.beginPath();
            if ((i + j) % 3 === 0) ctx.rect(-sz, -sz, sz * 2, sz * 2); else if ((i + j) % 3 === 1) { ctx.moveTo(0, -sz * 1.2); ctx.lineTo(sz, sz); ctx.lineTo(-sz, sz); ctx.closePath(); } else ctx.arc(0, 0, sz, 0, 7);
            ctx.fillStyle = '#0c0e18'; ctx.fill(); ctx.strokeStyle = shapes[j]; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore();
            ctx.globalAlpha = S.vis[2];
          }));
        }
        // MCP bus
        if (m > .01) {
          ctx.globalAlpha = S.vis[2] * m;
          const bw = mob ? 34 : 46;
          g.rrect(ctx, bx - bw / 2, top - 10, bw, bot - top + 20, bw / 2); ctx.fillStyle = L.rgba(api.A, .1); ctx.fill(); ctx.strokeStyle = L.rgba(api.A, .6); ctx.lineWidth = 1.2; ctx.stroke();
          g.glow(ctx, bx, (top + bot) / 2, (bot - top) * .5, api.A, .1);
          ctx.save(); ctx.translate(bx, (top + bot) / 2); ctx.rotate(-Math.PI / 2);
          g.text(ctx, 'MCP · 统一协议', 0, 0, { size: mob ? 11 : 13, color: api.A, align: 'center', font: 'mono' }); ctx.restore();
          const plug = (x, y) => { g.rrect(ctx, x - 7, y - 4, 14, 8, 4); ctx.fillStyle = '#0c0e18'; ctx.fill(); ctx.strokeStyle = api.A; ctx.lineWidth = 1.2; ctx.stroke(); };
          APPS.forEach((_, i) => { flow(ax + nw / 2, ay[i], bx - bw / 2, ay[i], api.A, t + i * .2, 2, .5, m); plug(ax + nw / 2 + 8, ay[i]); plug(bx - bw / 2 - 8, ay[i]); });
          TOOLS.forEach((_, j) => { flow(bx + bw / 2, ty[j], tx - nw / 2, ty[j], api.A2, t + j * .2, 2, .5, m); plug(bx + bw / 2 + 8, ty[j]); plug(tx - nw / 2 - 8, ty[j]); });
          ctx.globalAlpha = S.vis[2];
        }
        APPS.forEach((n, i) => node(ax, ay[i], nw, nh, n, api.A, .55, { size: mob ? 11 : 13 }));
        TOOLS.forEach((n, j) => node(tx, ty[j], nw, nh, n, api.A2, .55, { size: mob ? 11 : 13 }));
        const cnt = Math.round(L.lerp(12, 7, m));
        g.text(ctx, `${cnt} 份接入代码`, A.x + A.w / 2, bot + (mob ? 34 : 72), { size: mob ? 14 : 18, font: 'sc', weight: 500, color: m > .5 ? api.A : C.rose, align: 'center' });
        ctx.globalAlpha = 1;
      }

      // =========== step 3: skills
      if (S.vis[3] > .01) {
        ctx.globalAlpha = S.vis[3];
        const cols = 3, gap = mob ? 8 : 16;
        const gw = mob ? A.w : Math.min(A.w, 640), gx = A.x + (A.w - gw) / 2;
        const fw = (gw - gap * (cols - 1)) / cols, fh = mob ? 62 : 92;
        const gy = mob ? A.y + 24 : A.y + A.h * .2;
        g.text(ctx, '已安装的技能包', gx, gy - 14, { size: 11.5, color: C.fg3 });
        let openY = 0;
        SKILLS.forEach((sk, i) => {
          S.open[i] = L.damp(S.open[i], S.task === i ? 1 : 0, 6, dt);
          const o = S.open[i], x = gx + (i % cols) * (fw + gap), y = gy + Math.floor(i / cols) * (fh + gap);
          // folder tab + body
          ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.lineTo(x, y + 2); ctx.quadraticCurveTo(x, y - 6, x + 8, y - 6); ctx.lineTo(x + fw * .32, y - 6); ctx.lineTo(x + fw * .4, y + 2); ctx.closePath();
          ctx.fillStyle = L.rgba(o > .3 ? api.A : '#9fbaff', .25 + .4 * o); ctx.fill();
          g.rrect(ctx, x, y, fw, fh, 10); ctx.fillStyle = o > .05 ? L.rgba(api.A, .08 + .1 * o) : 'rgba(13,15,25,.9)'; ctx.fill();
          ctx.strokeStyle = o > .05 ? L.rgba(api.A, .4 + .5 * o) : C.hair; ctx.lineWidth = 1; ctx.stroke();
          if (o > .05) g.glow(ctx, x + fw / 2, y + fh / 2, fw * .6, api.A, .15 * o);
          g.text(ctx, sk.n, x + 12, y + (mob ? 20 : 26), { size: mob ? 12 : 15, color: C.fg, font: 'sc', weight: 500 });
          g.font(ctx, mob ? 10 : 12); g.text(ctx, fit(ctx, sk.d, fw - 20), x + 12, y + (mob ? 42 : 54), { size: mob ? 10 : 12, color: C.fg3 });
          if (!mob) { g.font(ctx, 10.5, o > .5 ? 'mono' : 'sans'); } if (!mob) g.text(ctx, fit(ctx, o > .5 ? 'SKILL.md · scripts/ · templates/' : '只露出一行简介', fw - 22), x + 12, y + 76, { size: 10.5, color: o > .5 ? api.A : C.fg4, font: o > .5 ? 'mono' : 'sans' });
          if (o > .01) openY = Math.max(openY, o);
        });
        // context bar
        const by = gy + 2 * (fh + gap) + (mob ? 30 : 60), bw = gw, bh = mob ? 22 : 30;
        g.text(ctx, '上下文窗口里实际放了什么', gx, by - 14, { size: 11.5, color: C.fg3 });
        g.rrect(ctx, gx, by, bw, bh, 8); ctx.fillStyle = 'rgba(255,255,255,.04)'; ctx.fill(); ctx.strokeStyle = C.hair; ctx.stroke();
        const scale = bw / 34, briefW = .6 * scale, fullW = 5 * scale * openY;
        g.rrect(ctx, gx, by, Math.max(briefW, 4), bh, 8); ctx.fillStyle = L.rgba('#9fbaff', .55); ctx.fill();
        if (fullW > 1) { g.rrect(ctx, gx + briefW + 2, by, fullW, bh, 6); ctx.fillStyle = L.rgba(api.A, .6); ctx.fill(); }
        g.text(ctx, mob ? `简介 0.6k${openY > .5 ? ' + 整包 5k' : ''}` : `6 条简介 ≈ 0.6k token${openY > .5 ? '  +  打开的整包 ≈ 5k' : ''}`, gx + briefW + fullW + 12, by + bh / 2, { size: mob ? 10.5 : 12, color: C.fg2 });
        // full-load ghost
        const gy2 = by + bh + (mob ? 26 : 40);
        g.rrect(ctx, gx, gy2, bw, bh, 8); ctx.strokeStyle = L.rgba(C.rose, .4); ctx.setLineDash([4, 5]); ctx.stroke(); ctx.setLineDash([]);
        g.rrect(ctx, gx, gy2, bw * .88, bh, 8); ctx.fillStyle = L.rgba(C.rose, .12); ctx.fill();
        g.text(ctx, mob ? '对比：全部装进去 ≈ 30k' : '对比：如果把 6 个技能包全文都塞进去 ≈ 30k token', gx + 12, gy2 + bh / 2, { size: mob ? 10.5 : 12, color: C.rose });
        // fly papers
        if (S.task >= 0) {
          const T = t - S.tTask, i = S.task;
          const sx = gx + (i % cols) * (fw + gap) + fw / 2, sy = gy + Math.floor(i / cols) * (fh + gap) + fh / 2;
          for (let k = 0; k < 4; k++) {
            const u = L.clamp((T - k * .12) / .9, 0, 1); if (u <= 0 || u >= 1) continue;
            const e = L.ease.inOut(u), px = L.lerp(sx, gx + briefW + 20 + k * 14, e), py = L.lerp(sy, by + bh / 2, e) - Math.sin(u * Math.PI) * 30;
            g.rrect(ctx, px - 7, py - 9, 14, 18, 2); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      }

      // =========== step 4: Claude Code vs OpenClaw
      if (S.vis[4] > .01) {
        ctx.globalAlpha = S.vis[4];
        S.dcc = L.damp(S.dcc, S.cmp === 'oc' ? 1 : 0, 6, dt);
        const D = CMP[S.cmp], fade = L.clamp((t - S.tCmp) / .5, 0, 1), col = S.cmp === 'oc' ? api.A2 : api.A;
        const fs = mob ? 11 : 13;
        g.text(ctx, D.name, A.x + A.w / 2, A.y + (mob ? 8 : 16), { size: mob ? 17 : 26, font: 'serif', italic: true, color: C.fg, align: 'center', alpha: S.vis[4] * fade });
        ctx.globalAlpha = S.vis[4];
        // flow row: entry → core → hands
        const ry = mob ? A.y + 96 : A.y + A.h * .3;
        const ex = A.x + (mob ? A.w * .17 : A.w * .14), cx = A.x + A.w * (mob ? .5 : .46), hx = A.x + A.w * (mob ? .83 : .82);
        const ew = mob ? A.w * .31 : A.w * .24;
        flow(ex + ew / 2, ry, cx - 30, ry, col, t, 3, .6);
        flow(cx + 30, ry, hx - (mob ? 50 : 70), ry, col, t + .3, 3, .6);
        ctx.globalAlpha = S.vis[4] * fade;
        g.text(ctx, '你在哪里说话', ex, ry - (mob ? 36 : 46), { size: mob ? 10 : 11.5, color: C.fg3, align: 'center' });
        g.font(ctx, fs); const el = wrap(ctx, mob ? D.entryS : D.entry, ew - 16);
        g.rrect(ctx, ex - ew / 2, ry - 12 - el.length * 9, ew, 24 + el.length * 18, 12); ctx.fillStyle = 'rgba(13,15,25,.92)'; ctx.fill(); ctx.strokeStyle = L.rgba(col, .45); ctx.stroke();
        el.forEach((ln, i) => g.text(ctx, ln, ex, ry - (el.length - 1) * 9 + i * 18, { size: fs, color: C.fg, align: 'center' }));
        ctx.globalAlpha = S.vis[4];
        orb(cx, ry, mob ? 16 : 24, col, t);
        g.text(ctx, '模型 + Harness', cx, ry + (mob ? 30 : 40), { size: mob ? 10.5 : 12, color: C.fg2, align: 'center' });
        ctx.globalAlpha = S.vis[4] * fade;
        g.font(ctx, mob ? 10 : 12); g.text(ctx, fit(ctx, mob ? D.whereS : D.where, mob ? A.w * .4 : A.w * .3), cx, ry + (mob ? 46 : 60), { size: mob ? 10 : 12, color: C.fg3, align: 'center' });
        g.text(ctx, '能动什么', hx, ry - (mob ? 62 : 82), { size: mob ? 10 : 11.5, color: C.fg3, align: 'center' });
        D.hands.forEach((h, i) => {
          const yy = ry + (i - 1.5) * (mob ? 26 : 34);
          node(hx, yy, mob ? 92 : 132, mob ? 22 : 28, h, col, .5, { size: mob ? 10.5 : 12.5 });
        });
        // facts below
        const fy = mob ? A.y + 200 : A.y + A.h * .56, fw = mob ? A.w : A.w * .92, fx = A.x + (A.w - fw) / 2;
        const FACTS = [['记忆', D.mem], ['何时干活', D.when], ['注意', D.note]];
        const rh = mob ? 40 : 50;
        FACTS.forEach(([k, v], i) => {
          const y = fy + i * (rh + (mob ? 6 : 10)), warn = k === '注意';
          g.rrect(ctx, fx, y, fw, rh, 12); ctx.fillStyle = warn ? L.rgba(C.rose, .07) : 'rgba(13,15,25,.86)'; ctx.fill(); ctx.strokeStyle = warn ? L.rgba(C.rose, .35) : C.hair; ctx.stroke();
          g.text(ctx, k, fx + 14, y + rh / 2, { size: mob ? 10.5 : 12, color: warn ? C.rose : col });
          g.font(ctx, fs); const lines = wrap(ctx, v, fw - (mob ? 82 : 110));
          lines.slice(0, 2).forEach((ln, j) => g.text(ctx, ln, fx + (mob ? 68 : 96), y + rh / 2 + (j - (Math.min(2, lines.length) - 1) / 2) * (fs + 4), { size: fs, color: C.fg }));
        });
        ctx.globalAlpha = 1;
      }

      // =========== step 5: pattern atlas
      if (S.vis[5] > .01) {
        ctx.globalAlpha = S.vis[5];
        const P = PAT[S.pat], sw = L.clamp((t - S.tPat) / .6, 0, 1);
        const box = mob ? { x: A.x + 4, y: A.y + 62, w: A.w - 8, h: A.h - 110 } : { x: A.x + 20, y: A.y + A.h * .22, w: A.w - 40, h: A.h * .5 };
        const nw = mob ? 56 : 108, nh = mob ? 28 : 40;
        // flexibility scale
        const ki = PKEYS.indexOf(S.pat);
        const sx0 = A.x + (mob ? 4 : 20), sx1 = A.x + A.w - (mob ? 4 : 20), sy = A.y + (mob ? 10 : 24);
        const sg = ctx.createLinearGradient(sx0, 0, sx1, 0); sg.addColorStop(0, L.rgba(api.A2, .5)); sg.addColorStop(1, L.rgba(api.A, .9));
        g.rrect(ctx, sx0, sy - 2, sx1 - sx0, 4, 2); ctx.fillStyle = sg; ctx.fill();
        PKEYS.forEach((k, i) => {
          const x = L.lerp(sx0 + 8, sx1 - 8, i / (PKEYS.length - 1)), on = i === ki;
          g.circle(ctx, x, sy, on ? 6 : 3.5, on ? '#fff' : '#0c0e18', on ? null : L.rgba(api.A, .7), 1.2);
          if (on) g.glow(ctx, x, sy, 22, api.A, .6);
          g.text(ctx, PAT[k].label, x, sy + (mob ? 16 : 20), { size: mob ? 9.5 : 11.5, color: on ? C.fg : C.fg3, align: i === 0 ? 'left' : i === PKEYS.length - 1 ? 'right' : 'center' });
        });
        if (!mob) { g.text(ctx, '更可控', sx0, sy - 16, { size: 10.5, color: C.fg3 }); g.text(ctx, '更灵活', sx1, sy - 16, { size: 10.5, color: C.fg3, align: 'right' }); }
        // tag
        const isAg = S.pat === 'agent';
        g.font(ctx, mob ? 11 : 13); const tw = ctx.measureText(P.tag).width + 24;
        g.rrect(ctx, A.x + A.w / 2 - tw / 2, box.y - (mob ? 20 : 34) - 12, tw, 24, 12); ctx.fillStyle = L.rgba(isAg ? api.A : api.A2, .14); ctx.fill(); ctx.strokeStyle = L.rgba(isAg ? api.A : api.A2, .5); ctx.stroke();
        g.text(ctx, P.tag, A.x + A.w / 2, box.y - (mob ? 20 : 34), { size: mob ? 11 : 13, color: isAg ? api.A : api.A2, align: 'center' });
        // slots
        S.slots.forEach((s, i) => {
          const nd = P.nodes[i];
          if (nd) { s.x = L.damp(s.x, nd[0], 7, dt); s.y = L.damp(s.y, nd[1], 7, dt); }
          s.a = L.damp(s.a, nd ? 1 : 0, 7, dt);
        });
        const pos = i => [box.x + nw / 2 + S.slots[i].x * (box.w - nw), box.y + S.slots[i].y * box.h];
        // edges
        const routeAct = P.pick ? 2 + Math.floor(t / 2.2) % 3 : -1;
        P.edges.forEach(([a, b, cv = 0]) => {
          const [x1, y1] = pos(a), [x2, y2] = pos(b);
          const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
          const ox = Math.abs(ux) > Math.abs(uy) ? nw / 2 : nh / 2 / Math.max(.3, Math.abs(uy)) * Math.abs(ux), oy = nh / 2;
          const cut = Math.min(len * .4, Math.abs(ux) * nw / 2 + Math.abs(uy) * oy + 4);
          const live = !P.pick || a === routeAct || b === routeAct || (a < 2 && b < 2);
          const col = S.pat === 'agent' || live ? api.A : '#6a7088';
          const [mx, my] = flow(x1 + ux * cut, y1 + uy * cut, x2 - ux * cut, y2 - uy * cut, col, t, live ? 3 : 1, .55, sw * (live ? 1 : .35), cv);
          // arrowhead at end
          const ex = x2 - ux * cut, ey = y2 - uy * cut, ang = Math.atan2(ey - my, ex - mx);
          ctx.globalAlpha = S.vis[5] * sw * (live ? 1 : .35);
          ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - 7 * Math.cos(ang - .45), ey - 7 * Math.sin(ang - .45)); ctx.lineTo(ex - 7 * Math.cos(ang + .45), ey - 7 * Math.sin(ang + .45)); ctx.closePath(); ctx.fillStyle = L.rgba(col, .8); ctx.fill();
          ctx.globalAlpha = S.vis[5];
          void ox;
        });
        if (S.pat === 'eval') { const [x1, y1] = pos(1), [x2] = pos(2); g.text(ctx, '意见：再改改', (x1 + x2) / 2, y1 + (x2 - x1) * .35 * .5 + (mob ? 14 : 18), { size: mob ? 10 : 11.5, color: C.fg3, align: 'center', alpha: S.vis[5] * sw }); }
        S.slots.forEach((s, i) => {
          if (s.a < .02) return;
          const nd = P.nodes[i], [x, y] = pos(i);
          ctx.globalAlpha = S.vis[5] * s.a;
          const kind = nd ? nd[3] : 'llm', col = kind === 'io' ? '#9fbaff' : kind === 'gate' ? api.A2 : api.A;
          if (kind === 'llm') g.glow(ctx, x, y, nw * .6, col, .12);
          node(x, y, nw, nh, nd ? nd[2] : '', col, .6, { size: mob ? 10.5 : 13, r: kind === 'io' ? nh / 2 : 11, color: nd ? C.fg : 'rgba(0,0,0,0)' });
          if (kind === 'llm' && !mob) g.text(ctx, 'LLM', x + nw / 2 - 6, y - nh / 2 - 8, { size: 9.5, color: L.rgba(col, .8), align: 'right', font: 'mono' });
        });
        ctx.globalAlpha = S.vis[5] * sw;
        const fs = mob ? 11.5 : 14; g.font(ctx, fs);
        wrap(ctx, P.d, mob ? A.w : Math.min(A.w * .8, 560)).forEach((ln, i) => g.text(ctx, ln, A.x + A.w / 2, box.y + box.h + (mob ? 24 : 54) + i * fs * 1.6, { size: fs, color: C.fg2, align: 'center' }));
        ctx.globalAlpha = 1;
      }
    };
    return S;
  },
});
})();
