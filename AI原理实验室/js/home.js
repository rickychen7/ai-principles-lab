/* home.js — hero (a literal rectified-flow: noise → "AI") + journey map */
(() => {
'use strict';
const L = window.Lab;

L.home = {
  mount(view) {
    const seen = L.seen();
    const firstReady = L.manifest.find(m => m.ready);
    const wrap = L.h('div', 'home');
    wrap.innerHTML = `
      <section class="home-hero">
        <div class="hero-copy">
          <div class="hero-kicker reveal">AI 原理实验室 · 从加法到多模态</div>
          <h1 class="hero-title reveal" style="transition-delay:.12s">从一道乘法题，<br>到会看、会说、<em>会画</em>的机器</h1>
          <p class="hero-sub reveal" style="transition-delay:.24s">${L.manifest.length} 章，${L.acts.length} 幕。每章只讲一个想法，每个公式都有一幅能动手的图。最后一章，在你自己的 MacBook Pro M5 上训练一个模型。</p>
          <div class="hero-cta reveal" style="transition-delay:.36s">
            <a class="btn primary" href="#/c/${firstReady ? firstReady.id : ''}">开始旅程 →</a>
            <a class="btn" href="#/c/mac-train">直接看训练路线</a>
          </div>
        </div>
        <div class="hero-formula reveal" style="transition-delay:.5s">
          ${L.tex('x_t=(1-t)\\,x_0+t\\,\\varepsilon')}
          你看到的这些粒子，正沿着这条公式从噪声走向文字——这就是第 ${L.byId.diffusion.n} 章图像生成的原理。<br><span class="mono" id="heroT">t = 1.00</span> · 点击画面重来
        </div>
      </section>
      <section class="journey">
        <div class="journey-head reveal"><h2>一条路线，${L.acts.length} 幕</h2><p>先垒数学地基，看清数字在电脑里怎么存、怎么算；再理解机器如何学习；然后是语言、图像、多模态；再看 3D 图形学，和 AI 怎么生成 3D；然后是智能体；再看支撑这一切的算力与集群；最后落到你手里的这台电脑。</p></div>
        ${L.acts.map(act => `
          <div class="act-row glass reveal" style="--ra:${act.a}">
            <div class="act-id"><div class="roman">${act.roman}</div><h3>${act.name}</h3><div class="en">${act.en}</div><p>${act.desc}</p></div>
            <div class="act-chs">${L.manifest.filter(m => m.act === act.n).map(m => `
              <a class="ch-tile${seen.has(m.id) ? ' seen' : ''}${m.ready ? '' : ' soon'}" href="#/c/${m.id}">
                <span class="top"><span class="gr">${m.grade}</span><span class="num">${String(m.n).padStart(2, '0')}</span></span>
                <b>${m.title}</b><small>${m.lede}</small>
              </a>`).join('')}
            </div>
          </div>`).join('')}
        <div class="goal glass reveal" style="--ra:#9fbaff">
          <div><small>终点</small><h3>在 MacBook Pro M5 上，<br>训练属于你的模型</h3><p>从零预训练一个小 GPT、LoRA 微调 Qwen3、从零训练一个会画数字的扩散模型。每一步都有命令、预计时间和内存。</p>
          <div class="hero-cta"><a class="btn primary" href="#/c/mac-train">查看训练路线 →</a></div></div>
          <div class="spec">
            <div class="readout"><span>芯片</span><b>Apple M5</b></div>
            <div class="readout"><span>统一内存</span><b>32 GB</b></div>
            <div class="readout"><span>可给模型</span><b>≈ 22 GB</b></div>
            <div class="readout"><span>内存带宽</span><b>153 GB/s</b></div>
          </div>
        </div>
      </section>
      <footer class="home-foot"><span>设计原则：一章一个想法 · 每个公式都有图 · 每张图都能动手</span><span>⌘K 搜索 · [ ] 切换章节</span></footer>`;
    view.replaceChildren(wrap);
    L.renderMath(wrap);

    const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('in')), { threshold: .15 });
    wrap.querySelectorAll('.reveal').forEach(e => io.observe(e));

    /* ---------- particle flow hero ---------- */
    const hero = wrap.querySelector('.home-hero');
    const cv = L.makeCanvas(hero), ctx = cv.ctx;
    const tOut = wrap.querySelector('#heroT');
    let P = [], start = performance.now(), mouse = { x: -1e4, y: -1e4 };
    const rnd = L.rng(7);
    const COLS = ['#f4b86f', '#ff8fa3', '#b79bff', '#6fe3f0'];

    const sample = () => {
      const W = cv.w, H = cv.h, mobile = W < 880;
      if (!W || !H) return;  // canvas not laid out yet; resize will sample again
      const off = document.createElement('canvas'); const s = 0.5;
      off.width = Math.ceil(W * s); off.height = Math.ceil(H * s);
      const o = off.getContext('2d');
      const fs = Math.min(mobile ? W * .62 : W * .36, H * (mobile ? .32 : .62));
      o.font = `italic 400 ${fs * s}px "Instrument Serif", serif`;
      o.textAlign = 'center'; o.textBaseline = 'middle'; o.fillStyle = '#fff';
      const cx = mobile ? W * .5 : W * .7, cy = mobile ? H * .3 : H * .4;
      o.fillText('AI', cx * s, cy * s);
      const data = o.getImageData(0, 0, off.width, off.height).data;
      const pts = [];
      const step = mobile ? 2 : 2;
      for (let y = 0; y < off.height; y += step) for (let x = 0; x < off.width; x += step) if (data[(y * off.width + x) * 4 + 3] > 128) pts.push([x / s, y / s]);
      const N = Math.min(mobile ? 1400 : 3200, pts.length);
      const sig = Math.min(W, H) * .2;
      P = [];
      for (let i = 0; i < N; i++) {
        const p = pts[Math.floor(rnd() * pts.length)];
        const tx = p[0] + (rnd() - .5) * 2, ty = p[1] + (rnd() - .5) * 2;
        P.push({
          tx, ty, nx: cx + L.gauss(rnd) * sig * 1.6, ny: cy + L.gauss(rnd) * sig,
          delay: rnd() * .35, r: .6 + rnd() * 1.1, ph: rnd() * 6.28,
          col: COLS[Math.min(3, Math.floor(((tx - cx) / fs + .55) * 4 * (.85 + rnd() * .3)))] || COLS[0],
          ox: 0, oy: 0,
        });
      }
      start = performance.now();
    };
    const replay = () => { P.forEach(p => { p.nx = p.tx + L.gauss(rnd) * Math.min(cv.w, cv.h) * .3; p.ny = p.ty + L.gauss(rnd) * Math.min(cv.w, cv.h) * .22; }); start = performance.now(); };

    let raf = 0, alive = true, last = performance.now();
    const frame = now => {
      if (!alive) return;
      const dt = Math.max(0, Math.min(.05, (now - last) / 1000)); last = now;
      const el = (now - start) / 1000;
      const W = cv.w, H = cv.h;
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      const dur = 3.2;
      let tShow = 1;
      for (const p of P) {
        const u = L.clamp((el - .4 - p.delay) / dur, 0, 1);
        const t = 1 - L.ease.inOut(u); // t: 1 = pure noise, 0 = data
        tShow = Math.min(tShow, t);
        let x = (1 - t) * p.tx + t * p.nx, y = (1 - t) * p.ty + t * p.ny;
        // living shimmer once formed
        x += Math.sin(now / 900 + p.ph) * .8 * (1 - t); y += Math.cos(now / 1100 + p.ph) * .8 * (1 - t);
        // mouse repulsion with spring back
        const dx = x + p.ox - mouse.x, dy = y + p.oy - mouse.y, d2 = dx * dx + dy * dy, R = 110;
        if (d2 < R * R) { const d = Math.sqrt(d2) || 1, f = (1 - d / R) * 9; p.ox += dx / d * f; p.oy += dy / d * f; }
        p.ox = L.damp(p.ox, 0, 3, dt); p.oy = L.damp(p.oy, 0, 3, dt);
        x += p.ox; y += p.oy;
        ctx.fillStyle = L.rgba(p.col, .35 + .5 * (1 - t));
        ctx.beginPath(); ctx.arc(x, y, p.r, 0, 6.283); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      const avgT = P.length ? 1 - L.ease.inOut(L.clamp((el - .4 - .17) / dur, 0, 1)) : 1;
      if (tOut) tOut.textContent = `t = ${avgT.toFixed(2)}`;
      raf = requestAnimationFrame(frame);
    };
    const onMove = e => { const r = hero.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; };
    const onLeave = () => { mouse.x = mouse.y = -1e4; };
    hero.addEventListener('pointermove', onMove); hero.addEventListener('pointerleave', onLeave);
    hero.addEventListener('click', e => { if (!e.target.closest('a,button')) replay(); });
    let rt = 0; const onResize = () => { clearTimeout(rt); rt = setTimeout(() => { cv.fit(); sample(); }, 120); };
    addEventListener('resize', onResize);
    (document.fonts ? document.fonts.load('italic 100px "Instrument Serif"').catch(() => {}) : Promise.resolve()).then(() => { if (alive) { sample(); raf = requestAnimationFrame(frame); } });

    return () => { alive = false; cancelAnimationFrame(raf); io.disconnect(); removeEventListener('resize', onResize); };
  },
};
})();
