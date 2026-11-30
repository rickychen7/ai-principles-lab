/* 12 · 从预训练到助手 — running example: 小猫坐在 ___ → a chat question about cats */
(() => {
const L = Lab;
const CAND = [['垫子', 3.0], ['沙发', 2.3], ['窗台', 1.9], ['阳光下', 1.6], ['门口', 1.1], ['月亮', -.8]];
const NOISE = [.4, -.3, .9, -.6, .2, 1.1]; // early-training random preferences (示意)
const lossAt = p => 1.85 + 8.4 / Math.pow(1 + 40 * p, .62);
const wobble = p => .08 * Math.sin(p * 90) * Math.exp(-3 * p) + .025 * Math.sin(p * 413);
const ANS = {
  base: '用一句话介绍狗。\n用一句话介绍兔子。\n用一句话介绍仓鼠。\n用一句话介绍……',
  sft: '猫是一种独立又黏人的小型哺乳动物，最喜欢在温暖柔软的地方打盹。',
};
const PREF = {
  q: '小猫为什么喜欢坐垫子？',
  a: '垫子柔软又保暖，还带着你的气味，会让它觉得安全。',
  b: '因为猫就是喜欢垫子，没有为什么。',
};
const STAGES = [
  { t: '预训练', d: '数十万亿 token', s: '网页 · 书 · 代码', l: '学会语言和知识', share: .9 },
  { t: 'SFT', d: '数万～百万条', s: '“问题 → 好回答”', l: '学会按指令回答', share: .04 },
  { t: '偏好 / RL', d: '数万对比较 · 可验证题', s: '更好 vs 更差 · 对错', l: '更有用、更安全、更会推理', share: .06 },
];

// wrap text into lines of max width
const wrap = (ctx, s, maxW) => {
  const out = []; s.split('\n').forEach(par => { let line = ''; for (const ch of par) { if (ctx.measureText(line + ch).width > maxW && line) { out.push(line); line = ch; } else line += ch; } out.push(line); });
  return out;
};
function bubble(ctx, x, y, w, text, o) {
  const g = L.g; g.font(ctx, o.size, 'sans', 400);
  const lines = wrap(ctx, text, w - 28), lh = o.size * 1.6, h = lines.length * lh + 22;
  const bx = o.right ? x - w : x;
  g.rrect(ctx, bx, y, w, h, 16); ctx.fillStyle = o.fill; ctx.fill(); ctx.strokeStyle = o.stroke; ctx.lineWidth = 1; ctx.stroke();
  lines.forEach((ln, i) => g.text(ctx, ln, bx + 14, y + 11 + lh * (i + .5), { size: o.size, color: o.color || L.C.fg }));
  return h;
}

Lab.chapter('alignment', {
  learn: ['预训练：猜下一个词', 'SFT：学会回答', '偏好：学会更好', '三阶段全景'],
  takeaway: '预训练给了模型知识，SFT 教它好好回答，偏好对齐让它的回答更合人意。三步走完，才是你用的“助手”。',
  steps: [
    {
      title: '预训练：在整个互联网上猜下一个词',
      body: `<p>${Lab.term('pretrain')}不需要人工标注：拿一段文字，遮住下一个词让模型猜，猜错就按${Lab.term('loss', '损失')}调一下${Lab.term('param', '参数')}。重复几万亿次。</p>
             <p>拖动训练进度：一开始它对“小猫坐在___”毫无头绪，慢慢地，“垫子”冒了出来。</p>`,
      key: '损失曲线一路下降，意味着它对“下一个词”越来越有把握。',
      real: 'DeepSeek-V4-Pro 预训练了约 33 万亿个 token；整个训练成本里，这一步占了绝大部分。',
      ui(el, S) {
        S.pSlider = Lab.ui.slider(el, { label: '训练进度', min: 0, max: 1, step: .001, value: S.p, fmt: v => `${(v * 15).toFixed(1)}T token`, onInput: v => { S.p = v; S.playing = false; } });
        Lab.ui.button(Lab.ui.row(el), { label: '从头播放', primary: true, onClick: () => { S.p = 0; S.playing = true; } });
      },
    },
    {
      title: 'SFT：给它看“好回答”长什么样',
      body: `<p>只会续写的模型，看到“用一句话介绍猫。”可能会接着写一串类似的题目——因为网页上的列表就是这样的。</p>
             <p>${Lab.term('sft')}用几万到几百万条人工写好的“问题 → 回答”示范，继续训练同一个模型。它学会的不是新知识，而是<b>对话的格式</b>。</p>`,
      key: '同一个模型，同一份知识；SFT 只改变了它“怎么说”。',
      ui(el, S) { Lab.ui.seg(el, { options: [{ value: 0, label: '只预训练' }, { value: 1, label: 'SFT 之后' }], value: 1, onChange: v => { S.sft = v; S.typed = 0; } }); },
    },
    {
      title: '偏好：两个回答，人选更好的那个',
      body: `<p>SFT 之后，模型能给出好几种都“像样”的回答。这时让人（或更强的模型）比较两个回答，挑出更好的一个。</p>
             <p>${Lab.term('rlhf')}就是把“被选中”的回答概率往上推，“被淘汰”的往下压。每点一次按钮，就是一条偏好数据。</p>`,
      key: '对于数学、代码这类有标准答案的题，可以直接用“对不对”当奖励——这是 GRPO 等方法让模型学会推理的方式。',
      ui(el, S) {
        const r = Lab.ui.row(el);
        Lab.ui.button(r, { label: '人类选 A', primary: true, onClick: () => S.vote(1) });
        Lab.ui.button(r, { label: '人类选 B', onClick: () => S.vote(-1) });
        Lab.ui.button(r, { label: '重置', onClick: () => { S.pref = 0; S.votes = 0; } });
      },
    },
    {
      title: '三步走完，才是你用的助手',
      body: `<p>回头看全景：预训练花掉了几乎全部的算力，造出一个“什么都读过”的模型；后面两步用少得多的数据，把它塑造成一个会对话、讲道理的助手。</p>
             <p>这也是你在 Mac 上能做的事：不必从零预训练，而是拿一个开源模型，用自己的数据做 SFT（第 ${Lab.byId['mac-train'].n} 章）。</p>`,
      key: '知识来自预训练；性格和规矩来自后面两步。',
      real: 'DeepSeek-V4-Pro 还用了 MoE：384 个“专家”FFN，每个 token 只挑 6 个来算，所以 1.6 万亿参数每次只动用 490 亿。',
    },
  ],

  setup(api) {
    const { ctx } = api, C = L.C, g = L.g;
    const S = { p: .62, dp: .62, playing: false, sft: 1, typed: 0, pref: 0, dpref: 0, votes: 0, vis: [0, 0, 0, 0], dProb: CAND.map(() => 0) };
    S.vote = d => { S.pref = L.clamp(S.pref + d * .7, -4, 4); S.votes++; };

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile, step = api.step;
      for (let i = 0; i < 4; i++) S.vis[i] = L.damp(S.vis[i], step === i ? 1 : 0, 5, dt);

      // ---------- step 0: loss curve + sharpening prediction
      if (S.vis[0] > .01) {
        const a0 = S.vis[0];
        if (S.playing) { S.p = Math.min(1, S.p + dt * .16); if (S.p >= 1) S.playing = false; S.pSlider && S.pSlider.set(S.p); }
        S.dp = L.damp(S.dp, S.p, 10, dt);
        ctx.globalAlpha = a0;
        const plot = mob ? { x: A.x + 34, y: A.y + 10, w: A.w - 44, h: A.h * .45 } : { x: A.x + 48, y: A.y + A.h * .14, w: A.w * .5 - 60, h: A.h * .6 };
        const V = L.view(plot, 0, 1, 1.5, 10.5);
        g.axes(ctx, V, { xt: [0, .5, 1], yt: [2, 4, 6, 8, 10], grid: true, fmtx: v => (v * 15) + 'T', xl: '读过的 token', yl: '损失' });
        // full curve faint, travelled part bright
        ctx.beginPath(); for (let k = 0; k <= 200; k++) { const p = k / 200, y = lossAt(p) + wobble(p); k ? ctx.lineTo(V.X(p), V.Y(y)) : ctx.moveTo(V.X(p), V.Y(y)); }
        ctx.strokeStyle = C.fg4; ctx.lineWidth = 1; ctx.stroke();
        ctx.beginPath(); const n = Math.max(1, Math.round(S.dp * 200)); for (let k = 0; k <= n; k++) { const p = k / 200, y = lossAt(p) + wobble(p); k ? ctx.lineTo(V.X(p), V.Y(y)) : ctx.moveTo(V.X(p), V.Y(y)); }
        ctx.strokeStyle = api.A; ctx.lineWidth = 2.2; ctx.stroke();
        const cl = lossAt(S.dp) + wobble(S.dp);
        g.glow(ctx, V.X(S.dp), V.Y(cl), 22, api.A, .6); g.circle(ctx, V.X(S.dp), V.Y(cl), 4, '#fff');
        g.text(ctx, cl.toFixed(2), V.X(S.dp) + 10, V.Y(cl) - 14, { size: 12, font: 'mono', color: C.fg });
        // prediction panel
        const sharp = Math.pow(S.dp, .7);
        const logits = CAND.map((c, i) => c[1] * sharp * 1.4 + NOISE[i] * (1 - sharp) * .8);
        const pr = L.softmax(logits);
        pr.forEach((v, i) => { S.dProb[i] = L.damp(S.dProb[i], v, 9, dt); });
        const px = mob ? A.x : A.x + A.w * .56, pw = mob ? A.w : A.w * .42, py = mob ? plot.y + plot.h + 40 : A.y + A.h * .18;
        g.text(ctx, '小猫坐在 ___', px + (mob ? 0 : 4), py, { size: mob ? 16 : 22, font: 'sc', weight: 500, color: C.fg });
        const rowH = mob ? Math.min(20, (A.y + A.h - py - 20) / CAND.length) : 34, labW = 64, bw = pw - labW - 60;
        CAND.forEach(([w], i) => {
          const y = py + (mob ? 24 : 36) + i * rowH, v = S.dProb[i];
          g.text(ctx, w, px + labW - 10, y + rowH / 2, { align: 'right', size: mob ? 12 : 14, color: C.fg });
          g.rrect(ctx, px + labW, y + rowH * .22, bw, rowH * .56, rowH * .28); ctx.fillStyle = 'rgba(255,255,255,.04)'; ctx.fill();
          g.rrect(ctx, px + labW, y + rowH * .22, Math.max(2, v * bw), rowH * .56, rowH * .28); ctx.fillStyle = L.rgba(api.A, .35 + .6 * v); ctx.fill();
          g.text(ctx, Math.round(v * 100) + '%', px + labW + Math.max(2, v * bw) + 8, y + rowH / 2, { size: 11.5, font: 'mono', color: C.fg3 });
        });
        ctx.globalAlpha = 1;
      }

      // ---------- step 1: chat before / after SFT
      if (S.vis[1] > .01) {
        const a1 = S.vis[1];
        S.typed = Math.min(400, S.typed + dt * 22);
        ctx.globalAlpha = a1;
        const cw = Math.min(A.w, 560), cx = A.x + (A.w - cw) / 2, fs = mob ? 13 : 15;
        let y = A.y + (mob ? 6 : A.h * .2);
        g.text(ctx, S.sft ? 'SFT 之后' : '只预训练（base 模型）', cx, y, { size: 12, color: S.sft ? api.A : C.fg3 }); y += 22;
        y += bubble(ctx, cx + cw, y, Math.min(cw * .7, 300), '用一句话介绍猫。', { size: fs, right: true, fill: L.rgba(api.A, .16), stroke: L.rgba(api.A, .45) }) + 14;
        const full = S.sft ? ANS.sft : ANS.base, shown = full.slice(0, Math.floor(S.typed));
        const caret = Math.floor(S.typed) < full.length && Math.sin(t * 9) > 0 ? '▍' : '';
        y += bubble(ctx, cx, y, cw * .86, shown + caret || ' ', { size: fs, fill: 'rgba(16,19,30,.9)', stroke: S.sft ? L.rgba(api.A, .35) : 'rgba(255,143,163,.35)' }) + 22;
        // training data examples
        if (!mob || y < A.y + A.h - 60) {
          g.text(ctx, 'SFT 训练数据长这样：', cx, y, { size: 12, color: C.fg3 }); y += 14;
          const ex = [['问：把“猫”翻译成英文', '答：cat'], ['问：猫一天睡多久？', '答：大约 12～16 小时。'], ['问：写一句关于猫的诗', '答：一团月光，蜷在窗台上。']];
          const ew = (cw - 16) / 3;
          ex.forEach(([q, a], i) => {
            const ex0 = cx + i * (ew + 8);
            if (mob && i > 1) return;
            const w2 = mob ? (cw - 8) / 2 : ew;
            const exx = mob ? cx + i * (w2 + 8) : ex0;
            g.rrect(ctx, exx, y, w2, 58, 10); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fill(); ctx.strokeStyle = C.hair; ctx.stroke();
            g.font(ctx, 11.5); const ql = wrap(ctx, q, w2 - 16)[0], al = wrap(ctx, a, w2 - 16)[0];
            g.text(ctx, ql, exx + 8, y + 18, { size: 11.5, color: C.fg2 });
            g.text(ctx, al, exx + 8, y + 40, { size: 11.5, color: api.A });
          });
        }
        ctx.globalAlpha = 1;
      }

      // ---------- step 2: preference
      if (S.vis[2] > .01) {
        const a2 = S.vis[2];
        S.dpref = L.damp(S.dpref, S.pref, 4, dt);
        const pA = 1 / (1 + Math.exp(-S.dpref)), pB = 1 - pA;
        ctx.globalAlpha = a2;
        const cw = Math.min(A.w, 620), cx = A.x + (A.w - cw) / 2, fs = mob ? 12.5 : 14.5;
        let y = A.y + (mob ? 4 : A.h * .18);
        y += bubble(ctx, cx + cw, y, Math.min(cw * .7, 300), PREF.q, { size: fs, right: true, fill: L.rgba(api.A, .16), stroke: L.rgba(api.A, .45) }) + 16;
        const colW = mob ? cw : (cw - 16) / 2;
        const drawAns = (label, text, p, x, yy, col) => {
          const h = bubble(ctx, x, yy + 22, colW, text, { size: fs, fill: 'rgba(16,19,30,.9)', stroke: L.rgba(col, .25 + .6 * p) });
          g.text(ctx, label, x + 2, yy + 8, { size: 12.5, weight: 500, color: col });
          // probability meter
          const my = yy + 22 + h + 14;
          g.rrect(ctx, x, my, colW, 8, 4); ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fill();
          g.rrect(ctx, x, my, colW * p, 8, 4); ctx.fillStyle = col; ctx.fill();
          g.text(ctx, `模型写出它的概率 ${Math.round(p * 100)}%`, x, my + 22, { size: 11.5, color: C.fg3 });
          return h + 70;
        };
        if (mob) {
          y += drawAns('回答 A', PREF.a, pA, cx, y, C.mint);
          drawAns('回答 B', PREF.b, pB, cx, y, C.rose);
        } else {
          drawAns('回答 A', PREF.a, pA, cx, y, C.mint);
          const h = drawAns('回答 B', PREF.b, pB, cx + colW + 16, y, C.rose);
          g.text(ctx, S.votes ? `已收集 ${S.votes} 条偏好` : '点“人类选 A”试试', A.x + A.w / 2, y + h + 18, { align: 'center', size: 12.5, color: C.fg3 });
        }
        ctx.globalAlpha = 1;
      }

      // ---------- step 3: three-stage overview
      if (S.vis[3] > .01) {
        const a3 = S.vis[3];
        ctx.globalAlpha = a3;
        const n = 3, gap = mob ? 10 : 26;
        const cw = mob ? A.w : (A.w - gap * 2) / 3, ch = mob ? (A.h - gap * 2) / 3 : Math.min(A.h * .62, 330);
        const y0 = mob ? A.y : A.y + (A.h - ch) / 2;
        const cols = [api.A, api.A2, C.mint];
        STAGES.forEach((st, i) => {
          const x = mob ? A.x : A.x + i * (cw + gap), y = mob ? y0 + i * (ch + gap) : y0;
          g.rrect(ctx, x, y, cw, ch, 18); ctx.fillStyle = 'rgba(14,17,28,.82)'; ctx.fill(); ctx.strokeStyle = L.rgba(cols[i], .4); ctx.lineWidth = 1; ctx.stroke();
          g.glow(ctx, x + cw * .2, y + ch * .2, cw * .6, cols[i], .1);
          g.text(ctx, `0${i + 1}`, x + 18, y + 22, { size: 11, font: 'mono', color: cols[i] });
          g.text(ctx, st.t, x + 18, y + (mob ? 46 : 56), { size: mob ? 18 : 26, font: 'sc', weight: 500, color: C.fg });
          if (mob) {
            g.text(ctx, `${st.d} · ${st.l}`, x + 18, y + 72, { size: 11.5, color: C.fg3 });
          } else {
            g.text(ctx, '数据', x + 18, y + 98, { size: 11, color: C.fg3 }); g.text(ctx, st.d, x + 18, y + 118, { size: 14, color: C.fg });
            g.text(ctx, st.s, x + 18, y + 138, { size: 12, color: C.fg3 });
            g.text(ctx, '学到', x + 18, y + 172, { size: 11, color: C.fg3 }); g.text(ctx, st.l, x + 18, y + 192, { size: 13.5, color: C.fg });
            // compute share bar
            g.text(ctx, '算力占比（示意）', x + 18, y + ch - 46, { size: 11, color: C.fg3 });
            g.rrect(ctx, x + 18, y + ch - 30, cw - 36, 8, 4); ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fill();
            g.rrect(ctx, x + 18, y + ch - 30, Math.max(4, (cw - 36) * st.share), 8, 4); ctx.fillStyle = cols[i]; ctx.fill();
          }
          // flow particles to next stage
          if (i < n - 1) {
            for (let k = 0; k < 3; k++) {
              const u = (t * .6 + k / 3) % 1;
              const fx = mob ? x + cw / 2 : x + cw + gap * u, fy = mob ? y + ch + gap * u : y + ch / 2;
              g.glow(ctx, fx, fy, 6, cols[i], .9);
            }
          }
        });
        ctx.globalAlpha = 1;
      }

      api.cap.textContent = step === 0 ? '损失曲线与候选概率均为示意' : step === 3 ? '三阶段训练 · 示意' : '示意对话';
    };
    return S;
  },
});
})();
