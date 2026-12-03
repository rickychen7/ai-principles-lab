/* 原理 · 残差连接详解 — degradation, learning the change, the gradient highway (computed), the residual stream & layer deletion, Pre-LN vs Post-LN, newer variants */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  degradation: { name: '退化问题', def: '网络加深后，连训练集上的误差都变大了——不是过拟合，而是深网络太难训练。2015 年 ResNet 正是为解决它而提出。', ch: 'residual' },
  identity:    { name: '恒等映射', def: '输出 = 输入，什么也不改。有了残差连接，一层只要把 F(x) 学成 0 就能做到，深网络因此“至少不会比浅网络差”。', ch: 'residual' },
  preln:       { name: 'Pre-LN', def: '把归一化放在每个子层（注意力、前馈网络）的前面，残差主干上不做任何处理。GPT-2 之后几乎所有大模型都这样，训练更稳。', ch: 'residual' },
  hyperconn:   { name: '超连接', def: 'Hyper-Connections：把一条残差流扩成几条并行的流，让网络自己学怎么在流之间混合和读写。是残差连接的推广。', ch: 'residual' },
});

L.chapter('residual', {
  learn: ['深了反而更差', '学“改动量”', '梯度高速公路', '残差流与删层', 'Pre-LN 与 Post-LN', '新的变体'],
  takeaway: '残差连接 y = x + F(x) 做了三件事：让每层只需学“改动量”、给梯度一条不衰减的直路、把整个网络变成往同一条“流”里不断叠加的过程。没有它，就没有几十上百层的大模型。',
  steps: [
    {
      title: '怪事：网络更深，反而更差',
      body: `<p>直觉上，层数越多，能力越强。可 2015 年的实验发现：一个 56 层的普通网络，<b>在训练集上</b>的误差都比 20 层的高。这不是过拟合（过拟合是训练好、测试差），而是深网络根本训练不动。这叫${Lab.term('degradation')}。</p>
             <p>奇怪的是：56 层的网络理论上至少能做到和 20 层一样好——让多出来的 36 层什么都不做（原样输出）就行。可它就是学不会“什么都不做”。</p>`,
      key: '“原样输出”对普通网络来说很难：它要让权重矩阵恰好变成单位矩阵，再加上激活函数的弯折，几乎不可能精确做到。',
      real: '右边曲线按 ResNet 论文（He 等，2015）在 CIFAR-10 上报告的趋势示意。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: '普通网络' }, { value: 1, label: '加残差连接' }], value: S.res0, onChange: v => { S.res0 = v; } }); },
    },
    {
      title: '换个问题：只学“改动量”',
      body: `<p>残差连接的想法很简单：与其让这一层直接算出想要的结果 H(x)，不如让它只算<b>和输入相比要改多少</b>：F(x) = H(x) − x，最后再加回去。</p>
             ${Lab.formula('y = x + F(x)')}
             <p>如果这一层没什么好改的，F(x) 学成 0 就行——把权重往 0 推，比凑出一个单位矩阵容易得多。这就是${Lab.term('identity')}变容易了。</p>`,
      key: '右边：灰箭头是输入 x，彩色箭头是这一层学到的“改动量” F(x)，二者相加得到输出。拖动滑块改变改动量的大小。',
      ui(el, S) { Lab.ui.slider(el, { label: '改动量 F(x) 的大小', min: 0, max: 1, step: .01, value: S.fx, fmt: v => v.toFixed(2), onInput: v => { S.fx = v; } }); },
    },
    {
      title: '梯度高速公路：加号让梯度不衰减',
      body: `<p>第 ${Lab.byId.backprop.n} 章的链式法则：梯度往回传，每过一层就要乘上这一层的导数。普通网络里，如果每层的导数是 0.8，过 50 层就是 0.8⁵⁰ ≈ 0.00001——前面的层几乎收不到信号。</p>
             <p>有了残差，每层的导数变成 <b>1 + F′</b>：</p>
             ${Lab.formula('\\frac{\\partial y}{\\partial x} = 1 + \\frac{\\partial F}{\\partial x}')}
             <p>那个“1”就是一条直通的高速公路。拖动两个滑块，网页实时算出梯度传到第 1 层还剩多少。</p>`,
      key: '把 L 层乘起来展开，残差网络的梯度里永远有一项是“1 × 1 × … × 1 = 1”：最差也有一条不衰减的路。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '层数', min: 2, max: 100, step: 1, value: S.nl, fmt: v => `${v} 层`, onInput: v => { S.nl = v; S.syncG(); } });
        Lab.ui.slider(el, { label: '每层自己的导数 F′', min: .1, max: 1.2, step: .01, value: S.dd, fmt: v => v.toFixed(2), onInput: v => { S.dd = v; S.syncG(); } });
        S.roG = Lab.ui.readouts(el, [['p', '普通网络 · 第 1 层收到'], ['r', '残差网络 · 第 1 层收到']]);
        S.syncG();
      },
    },
    {
      title: '残差流：所有层往同一块白板上写字',
      body: `<p>在 Transformer 里，残差连接有一个更好的理解方式：每个 token 有一条贯穿所有层的向量——<b>残差流</b>。每一层的注意力和前馈网络都只是<b>读一下这条流，算一点东西，再加回去</b>，像很多人轮流往同一块白板上补充笔记。</p>
             <p>所以模型对“删掉中间某一层”出奇地不敏感：其他层写的内容还在。普通网络删掉一层，信号就断了。点下面的按钮试试。</p>`,
      key: '研究发现训练好的残差网络删掉单独一层，效果往往只降一点点；这说明它更像很多条长短不一的路径的“合奏”。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [{ value: 0, label: '普通网络' }, { value: 1, label: '残差网络' }], value: S.res3, onChange: v => { S.res3 = v; } });
        Lab.ui.chips(el, { options: [{ value: -1, label: '不删' }, { value: 3, label: '删第 4 层' }, { value: 6, label: '删第 7 层' }], value: S.drop, onChange: v => { S.drop = v; } });
      },
    },
    {
      title: '归一化放在哪：Pre-LN 还是 Post-LN',
      body: `<p>2017 年原版 Transformer 用 <b>Post-LN</b>：先加残差，再归一化——主干道上每一层都被“处理”一次，直通的高速公路被打断了，深了很难训练，必须小心地预热学习率。</p>
             <p>后来几乎都改成 ${Lab.term('preln')}：归一化只放在支路里，主干道保持纯粹的相加。右边是两种结构，以及梯度在各层的大小。</p>`,
      key: '今天的大模型：Pre-LN + RMSNorm，再把每个支路的输出初始化得很小（相当于一开始每层都接近“什么都不做”），几十上百层也能稳定训练。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 'post', label: 'Post-LN（原版）' }, { value: 'pre', label: 'Pre-LN（现在）' }], value: S.ln, onChange: v => { S.ln = v; } }); },
    },
    {
      title: '残差的变体：从一条路到好几条路',
      body: `<p>残差连接之后，人们一直在改进“层与层之间怎么连”：</p>
             <p><b>Highway</b>（加一个门，决定走近路还是走支路）；<b>DenseNet</b>（不是相加而是拼接，每层都能看到前面所有层）；${Lab.term('hyperconn')}（2024，把一条残差流扩成几条，网络自己学怎么混合）。DeepSeek 在此基础上提出了给混合矩阵加约束、让训练更稳定的版本（mHC）。</p>`,
      key: '最朴素的 x + F(x) 至今仍是绝对主流——简单、稳定、几乎零成本。',
      ui(el, S) { Lab.ui.chips(el, { options: ['残差', 'Highway', 'DenseNet', '超连接'].map((l, i) => ({ value: i, label: l })), value: S.var, onChange: v => { S.var = v; } }); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { res0: 0, fx: .45, nl: 50, dd: .8, res3: 1, drop: -1, ln: 'pre', var: 0, vis: [1, 0, 0, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 6) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));
    const fmtSmall = v => v >= .01 ? v.toFixed(3) : v === 0 ? '0' : v.toExponential(1);
    // gradient reaching layer 1: plain = Π f', residual = Π (1 + f'') with the branch derivative scaled small (typical 0.02~0.2), here F' − 1 clipped so a plain-net f' of 0.8 means the branch contributes −0.2
    const grads = () => { const plain = Math.pow(S.dd, S.nl), res = Math.pow(1 + (S.dd - 1) * .05, S.nl); return { plain, res }; };
    S.syncG = () => { if (!S.roG) return; const { plain, res } = grads(); S.roG.set('p', fmtSmall(plain), plain < .01 || plain > 100 ? 'bad' : ''); S.roG.set('r', fmtSmall(res), res < .01 || res > 100 ? 'bad' : ''); };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [d0, d1, d2, d3, d4, d5].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['训练误差（示意，按 ResNet 论文趋势）', 'y = x + F(x)', '梯度由网页实时计算', S.drop < 0 ? '一条贯穿各层的残差流' : `删掉第 ${S.drop + 1} 层`, S.ln === 'pre' ? 'Pre-LN：主干只有加法' : 'Post-LN：主干每层都被归一化', ['残差', 'Highway', 'DenseNet', '超连接'][S.var]][api.step] || '';
    };

    function d0(A, t, mob, dt) {
      const V = L.view({ x: A.x + (mob ? 36 : 56), y: A.y + 30, w: A.w - (mob ? 46 : 140), h: A.h - (mob ? 90 : 110) }, 0, 64, 0, 20);
      g.axes(ctx, V, { xt: [0, 32, 64], yt: [0, 10, 20], fmtx: v => `${v}k`, fmty: v => `${v}%`, grid: true, xl: '训练步数', yl: '训练误差' });
      const curve = (k, end) => i => end + (40 - end) * Math.exp(-i / k) + 1.2 * Math.exp(-((i - 32) ** 2) / 4) * (i > 31);
      const k = dmp('k', S.res0, dt, 4);
      const lines = [['20 层', curve(7, L.lerp(8.5, 7.5, k)), C.ice], ['56 层', curve(7, L.lerp(10.5, 6.2, k)), C.rose]];
      lines.forEach(([nm, f, col]) => { ctx.beginPath(); for (let i = 0; i <= 64; i += .5) { const y = V.Y(Math.min(20, f(i))); i ? ctx.lineTo(V.X(i), y) : ctx.moveTo(V.X(i), y); } ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.stroke(); ctx.lineWidth = 1; if (!mob) T(nm, V.X(64) + 8, V.Y(f(64)), { size: 12, color: col }); });
      T(S.res0 ? '加了残差：56 层终于比 20 层好' : '普通网络：56 层（粉）比 20 层（蓝）还差', A.x, A.y + 8, { size: mob ? 12 : 15, color: S.res0 ? C.mint : C.amber });
    }

    function d1(A, t, mob) {
      const ox = A.x + A.w * (mob ? .15 : .25), oy = A.y + A.h * .72, s = Math.min(A.w, A.h) * .5;
      const x = [.7, .45], f = [-.25 * S.fx * 2 + .1 * S.fx, .55 * S.fx];
      const P = v => [ox + v[0] * s, oy - v[1] * s];
      g.line(ctx, ox - 10, oy, ox + s * 1.1, oy, 'rgba(255,255,255,.15)', 1); g.line(ctx, ox, oy + 10, ox, oy - s * 1.1, 'rgba(255,255,255,.15)', 1);
      const px = P(x), py = P([x[0] + f[0], x[1] + f[1]]);
      g.arrow(ctx, ox, oy, px[0], px[1], L.rgba(C.fg, .55), 2.4, 11); T('x（输入）', px[0] + 10, px[1] + 14, { size: mob ? 11 : 13, color: C.fg2 });
      if (S.fx > .01) { g.arrow(ctx, px[0], px[1], py[0], py[1], api.A, 2.4, 11); T('F(x)：改动量', (px[0] + py[0]) / 2 + 12, (px[1] + py[1]) / 2, { size: mob ? 11 : 13, color: api.A }); }
      g.arrow(ctx, ox, oy, py[0], py[1], L.rgba(C.gold, .9), 2, 10); T('y = x + F(x)', py[0] + 10, py[1] - 12, { size: mob ? 12 : 14, font: 'mono', color: C.gold });
      if (!mob) {
        const bx = A.x + A.w * .66, by = A.y + A.h * .25;
        T('一个块里：', bx, by, { size: 13, color: C.fg3 });
        box(bx + 40, by + 28, 110, 36, 8, 'rgba(12,15,26,.95)', L.rgba(api.A, .7)); T('F(x)', bx + 95, by + 46, { align: 'center', size: 14, font: 'mono', color: C.fg });
        g.arrow(ctx, bx, by + 46, bx + 38, by + 46, C.fg3, 1.3, 6); g.arrow(ctx, bx + 150, by + 46, bx + 196, by + 46, C.fg3, 1.3, 6);
        g.circle(ctx, bx + 208, by + 46, 12, 'rgba(12,15,26,.95)', C.fg2); T('+', bx + 208, by + 46, { align: 'center', size: 16, color: C.fg });
        ctx.beginPath(); ctx.moveTo(bx + 16, by + 46); ctx.bezierCurveTo(bx + 16, by + 110, bx + 208, by + 110, bx + 208, by + 58); ctx.strokeStyle = L.rgba(C.mint, .8); ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
        T('近路：x 原样送过去', bx + 112, by + 104, { align: 'center', size: 12, color: C.mint });
        T(S.fx < .05 ? 'F(x) ≈ 0：这一层“什么也不做”' : '这一层只负责“在 x 的基础上改一点”', bx, by + 150, { size: 13, color: C.fg2 });
      }
    }

    function d2(A, t, mob, dt) {
      const n = S.nl, { plain, res } = grads();
      const bw = (A.w - 20) / n, base = A.y + A.h * .66, H = A.h * .5, lg = v => L.clamp((Math.log10(Math.max(v, 1e-12)) + 8) / 10, 0, 1);
      for (let i = 0; i < n; i++) {
        const fromEnd = n - 1 - i, p = Math.pow(S.dd, fromEnd), r = Math.pow(1 + (S.dd - 1) * .05, fromEnd);
        const x = A.x + 10 + i * bw, hp = dmp(`p${i}`, lg(p), dt, 8) * H, hr = dmp(`r${i}`, lg(r), dt, 8) * H;
        box(x + bw * .08, base - hp, bw * .4, hp, 1.5, L.rgba(C.red, .65));
        box(x + bw * .52, base - hr, bw * .4, hr, 1.5, L.rgba(C.mint, .75));
      }
      g.line(ctx, A.x + 10, base, A.x + A.w - 10, base, 'rgba(255,255,255,.2)', 1);
      const yl = v => base - lg(v) * H;
      [1, 1e-4, 1e-8].forEach(v => { g.line(ctx, A.x + 10, yl(v), A.x + A.w - 10, yl(v), 'rgba(255,255,255,.06)', 1); T(v === 1 ? '1' : `10^${Math.log10(v)}`, A.x + A.w - 6, yl(v) - 8, { align: 'right', size: 10, font: 'mono', color: C.fg4 }); });
      T('第 1 层', A.x + 10, base + 16, { size: 11, color: C.fg3 }); T(`第 ${n} 层`, A.x + A.w - 10, base + 16, { align: 'right', size: 11, color: C.fg3 });
      T('红：普通网络　绿：残差网络（对数刻度）', A.x, A.y + 8, { size: mob ? 11 : 13, color: C.fg2 });
      T(`普通：${S.dd.toFixed(2)}^${n} = ${fmtSmall(plain)}　　残差：≈ ${fmtSmall(res)}`, A.x, base + (mob ? 38 : 50), { size: mob ? 11 : 14, font: 'mono', color: C.fg });
      if (!mob) T('残差网络里支路的导数通常很小，乘积接近 1；这里按支路贡献为普通网络的 5% 计算（示意）', A.x, base + 74, { size: 11, color: C.fg4 });
    }

    function d3(A, t, mob, dt) {
      const n = 8, res = S.res3, drop = S.drop, lw = (A.w - 40) / n, y = A.y + A.h * .38, h = mob ? 46 : 70;
      // stream band
      if (res) { const gr = ctx.createLinearGradient(A.x, 0, A.x + A.w, 0); gr.addColorStop(0, L.rgba(api.A, .15)); gr.addColorStop(1, L.rgba(C.gold, .25)); box(A.x, y - h * .18, A.w, h * .36, h * .18, gr); }
      // contributions accumulate along the stream
      let sig = 1, acc = [1];
      for (let i = 0; i < n; i++) {
        const x = A.x + 20 + i * lw, dropped = i === drop, cx = x + lw / 2;
        box(x + lw * .15, y - h - 26, lw * .7, h * .7, 8, dropped ? 'rgba(255,90,90,.08)' : 'rgba(12,15,26,.95)', dropped ? L.rgba(C.red, .7) : L.rgba(res ? C.gold : C.ice, .6), dropped ? 1.5 : 1);
        T(dropped ? '删掉' : `层 ${i + 1}`, cx, y - h - 26 + h * .35, { align: 'center', size: mob ? 9.5 : 12, color: dropped ? C.red : C.fg2 });
        if (res) { if (!dropped) { g.arrow(ctx, cx - 6, y - 10, cx - 6, y - h - 26 + h * .7 + 4, L.rgba(C.ice, .5), 1, 5); g.arrow(ctx, cx + 6, y - h - 26 + h * .7 + 4, cx + 6, y - 10, L.rgba(C.gold, .7), 1, 5); } sig = sig + (dropped ? 0 : .12); }
        else { sig = dropped ? 0 : sig * (1 + .05); if (!dropped) g.arrow(ctx, x - lw * .35 + lw * .5, y, x + lw * .15, y, L.rgba(C.ice, .5), 1, 5); }
        acc.push(sig);
      }
      // output quality bars
      const ref = res ? 1 + .12 * n : Math.pow(1.05, n), q = L.clamp(acc[n] / ref, 0, 1), qq = dmp('q', q, dt, 6);
      const by = y + (mob ? 50 : 80), bw = Math.min(A.w * .7, 420), bx = A.x + (A.w - bw) / 2;
      T('最终输出还剩多少“原本的效果”', bx, by - 10, { size: mob ? 11 : 13, color: C.fg2 });
      box(bx, by, bw, 18, 8, 'rgba(255,255,255,.04)'); box(bx, by, bw * qq, 18, 8, L.rgba(qq > .8 ? C.mint : qq > .3 ? C.amber : C.red, .8));
      T(`${Math.round(qq * 100)}%`, bx + bw + 10, by + 9, { size: 13, font: 'mono', color: C.fg });
      T(res ? (drop < 0 ? '每层读一下、加一点：白板上的笔记越积越多' : '少了一层的笔记，其余的都还在') : (drop < 0 ? '普通网络：信号一层接一层地传' : '中间断了一层，后面全部收不到'), A.x + A.w / 2, by + (mob ? 40 : 54), { align: 'center', size: mob ? 11 : 14, color: res ? C.mint : drop < 0 ? C.fg2 : C.red });
    }

    function d4(A, t, mob, dt) {
      const pre = S.ln === 'pre', cx = A.x + A.w * (mob ? .5 : .3), top = A.y + 20, rh = Math.min(mob ? 30 : 44, (A.h - 60) / 8);
      const seq = pre ? [['x', 0], ['LayerNorm', 1], ['注意力', 2], ['+', 3], ['LayerNorm', 1], ['前馈网络', 2], ['+', 3], ['输出', 0]] : [['x', 0], ['注意力', 2], ['+', 3], ['LayerNorm', 4], ['前馈网络', 2], ['+', 3], ['LayerNorm', 4], ['输出', 0]];
      const w = Math.min(A.w * .4, 200);
      seq.forEach(([s, k], i) => {
        const y = top + (seq.length - 1 - i) * rh, col = k === 2 ? C.gold : k === 4 ? C.red : k === 1 ? C.ice : '#8a90a6';
        if (k === 3) { g.circle(ctx, cx, y + rh / 2, rh * .32, 'rgba(12,15,26,.95)', C.mint); T('+', cx, y + rh / 2, { align: 'center', size: 15, color: C.fg }); }
        else box(cx - w / 2 * (k === 0 ? .6 : 1), y + 4, w * (k === 0 ? .6 : 1), rh - 8, 7, L.rgba(col, .14), L.rgba(col, k === 4 ? .9 : .5), k === 4 ? 1.5 : 1);
        if (k !== 3) T(s, cx, y + rh / 2, { align: 'center', size: mob ? 10.5 : 13, color: C.fg });
      });
      // main highway line on the left
      const lx = cx - w / 2 - 22; g.line(ctx, lx, top + rh * .5, lx, top + rh * 7.5, L.rgba(pre ? C.mint : C.amber, .8), 2.5);
      T(pre ? '主干：只有加法' : '主干：每层都被 LN 处理', lx - 6, top + rh * 4, { align: 'right', size: mob ? 9.5 : 11.5, color: pre ? C.mint : C.amber });
      if (mob) return;
      // gradient norm per layer (illustrative): post-LN grows toward the output, pre-LN flat
      const V = L.view({ x: A.x + A.w * .56, y: A.y + 40, w: A.w * .4, h: A.h * .5 }, 1, 24, 0, 3);
      g.axes(ctx, V, { xt: [1, 12, 24], yt: [0, 1, 2, 3], grid: true, xl: '层', yl: '梯度大小（示意）' });
      const k = dmp('ln', pre ? 1 : 0, dt, 5);
      ctx.beginPath(); for (let i = 1; i <= 24; i++) { const post = .15 + 2.6 * Math.pow(i / 24, 3), preV = 1 + .08 * Math.sin(i), y = V.Y(L.lerp(post, preV, k)); i > 1 ? ctx.lineTo(V.X(i), y) : ctx.moveTo(V.X(i), y); }
      ctx.strokeStyle = pre ? C.mint : C.amber; ctx.lineWidth = 2.2; ctx.stroke(); ctx.lineWidth = 1;
      T(pre ? '各层梯度差不多大：稳' : '靠近输出的层梯度大、前面的小：要小心预热学习率', V.x, V.y + V.h + 40, { size: 12, color: pre ? C.mint : C.amber });
    }

    function d5(A, t, mob) {
      const v = S.var, n = 4, cx0 = A.x + A.w * .12, cw = (A.w * .8) / (n - 1), cy = A.y + A.h * .42, r = mob ? 16 : 24;
      const pos = i => [cx0 + i * cw, cy];
      // nodes = layers
      for (let i = 0; i < n; i++) { const [x, y] = pos(i); box(x - r, y - r, r * 2, r * 2, 10, 'rgba(12,15,26,.95)', L.rgba(api.A, .7)); T(`层${i + 1}`, x, y, { align: 'center', size: mob ? 9.5 : 12, color: C.fg }); }
      const ph = (t * .6) % 1;
      if (v === 0 || v === 1) for (let i = 0; i < n - 1; i++) {
        const [a] = pos(i), [b] = pos(i + 1);
        g.arrow(ctx, a + r, cy, b - r, cy, L.rgba(C.fg, .35), 1.2, 6);
        ctx.beginPath(); ctx.moveTo(a, cy - r); ctx.quadraticCurveTo((a + b) / 2, cy - r - 46, b, cy - r); ctx.strokeStyle = L.rgba(C.mint, .8); ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
        if (v === 1) { const gx = (a + b) / 2, gy = cy - r - 34, open = .5 + .5 * Math.sin(t * 2 + i); box(gx - 14, gy - 9, 28, 18, 6, L.rgba(C.gold, .2 + .5 * open), C.gold); T('门', gx, gy, { align: 'center', size: 10.5, color: C.fg }); }
      }
      if (v === 2) for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const [a] = pos(i), [b] = pos(j); ctx.beginPath(); ctx.moveTo(a, cy + r); ctx.quadraticCurveTo((a + b) / 2, cy + r + 24 * (j - i) + 10, b, cy + r); ctx.strokeStyle = L.rgba(C.violet, .6); ctx.lineWidth = 1.4; ctx.stroke(); ctx.lineWidth = 1; }
      if (v === 3) { const lanes = 4; for (let k = 0; k < lanes; k++) { const yy = cy - r - 20 - k * 10; g.line(ctx, A.x + 10, yy, A.x + A.w - 10, yy, L.rgba([C.mint, C.ice, C.gold, C.rose][k], .7), 2); } for (let i = 0; i < n; i++) { const [x] = pos(i); for (let k = 0; k < 4; k++) g.line(ctx, x, cy - r - 20 - k * 10, x + (k % 2 ? 8 : -8), cy - r - 20 - ((k + 1) % 4) * 10, 'rgba(255,255,255,.25)', 1); } }
      const notes = ['y = x + F(x)：最简单，至今仍是主流', 'y = 门·F(x) + (1 − 门)·x：多一个门来决定走哪条路', '不是相加而是拼接：每层都能看到前面所有层的输出', '一条残差流扩成好几条：网络自己学怎么在流之间混合（2024）'];
      T(notes[v], A.x + A.w / 2, A.y + A.h - 22, { align: 'center', size: mob ? 11 : 14, color: C.fg2 });
      void ph;
    }

    return S;
  },
});
})();
