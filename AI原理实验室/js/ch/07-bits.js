/* 编程 · 二进制与整数 — eight switches carried through every step: bits → byte → negative numbers → overflow */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  bit:  { name: '比特 bit', def: '电脑里最小的单位：一个开关，只有 0 和 1 两种状态。', ch: 'bits' },
  byte: { name: '字节 byte', def: '8 个比特。能表示 256 种状态。文件大小、显存大小都按字节算。', ch: 'bits' },
  int8: { name: 'INT8', def: '用 8 个比特存一个整数，范围 −128 到 127。量化推理常用。', ch: 'bits' },
  overflow: { name: '溢出', def: '结果超出了格式能表示的范围。整数会绕回另一头，浮点数会变成无穷大 inf。', ch: 'bits' },
});

const PLACE = [128, 64, 32, 16, 8, 4, 2, 1];

L.chapter('bits', {
  learn: ['一个比特', '位数决定能数多少', '负数怎么存', '溢出'],
  takeaway: '电脑里的每个数都只有固定的几个比特。位数决定了它能表示多少个不同的值——超出去，就会出错。',
  steps: [
    {
      title: '一个开关，就是一个比特',
      body: `<p>电脑里的一切——文字、图片、模型的几十亿个权重——最后都是一串开关，每个开关只有<b>关（0）</b>和<b>开（1）</b>。一个开关叫一个 ${Lab.term('bit')}。</p>
             <p>8 个开关排成一排，叫一个 ${Lab.term('byte')}。从右往左，每一位代表 1、2、4、8……128，打开的位加起来，就是这个数。点下面的开关试试。</p>`,
      key: '二进制和十进制是一回事，只是“满 2 进 1”。8 个比特最多数到 1+2+4+…+128 = 255。',
      ui(el, S) {
        const w = Lab.h('div', 'chips'); el.appendChild(w);
        S.bitBtns = PLACE.map((p, i) => { const b = Lab.h('button', 'chip', String(p)); b.type = 'button'; b.onclick = () => S.setU(S.u ^ p); w.appendChild(b); return b; });
        S.slU = Lab.ui.slider(el, { label: '直接拖到某个数', min: 0, max: 255, step: 1, value: S.u, fmt: v => String(v), onInput: v => S.setU(v) });
        S.setU(S.u);
      },
    },
    {
      title: '位数越多，能表示的数越多',
      body: `<p>每多 1 个比特，能表示的状态就翻一倍：1 位是 2 种，4 位是 16 种，8 位是 256 种，16 位是 65,536 种，32 位约 43 亿种。</p>
             <p>量化里常说的 <b>4-bit</b>，意思是每个权重只能是 16 个值中的一个。</p>`,
      key: '位数 n → 2ⁿ 种状态。省一半位数，能表示的值不是少一半，而是开平方。',
      ui(el, S) {
        Lab.ui.seg(el, { options: [1, 2, 4, 8, 16].map(n => ({ value: n, label: `${n} 位` })), value: S.nb, onChange: v => { S.nb = v; } });
      },
    },
    {
      title: '负数：最高位当成 −128',
      body: `<p>怎么存负数？最常用的办法是：把最高那一位的含义从 +128 改成 <b>−128</b>，其余不变。这叫“补码”。</p>
             <p>于是 8 位整数（${Lab.term('int8')}）的范围是 <b>−128 到 127</b>：最高位一开，就是一个负数。</p>`,
      key: '同样 8 个开关，换一种读法，就从 0~255 变成 −128~127。格式，就是“这串比特该怎么读”的约定。',
      ui(el, S) {
        S.slS = Lab.ui.slider(el, { label: 'INT8 的值', min: -128, max: 127, step: 1, value: S.s, fmt: v => String(v), onInput: v => { S.s = v; } });
      },
      },
    {
      title: '溢出：127 + 1 = −128',
      body: `<p>8 个开关全用完了还要再加，会发生什么？就像汽车里程表从 999999 跳回 000000，INT8 的 127 再加 1，会绕回 <b>−128</b>。这叫 ${Lab.term('overflow')}。</p>
             <p>整数还有一个问题：它存不了小数。0.5、3.14 都没法放进去——下一章的浮点数，就是为此发明的。</p>`,
      key: '格式的位数是固定的。超出范围，电脑不会报错，只会给你一个错得离谱的数。',
      ui(el, S) {
        const r = Lab.ui.row(el);
        Lab.ui.button(r, { label: '+1', primary: true, onClick: () => S.bump(1) });
        Lab.ui.button(r, { label: '+10', onClick: () => S.bump(10) });
        Lab.ui.button(r, { label: '回到 120', onClick: () => { S.o = 120; S.flash = 0; } });
        Lab.ui.code(el, 'import numpy as np\nx = np.int8(127)\nprint(x + np.int8(1))   # -128：溢出，绕回去了');
      },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { u: 0b10110010, nb: 4, s: -42, o: 120, flash: 0, vis: [1, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const dmp = (k, v, dt, l = 10) => (S.d[k] = S.d[k] == null ? v : L.damp(S.d[k], v, l, dt));
    const wrap8 = v => ((v + 128) % 256 + 256) % 256 - 128;

    S.setU = v => { S.u = v; (S.bitBtns || []).forEach((b, i) => b.classList.toggle('on', !!(v & PLACE[i]))); if (S.slU) S.slU.set(v); };
    S.bump = k => { const nv = S.o + k; if (nv > 127) S.flash = 1; S.o = wrap8(nv); };

    // a row of 8 switches
    const switches = (A, bits, y, labels, mob, accent, negTop) => {
      const n = bits.length, sw = Math.min(mob ? 36 : 64, (A.w - 10) / n - 8), gap = mob ? 6 : 12;
      const x0 = A.x + (A.w - (sw * n + gap * (n - 1))) / 2;
      bits.forEach((on, i) => {
        const x = x0 + i * (sw + gap), k = dmp(`sw${y}${i}`, on ? 1 : 0, S.dt);
        const col = negTop && i === 0 ? C.rose : accent;
        if (k > .05) g.glow(ctx, x + sw / 2, y + sw * .7, sw * 1.1, col, .35 * k);
        box(x, y, sw, sw * 1.4, 10, L.rgba(col, .06 + .22 * k), L.rgba(col, .25 + .6 * k), 1.2);
        // knob
        const ky = L.lerp(y + sw * 1.4 - sw * .55, y + sw * .1, k);
        box(x + sw * .14, ky, sw * .72, sw * .45, 8, k > .5 ? L.rgba(col, .9) : 'rgba(255,255,255,.18)');
        T(on ? '1' : '0', x + sw / 2, y + sw * 1.4 + (mob ? 14 : 20), { align: 'center', size: mob ? 13 : 18, font: 'mono', color: on ? C.fg : C.fg4 });
        if (labels) T(labels[i], x + sw / 2, y - (mob ? 10 : 14), { align: 'center', size: mob ? 10 : 12.5, font: 'mono', color: negTop && i === 0 ? C.rose : on ? col : C.fg3 });
      });
      return { x0, sw, gap };
    };

    S.frame = (dt, t) => {
      S.dt = dt;
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [drawByte, drawCount, drawSigned, drawOverflow].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['1 字节 = 8 比特', '2ⁿ 种状态', 'INT8 · 补码', 'INT8 · 溢出绕回'][api.step] || '';
    };

    function drawByte(A, t, mob) {
      const bits = PLACE.map(p => !!(S.u & p));
      const y = A.y + (mob ? 16 : A.h * .22);
      const { x0, sw, gap } = switches(A, bits, y, PLACE.map(String), mob, api.A);
      // sum line
      const parts = PLACE.filter(p => S.u & p);
      const sy = y + sw * 1.4 + (mob ? 34 : 80);
      T(parts.length ? parts.join(' + ') : '全关', A.x + A.w / 2, sy, { align: 'center', size: mob ? 13 : 18, font: 'mono', color: C.fg2 });
      T(`= ${S.u}`, A.x + A.w / 2, sy + (mob ? 32 : 62), { align: 'center', size: mob ? 34 : 56, font: 'serif', color: C.fg });
      T(`二进制 ${S.u.toString(2).padStart(8, '0')} · 十六进制 0x${S.u.toString(16).toUpperCase().padStart(2, '0')}`, A.x + A.w / 2, sy + (mob ? 60 : 112), { align: 'center', size: mob ? 10.5 : 12.5, font: 'mono', color: C.fg3 });
      void x0; void gap;
    }

    function drawCount(A, t, mob, dt) {
      const n = S.nb, N = 2 ** n;
      T(`${n} 位 → 2${'⁰¹²³⁴⁵⁶⁷⁸⁹'[n] || (n === 16 ? '¹⁶' : '')} = ${N.toLocaleString()} 种`, A.x, A.y + 10, { size: mob ? 16 : 24, font: 'serif', color: C.fg });
      const shown = Math.min(N, 256);
      const cols = Math.ceil(Math.sqrt(shown * (A.w / Math.max(1, A.h - 80)))), rows = Math.ceil(shown / cols);
      const cs = Math.min(42, (A.w) / cols, (A.h - 90) / rows);
      const gx = A.x + (A.w - cs * cols) / 2, gy = A.y + 56;
      for (let i = 0; i < shown; i++) {
        const x = gx + (i % cols) * cs, y = gy + Math.floor(i / cols) * cs;
        const k = L.clamp(S.vis[1] * 3 - i / shown, 0, 1);
        box(x + 1.5, y + 1.5, cs - 3, cs - 3, Math.min(6, cs * .2), L.rgba(api.A, .1 + .5 * k * (.6 + .4 * Math.sin(t * 2 + i * .3))));
        if (cs > 30 && N <= 16) T(String(i), x + cs / 2, y + cs / 2, { align: 'center', size: 12, font: 'mono', color: C.fg });
      }
      if (N > 256) T(`（只画了 256 个，实际有 ${N.toLocaleString()} 个）`, A.x + A.w, gy + rows * cs + 18, { align: 'right', size: 11.5, color: C.fg3 });
      const tips = { 1: '一个开关：是 / 否', 2: '4 种', 4: 'INT4 / FP4：每个权重只有 16 种可能', 8: 'INT8 / FP8：256 种', 16: 'FP16 / BF16：65,536 种' };
      T(tips[n], A.x, gy + rows * cs + 18, { size: mob ? 11 : 13, color: api.A });
      void dt;
    }

    function drawSigned(A, t, mob) {
      const v = S.s, u = (v + 256) % 256;
      const bits = PLACE.map(p => !!(u & p));
      const y = A.y + (mob ? 16 : A.h * .22);
      switches(A, bits, y, ['−128', '64', '32', '16', '8', '4', '2', '1'], mob, api.A, true);
      const parts = PLACE.map((p, i) => (u & p) ? (i === 0 ? '−128' : String(p)) : null).filter(Boolean);
      const sw = Math.min(mob ? 36 : 64, (A.w - 10) / 8 - 8), sy = y + sw * 1.4 + (mob ? 34 : 80);
      T(parts.length ? parts.join(' + ').replace('+ −', '− ') : '全关', A.x + A.w / 2, sy, { align: 'center', size: mob ? 12 : 17, font: 'mono', color: C.fg2 });
      T(`= ${v}`, A.x + A.w / 2, sy + (mob ? 32 : 62), { align: 'center', size: mob ? 34 : 56, font: 'serif', color: v < 0 ? C.rose : C.fg });
      // number line
      const ly = sy + (mob ? 66 : 120), lx0 = A.x + 20, lx1 = A.x + A.w - 20, X = n => L.lerp(lx0, lx1, (n + 128) / 255);
      if (ly < A.y + A.h + 10) {
        g.line(ctx, lx0, ly, lx1, ly, 'rgba(255,255,255,.2)', 1);
        [-128, -64, 0, 64, 127].forEach(n => { g.line(ctx, X(n), ly - 5, X(n), ly + 5, C.fg4, 1); T(String(n), X(n), ly + 18, { align: 'center', size: 10.5, font: 'mono', color: C.fg3 }); });
        g.glow(ctx, X(v), ly, 16, v < 0 ? C.rose : api.A, .6); g.circle(ctx, X(v), ly, 5, C.fg);
      }
    }

    function drawOverflow(A, t, mob, dt) {
      S.flash = Math.max(0, S.flash - dt * .7);
      const cx = A.x + A.w / 2, cy = A.y + A.h * .48, R = Math.min(A.w, A.h) * (mob ? .36 : .36);
      // wheel of 256 values
      for (let i = 0; i < 256; i++) {
        const v = i - 128, a = -Math.PI / 2 + (i / 256) * Math.PI * 2;
        const near = Math.abs(wrap8(v - S.o)) < 4;
        const x1 = cx + Math.cos(a) * R, y1 = cy + Math.sin(a) * R, x2 = cx + Math.cos(a) * (R - (v % 16 === 0 ? 14 : 6)), y2 = cy + Math.sin(a) * (R - (v % 16 === 0 ? 14 : 6));
        g.line(ctx, x1, y1, x2, y2, v < 0 ? L.rgba(C.rose, near ? .9 : .35) : L.rgba(api.A, near ? .9 : .35), near ? 2 : 1);
      }
      // seam between 127 and -128
      const sa = -Math.PI / 2;
      g.line(ctx, cx + Math.cos(sa) * (R + 4), cy + Math.sin(sa) * (R + 4), cx + Math.cos(sa) * (R + 24), cy + Math.sin(sa) * (R + 24), C.gold, 2);
      T('127 | −128', cx, cy - R - 34, { align: 'center', size: mob ? 11 : 13, font: 'mono', color: C.gold });
      if (!mob) { T('0', cx, cy + R + 22, { align: 'center', size: 12, font: 'mono', color: C.fg3 }); T('正数', cx + R + 14, cy, { size: 12, color: api.A }); T('负数', cx - R - 14, cy, { align: 'right', size: 12, color: C.rose }); }
      const target = ((S.o + 128) / 256) * Math.PI * 2 - Math.PI / 2;
      let cur = S.d.ang == null ? target : S.d.ang;
      let diff = target - cur; while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
      S.d.ang = cur + diff * (1 - Math.exp(-10 * dt));
      const px = cx + Math.cos(S.d.ang) * (R - 22), py = cy + Math.sin(S.d.ang) * (R - 22);
      g.line(ctx, cx, cy, px, py, L.rgba(S.o < 0 ? C.rose : api.A, .8), 2);
      g.glow(ctx, px, py, 18, S.o < 0 ? C.rose : api.A, .6); g.circle(ctx, px, py, 5, C.fg);
      T(String(S.o), cx, cy, { align: 'center', size: mob ? 34 : 54, font: 'serif', color: S.o < 0 ? C.rose : C.fg });
      if (S.flash > 0) T('溢出！绕回去了', cx, cy + (mob ? 34 : 50), { align: 'center', size: mob ? 13 : 16, color: L.rgba(C.gold, Math.min(1, S.flash * 1.5)) });
    }

    return S;
  },
});
})();
