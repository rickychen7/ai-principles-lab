/* 进阶 · 条件概率与贝叶斯 — a 10×10 grid of days, the chain rule as a language model, Bayes with a medical test (natural frequencies), where AI uses it */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  condprob:  { name: '条件概率', def: 'P(A|B)：已经知道 B 发生了，A 发生的可能性。计算方法是在“B 发生的那些情况”里数 A 占多少。', ch: 'bayes' },
  chainrule: { name: '概率的链式法则', def: 'P(A, B, C) = P(A) · P(B|A) · P(C|A, B)。一句话的概率，就是每个字在前文条件下的概率连乘。', ch: 'bayes' },
  bayesrule: { name: '贝叶斯公式', def: 'P(A|B) = P(B|A) · P(A) / P(B)。用“结果”反推“原因”：看到检测阳性，推算真的患病的可能。', ch: 'bayes' },
  perplexity:{ name: '困惑度', def: '语言模型的常用指标：平均每个字“在几个选项里犹豫”。等于平均交叉熵取指数，越低越好。', ch: 'bayes' },
});

const LM = [['我', .02, ['你', '我', '他', '今天']], ['喜欢', .18, ['喜欢', '是', '在', '想']], ['吃', .32, ['吃', '看', '你', '去']], ['苹果', .21, ['饭', '苹果', '火锅', '面']]];

