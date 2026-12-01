/* 编程 · 浮点数 — scientific notation in binary: sign · exponent · mantissa, uneven grid, 0.1 + 0.2 */
(() => {
const L = window.Lab, C = L.C, g = L.g;

const add = m => L.defineTerms(Object.fromEntries(Object.entries(m).filter(([k]) => !L.glossary[k])));
add({
  float:    { name: '浮点数', def: '电脑存小数的办法：二进制的科学计数法。一个数 = 符号 × 1.尾数 × 2^指数。', ch: 'float' },
  exponent: { name: '指数位', def: '浮点数里管“大小”的那几位。位数越多，能表示的范围越大（越大、越小的数都能存）。', ch: 'float' },
  mantissa: { name: '尾数位', def: '浮点数里管“准度”的那几位。位数越多，有效数字越多，相邻两个数挨得越近。', ch: 'float' },
});

const PRESETS = [1, 0.5, 3.14159, -2.5, 0.1, 1000000, 1e-6];
const f32bits = x => { const dv = new DataView(new ArrayBuffer(4)); dv.setFloat32(0, x); return dv.getUint32(0); };

L.chapter('float', {
  learn: ['科学计数法', 'FP32 的 32 个格子', '数轴上的格子不均匀', '0.1 + 0.2 ≠ 0.3'],
  takeaway: '浮点数 = 符号 + 指数 + 尾数。指数管范围，尾数管准度；位数固定，所以大多数小数都只能存个近似值。',
  steps: [
    {
      title: '科学计数法：一段管大小，一段管准度',
      body: `<p>化学课上写阿伏伽德罗常数：<b>6.02 × 10²³</b>。前面的 6.02 是有效数字，决定准不准；后面的 10²³ 是指数，决定有多大。</p>
             <p>电脑用的是同一个办法，只不过底数是 2：<b>1.尾数 × 2^指数</b>。这就是 ${Lab.term('float')}——小数点的位置可以“浮动”。</p>`,
      key: '一个数总能写成 1.xxx × 2ⁿ。电脑只需要记住 xxx（尾数）和 n（指数），再加一位正负号。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '换一个数', min: -3, max: 5, step: .01, value: S.lg, fmt: v => L.fp.fmt(+(10 ** v).toPrecision(4)), onInput: v => { S.lg = v; } });
      },
    },
    {
      title: 'FP32：32 个格子分三段',
      body: `<p>最常用的 32 位浮点数 FP32，把 32 个比特分成三段：<b>1 位符号</b>（正负），<b>8 位</b>${Lab.term('exponent')}（大小），<b>23 位</b>${Lab.term('mantissa')}（准度）。</p>
             <p>选一个数，看它在内存里长什么样。0.1 的尾数是一串没完没了的 1100——存不下，只能截断。</p>`,
      key: '指数位越多，能表示的范围越大；尾数位越多，精度越高。下一章的各种格式，就是在这两者之间分配比特。',
      ui(el, S) {
        S.chP = Lab.ui.chips(el, { options: PRESETS.map((v, i) => ({ value: i, label: String(v) })), value: S.pi, onChange: v => { S.pi = v; } });
      },
    },
    {
      title: '数轴上的格子：离 0 越远越稀',
      body: `<p>尾数位固定，意味着<b>每一段 [2ⁿ, 2ⁿ⁺¹) 里能表示的数一样多</b>。1 到 2 之间有多少个，1024 到 2048 之间也有多少个——所以越往外，格子间距越大。</p>
             <p>右边是 8 位浮点数 FP8 E4M3 的全部正数（共 126 个）。拉近看：靠近 0 挤成一团，靠近 448 每格差 32。</p>`,
      key: '浮点数的误差是“相对”的：小数字差得少，大数字差得多，但百分比差不多。',
      ui(el, S) {
        Lab.ui.slider(el, { label: '看到多远', min: 0, max: 1, step: .01, value: S.zoom, fmt: v => `0 ~ ${+(448 * 2 ** (-(1 - v) * 9)).toPrecision(3)}`, onInput: v => { S.zoom = v; } });
      },
    },
    {
      title: '为什么 0.1 + 0.2 ≠ 0.3',
      body: `<p>十进制里 1/3 = 0.3333… 写不完；二进制里，<b>0.1 也写不完</b>：0.000110011001100…，1100 无限循环。</p>
             <p>存进 64 位浮点数，只能在第 52 位尾数处截断。0.1 和 0.2 各差一点点，加起来就成了 0.30000000000000004。</p>`,
      key: '这不是 bug，是所有用二进制浮点数的电脑共有的性质。所以比较两个小数时，要看“差得够不够小”，而不是“是否相等”。',
      ui(el) { Lab.ui.code(el, 'print(0.1 + 0.2)          # 0.30000000000000004\nprint(0.1 + 0.2 == 0.3)   # False\nimport math\nprint(math.isclose(0.1 + 0.2, 0.3))  # True'); },
    },
  ],

  setup(api) {
    const { ctx } = api;
    const S = { lg: Math.log10(6.5), pi: 4, zoom: .55, vis: [1, 0, 0, 0], d: {} };
    const T = (s, x, y, o = {}) => { const a = ctx.globalAlpha; g.text(ctx, s, x, y, { ...o, alpha: a * (o.alpha == null ? 1 : o.alpha) }); ctx.globalAlpha = a; };
    const box = (x, y, w, h, r, fill, stroke, lw = 1) => { g.rrect(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } };
    const SG = C.rose, EX = C.gold, MA = C.cyan;
    const E4u = [];   // every positive FP8 E4M3 value
    { const f = L.fp.byId.e4m3; for (let m = 1; m < 8; m++) E4u.push(m / 8 * 2 ** f.emin); for (let e = f.emin; e <= f.emax; e++) for (let m = 0; m < 8; m++) { const v = (1 + m / 8) * 2 ** e; if (v <= f.max) E4u.push(v); } }

    S.frame = (dt, t) => {
      const A = api.area, mob = api.mobile;
      S.vis = S.vis.map((v, i) => L.damp(v, i === api.step ? 1 : 0, 9, dt));
      [drawSci, drawBits, drawGrid, drawPoint1].forEach((f, i) => { if (S.vis[i] > .02) { ctx.globalAlpha = S.vis[i]; f(A, t, mob, dt); ctx.globalAlpha = 1; } });
      api.cap.textContent = ['十进制和二进制的科学计数法', 'IEEE 754 单精度 · FP32', 'FP8 E4M3 的全部正数', 'FP64 · Python 默认的 float'][api.step] || '';
    };

    function drawSci(A, t, mob) {
      const v = +(10 ** S.lg).toPrecision(4);
      const e = Math.floor(Math.log2(v)), m = v / 2 ** e;
      const cx = A.x + A.w / 2, y0 = A.y + A.h * (mob ? .16 : .2);
      T('十进制', cx, y0 - (mob ? 22 : 34), { align: 'center', size: mob ? 11 : 13, color: C.fg3 });
      const e10 = Math.floor(Math.log10(v)), m10 = v / 10 ** e10;
      T(`${v}  =  ${m10.toFixed(3)} × 10^${e10}`, cx, y0, { align: 'center', size: mob ? 20 : 34, font: 'serif', color: C.fg });
      const y1 = y0 + (mob ? 90 : 150);
      T('二进制（电脑）', cx, y1 - (mob ? 22 : 34), { align: 'center', size: mob ? 11 : 13, color: C.fg3 });
      // three coloured pieces
      const pieces = [['+', SG, '符号'], [`${m.toFixed(4)}`, MA, '1.尾数'], ['× 2', C.fg2, ''], [`${e}`, EX, '指数']];
      const fs = mob ? 22 : 38; g.font(ctx, fs, 'serif');
      const ws = pieces.map(p => ctx.measureText(p[0]).width + (mob ? 10 : 18));
      let x = cx - ws.reduce((a, b) => a + b, 0) / 2;
      pieces.forEach((p, i) => {
        const up = i === 3;
        if (p[2]) { box(x - 4, y1 - fs * .75, ws[i] - 6, fs * 1.5, 10, L.rgba(p[1], .1), L.rgba(p[1], .5)); T(p[2], x + ws[i] / 2 - 5, y1 + fs * .75 + 16, { align: 'center', size: mob ? 10.5 : 12.5, color: p[1] }); }
        T(p[0], x + (ws[i] - 10) / 2, y1 - (up ? fs * .35 : 0), { align: 'center', size: up ? fs * .7 : fs, font: 'serif', color: p[1] === C.fg2 ? C.fg2 : C.fg });
        x += ws[i];
      });
      T(`尾数 ${m.toFixed(4)} 永远在 1 和 2 之间，所以开头的“1.”不用存`, cx, y1 + (mob ? 70 : 110), { align: 'center', size: mob ? 10.5 : 13, color: C.fg3 });
    }

    function drawBits(A, t, mob) {
      const x = PRESETS[S.pi], b = f32bits(x);
      const bits = Array.from({ length: 32 }, (_, i) => (b >>> (31 - i)) & 1);
      const cs = Math.min(mob ? 10 : 24, (A.w - 12) / 32 - 1.5), gap = mob ? 1.5 : 3;
      const tw = 32 * cs + 31 * gap + 2 * (mob ? 6 : 14), x0 = A.x + (A.w - tw) / 2, y = A.y + A.h * (mob ? .16 : .22);
      let xx = x0;
      const segX = [];
      bits.forEach((bit, i) => {
        if (i === 1 || i === 9) xx += mob ? 6 : 14;
        const col = i === 0 ? SG : i < 9 ? EX : MA;
        if (i === 0 || i === 1 || i === 9) segX.push(xx);
        box(xx, y, cs, cs * 1.6, Math.min(4, cs * .2), bit ? L.rgba(col, .85) : L.rgba(col, .1), L.rgba(col, .45));
        if (!mob) T(String(bit), xx + cs / 2, y + cs * 1.6 + 12, { align: 'center', size: 10.5, font: 'mono', color: bit ? C.fg : C.fg4 });
        xx += cs + gap;
      });
      segX.push(xx);
      [['符号 1 位', SG], ['指数 8 位', EX], ['尾数 23 位', MA]].forEach(([s, col], i) => {
        const a = segX[i], z = segX[i + 1] - gap;
        T(s, (a + z) / 2, y - 14, { align: 'center', size: mob ? 10 : 12.5, color: col });
      });
      // decode
      const sgn = bits[0], ex = (b >>> 23) & 255, mant = b & 0x7fffff;
      const ly = y + cs * 1.6 + (mob ? 40 : 66), cx = A.x + A.w / 2;
      const ev = ex - 127, mv = 1 + mant / 2 ** 23;
      T(`${sgn ? '−' : '+'}  ×  ${mv.toFixed(7)}  ×  2^(${ex} − 127)`, cx, ly, { align: 'center', size: mob ? 13 : 20, font: 'mono', color: C.fg2 });
      T(`= ${sgn ? '−' : ''}${mv.toFixed(7)} × 2^${ev}`, cx, ly + (mob ? 30 : 44), { align: 'center', size: mob ? 13 : 20, font: 'mono', color: C.fg2 });
      const stored = Math.fround(x);
      T(`存进去的其实是 ${stored === x ? stored : stored.toPrecision(12)}`, cx, ly + (mob ? 70 : 104), { align: 'center', size: mob ? 14 : 22, font: 'serif', color: stored === x ? C.mint : C.amber });
      if (!mob) T(stored === x ? '刚好能精确表示' : `误差 ${Math.abs(stored - x).toExponential(2)}`, cx, ly + 136, { align: 'center', size: 12.5, color: stored === x ? C.mint : C.amber });
    }

    function drawGrid(A, t, mob) {
      const R = 448 * 2 ** (-(1 - S.zoom) * 9);
      const lx0 = A.x + 10, lx1 = A.x + A.w - 10, X = v => L.lerp(lx0, lx1, v / R);
      const y = A.y + A.h * .42;
      g.line(ctx, lx0, y, lx1, y, 'rgba(255,255,255,.2)', 1);
      let shown = 0;
      E4u.forEach(v => {
        if (v > R) return; shown++;
        const x = X(v), e = Math.floor(Math.log2(v)), hue = [C.violet, C.ice, C.cyan, C.mint, C.gold, C.amber, C.coral, C.rose, C.pink][(e + 9) % 9];
        g.line(ctx, x, y - 16, x, y + 16, L.rgba(hue, .75), 1.2);
      });
      g.line(ctx, lx0, y - 22, lx0, y + 22, C.fg3, 1);
      T('0', lx0, y + 34, { align: 'center', size: 11, font: 'mono', color: C.fg3 });
      T(String(+R.toPrecision(3)), lx1, y + 34, { align: 'right', size: 11, font: 'mono', color: C.fg3 });
      // spacing labels per binade within view
      const fs = mob ? 10 : 12;
      let row = 0;
      for (let e = 8; e >= -6; e--) {
        const a = 2 ** e, b2 = 2 ** (e + 1); if (a > R) continue;
        const gap = 2 ** (e - 3), xa = X(a), xb = X(Math.min(b2, R));
        if (xb - xa < (mob ? 50 : 80)) break;
        const yy = y + 62 + (row % 2) * 22; row++;
        g.line(ctx, xa, yy - 8, xb, yy - 8, 'rgba(255,255,255,.15)', 1);
        T(`${a} ~ ${b2}：每格 ${gap}`, (xa + xb) / 2, yy + 4, { align: 'center', size: fs, font: 'mono', color: C.fg2 });
      }
      T(`视野里有 ${shown} 个能表示的数`, A.x, A.y + 14, { size: mob ? 12 : 15, color: C.fg });
      T('每种颜色是一段 [2ⁿ, 2ⁿ⁺¹)，每段都是 8 个数', A.x, A.y + (mob ? 34 : 40), { size: mob ? 10.5 : 12, color: C.fg3 });
    }

    function drawPoint1(A, t, mob) {
      const cx = A.x + A.w / 2, y0 = A.y + (mob ? 20 : 40);
      T('0.1 的二进制', A.x, y0, { size: mob ? 12 : 14, color: C.fg3 });
      const s = '0.0001100110011001100110011001100110011001100110011001101', cut = 2 + 3 + 52;
      const cs = Math.min(mob ? 6 : 12.5, (A.w - 10) / 70);
      for (let i = 0; i < 70; i++) {
        const ch = i < s.length ? s[i] : (['1', '0', '0', '1'][(i - 1) % 4]);
        const after = i >= cut, x = A.x + i * cs;
        const k = L.clamp(t * 18 - i, 0, 1);
        T(ch, x + cs / 2, y0 + 30, { align: 'center', size: mob ? 9 : 14, font: 'mono', color: after ? C.fg4 : ch === '1' ? C.cyan : C.fg2, alpha: k });
      }
      const xc = A.x + cut * cs;
      g.line(ctx, xc, y0 + 14, xc, y0 + 46, C.red, 1.5, [3, 3]);
      if (!mob) T('第 52 位尾数：剪断', xc + 6, y0 + 58, { size: 11, color: C.red });
      const rows = [['0.1  存成', '0.1000000000000000055511151231257827'], ['0.2  存成', '0.2000000000000000111022302462515654'], ['加起来', '0.3000000000000000444089209850062616'], ['0.3  存成', '0.2999999999999999888977697537484346']];
      const ry = y0 + (mob ? 90 : 120);
      rows.forEach(([a, b], i) => {
        const y = ry + i * (mob ? 30 : 44);
        T(a, A.x, y, { size: mob ? 11 : 14, color: C.fg3 });
        T(b, A.x + (mob ? 64 : 110), y, { size: mob ? 10 : 15, font: 'mono', color: i === 2 ? C.amber : i === 3 ? C.mint : C.fg });
      });
      const by = ry + 4 * (mob ? 30 : 44) + 10;
      T('加起来的那个，和 0.3 存的那个，不是同一个数 → False', A.x, by, { size: mob ? 11 : 14, color: C.amber });
      void cx;
    }

    return S;
  },
});
})();