L.chapter('bayes', {
  learn: ['条件概率', '链式法则：一句话的概率', '贝叶斯：从结果反推原因', 'AI 里的条件概率'],
  takeaway: '条件概率回答“已知 B，A 有多可能”。语言模型就是一个条件概率机器：一句话的概率 = 每个字在前文条件下的概率连乘。贝叶斯公式则告诉我们怎么用新证据更新判断。',
  steps: [
    {
      title: '条件概率：只在“已知”的那部分里数',
      body: `<p>右边是 100 天：蓝色是下雨天（30 天），金边是带了伞的日子。</p>
             <p>“随便一天带伞的概率”是 带伞天数 / 100。但如果<b>已经知道今天下雨</b>，就只在那 30 个蓝格子里数——这就是${Lab.term('condprob')}：</p>
             ${Lab.formula('P(\\text{带伞}\\mid\\text{下雨})=\\frac{P(\\text{带伞},\\ \\text{下雨})}{P(\\text{下雨})}')}`,
      key: '“已知”就是把范围缩小：分母不再是全部，而是满足条件的那一部分。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: '所有日子里' }, { value: 1, label: '已知下雨' }, { value: 2, label: '已知带伞' }], value: S.cond, onChange: v => { S.cond = v; } }); S.roC = Lab.ui.readouts(el, [['p', '带伞 / 下雨的概率']]); },
    },
    {
      title: '链式法则：一句话的概率',
      body: `<p>${Lab.term('chainrule')}：几件事一起发生的概率，等于一件一件地乘上条件概率。</p>
             ${Lab.formula('P(\\text{我 喜欢 吃 苹果}) = P(\\text{我})\\,P(\\text{喜欢}\\mid\\text{我})\\,P(\\text{吃}\\mid\\text{我 喜欢})\\cdots')}
             <p>这正是语言模型在做的事：每一步给出“下一个字”的条件概率。右边逐字乘起来；乘积会小得惊人，所以实际都取对数相加。</p>`,
      key: `训练语言模型 = 让真实句子的这个乘积尽可能大（第 ${Lab.byId.entropy.n} 章会看到，它等价于让交叉熵尽可能小）。`,
    },
    {
      title: '贝叶斯：从结果反推原因',
      body: `<p>一种病在人群里占 1%。检测的准确率是 99%。你检测<b>阳性</b>，真的患病的概率是多少？很多人会说 99%——实际只有 <b>50%</b>。</p>
             <p>右边是 1 万人：真患病的 100 人里 99 人阳性；健康的 9900 人里也有 99 人被误判阳性。阳性一共 198 人，真患病的只占一半。这就是${Lab.term('bayesrule')}：</p>
             ${Lab.formula('P(\\text{患病}\\mid\\text{阳性})=\\frac{P(\\text{阳性}\\mid\\text{患病})\\,P(\\text{患病})}{P(\\text{阳性})}')}`,
      key: '直觉最容易忽略“基础比例”（这里是 1%）。贝叶斯公式把它算了进去。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '患病率', min: .001, max: .2, step: .001, value: S.prev, fmt: v => `${(v * 100).toFixed(1)}%`, onInput: v => { S.prev = v; } });
        Lab.ui.slider(el, { label: '检测准确率', min: .8, max: .999, step: .001, value: S.acc, fmt: v => `${(v * 100).toFixed(1)}%`, onInput: v => { S.acc = v; } });
      },
    },
    {
      title: 'AI 里到处都是条件概率',
      body: `<p><b>语言模型</b>：P(下一个字 | 前文)。<b>图像分类</b>：P(类别 | 图片)。<b>文字生成图片</b>：从 P(图片 | 文字) 里抽样——同一句话每次画出不同的图，因为它是一个分布，不是一个答案。</p>
             <p>扩散模型里常用的“无分类器引导”（CFG），就是把“有文字条件”和“没有条件”的两个预测做差，再放大：让画面更贴合文字。</p>`,
      key: '理解了“条件”，就理解了“提示词”的本质：它是给模型的条件，改变的是整个输出分布。',
      ui(el, S) { Lab.ui.slider(el, { label: '引导强度 w（CFG）', min: 0, max: 8, step: .1, value: S.cfg, fmt: v => v.toFixed(1), onInput: v => { S.cfg = v; } }); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { cond: 1, prev: .01, acc: .99, cfg: 3, vis: [1, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    // 100 days: 30 rainy (24 with umbrella), 70 dry (7 with umbrella)
    const DAYS = Array.from({ length: 100 }, (_, i) => { const rain = i < 30, umb = rain ? i < 24 : i >= 93; return { rain, umb }; });
    const order = (() => { const r = L.rng(3), a = DAYS.map((_, i) => i); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; })();

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['100 天 · 蓝：下雨 · 金边：带伞', '逐字相乘（示意概率）', '1 万人 · 自然频率', '条件不同，输出的分布不同（示意）'][api.step] || '';
    };

    function d0(A, t, mob) {
      const cs = Math.min((A.w - 20) / 10, (A.h - 80) / 10), x0 = A.x + (A.w - cs * 10) / 2, y0 = A.y + 10;
      let num = 0, den = 0;
      order.forEach((di, k) => {
        const d = DAYS[di], x = x0 + (k % 10) * cs, y = y0 + Math.floor(k / 10) * cs;
        const inScope = S.cond === 0 || (S.cond === 1 && d.rain) || (S.cond === 2 && d.umb);
        if (inScope) { den++; if (S.cond === 2 ? d.rain : d.umb) num++; }
        box(x + 2, y + 2, cs - 4, cs - 4, 5, d.rain ? L.rgba(C.ice, inScope ? .6 : .12) : `rgba(255,255,255,${inScope ? .12 : .03})`, d.umb ? L.rgba(C.gold, inScope ? 1 : .3) : null, d.umb ? 2 : 1);
      });
      const what = S.cond === 2 ? '下雨' : '带伞', given = ['', '已知下雨', '已知带伞'][S.cond];
      const s = S.cond === 0 ? `P(带伞) = ${num} / ${den} = ${(num / den).toFixed(2)}` : `P(${what} | ${given.slice(2)}) = ${num} / ${den} = ${(num / den).toFixed(2)}`;
      T(s, A.x + A.w / 2, y0 + cs * 10 + 24, { align: 'center', size: mob ? 13 : 17, font: 'mono', color: C.gold });
      if (S.roC) S.roC.set('p', (num / den).toFixed(2));
    }

    function d1(A, t, mob) {
      const n = LM.length, cw = (A.w - 20) / n, k = Math.min(n, Math.floor(t * .8) % (n + 2));
      let prod = 1, lg = 0;
      LM.forEach(([w, p, cands], i) => {
        const x = A.x + 10 + i * cw, y = A.y + 30, on = i < k;
        T(i === 0 ? 'P(第一个字)' : `P(· | ${LM.slice(0, i).map(q => q[0]).join('')})`, x + cw / 2, y, { align: 'center', size: mob ? 9 : 11.5, font: 'mono', color: C.fg3 });
        cands.forEach((c, j) => { const pp = c === w ? p : (1 - p) * [.5, .3, .15, .05][j % 4], yy = y + 20 + j * (mob ? 26 : 34), bw = (cw - 60) * Math.min(1, pp * 2.2); T(c, x + 6, yy + 9, { size: mob ? 11 : 14, font: 'sc', color: c === w && on ? C.gold : C.fg2 }); box(x + (mob ? 34 : 44), yy + 2, Math.max(2, bw), mob ? 12 : 16, 4, L.rgba(c === w && on ? C.gold : api.A, c === w && on ? .85 : .35)); });
        if (on) { prod *= p; lg += Math.log(p); }
      });
      const by = A.y + 30 + 20 + 4 * (mob ? 26 : 34) + 30;
      T(`乘积 = ${LM.slice(0, k).map(q => q[1]).join(' × ') || '1'} = ${prod.toExponential(2)}`, A.x + 10, by, { size: mob ? 11 : 14, font: 'mono', color: C.fg });
      T(`取对数相加 = ${lg.toFixed(2)}　平均每字 ${k ? (-lg / k).toFixed(2) : '—'}　困惑度 ${k ? Math.exp(-lg / k).toFixed(1) : '—'}`, A.x + 10, by + (mob ? 22 : 30), { size: mob ? 10.5 : 13, font: 'mono', color: C.fg2 });
      if (!mob) T(`困惑度（${'perplexity'}）：平均每个字“在几个选项里犹豫”，越低越好`, A.x + 10, by + 56, { size: 11.5, color: C.fg3 });
    }

    function d2(A, t, mob) {
      const N = 10000, sick = Math.round(N * S.prev), tp = Math.round(sick * S.acc), fp = Math.round((N - sick) * (1 - S.acc)), post = tp / (tp + fp || 1);
      const cols = 100, rows = 100, cs = Math.min((A.w - 20) / cols, (A.h - 110) / rows), x0 = A.x + (A.w - cs * cols) / 2, y0 = A.y + 10;
      // draw: first `sick` cells are sick; among them first tp positive; among healthy, first fp positive
      ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(x0, y0, cs * cols, cs * rows);
      const paint = (from, count, col) => { for (let i = from; i < from + count; i++) { ctx.fillStyle = col; ctx.fillRect(x0 + (i % cols) * cs, y0 + Math.floor(i / cols) * cs, cs - .3, cs - .3); } };
      paint(0, sick, L.rgba(C.rose, .35)); paint(0, tp, C.rose); paint(sick, fp, C.gold);
      const ty = y0 + rows * cs + 22;
      T(`阳性：真患病 ${tp} 人（粉）+ 误判 ${fp} 人（金）`, A.x + A.w / 2, ty, { align: 'center', size: mob ? 11 : 14, color: C.fg });
      T(`P(患病 | 阳性) = ${tp} / ${tp + fp} = ${(post * 100).toFixed(1)}%`, A.x + A.w / 2, ty + (mob ? 22 : 30), { align: 'center', size: mob ? 14 : 19, font: 'mono', color: post < .6 ? C.amber : C.mint });
    }

    function d3(A, t, mob) {
      // 1-D toy: unconditional vs conditional prediction; CFG extrapolates
      const V = L.view({ x: A.x + 10, y: A.y + 40, w: A.w - 20, h: A.h - 120 }, -4, 4, 0, 1.25);
      const uncond = x => .55 * Math.exp(-((x + 1.2) ** 2) / .6) + .45 * Math.exp(-((x - 1.4) ** 2) / .5);
      const cond = x => .25 * Math.exp(-((x + 1.2) ** 2) / .6) + .9 * Math.exp(-((x - 1.4) ** 2) / .5);
      const guided = x => { const u = Math.max(1e-6, uncond(x)), c = Math.max(1e-6, cond(x)); return Math.exp(Math.log(c) + S.cfg * (Math.log(c) - Math.log(u))); };
      const norm = fn => { let s = 0; for (let x = -4; x <= 4; x += .02) s += fn(x); return x => fn(x) / s / .02 * .5; };
      [[norm(uncond), 'rgba(255,255,255,.35)', '没有条件'], [norm(cond), C.ice, '有文字条件'], [norm(guided), C.gold, `CFG w = ${S.cfg.toFixed(1)}`]].forEach(([fn, col, nm], i) => {
        ctx.beginPath(); for (let x = -4; x <= 4; x += .02) { const y = V.Y(Math.min(1.25, fn(x))); x > -4 ? ctx.lineTo(V.X(x), y) : ctx.moveTo(V.X(x), y); } ctx.strokeStyle = col; ctx.lineWidth = i === 2 ? 2.6 : 1.8; ctx.stroke(); ctx.lineWidth = 1;
        T(nm, A.x + 10 + i * (mob ? 100 : 150), A.y + 14, { size: mob ? 10.5 : 13, color: col });
      });
      g.line(ctx, V.x, V.Y(0), V.x + V.w, V.Y(0), 'rgba(255,255,255,.2)', 1);
      T(S.cfg > 5 ? '太强：只剩最符合文字的一小块，多样性没了' : S.cfg < .5 ? '太弱：和没给条件差不多' : '引导把概率推向“更符合文字”的那一边', A.x + A.w / 2, A.y + A.h - 30, { align: 'center', size: mob ? 11 : 14, color: C.fg2 });
    }

    return S;
  },
});
})();
