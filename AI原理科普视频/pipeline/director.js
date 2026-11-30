// Injected after the page loads. Drives chapters, camera, overlays and UI actions.
window.__V = (() => {
  const L = window.Lab, $ = s => document.querySelector(s);
  const vx = document.createElement('div'); vx.id = 'vx';
  vx.innerHTML = `<div class="title"><div class="veil"></div><div class="kick"></div><h1></h1><div class="en"></div><div class="sub"></div><div class="line"></div></div>
    <div class="tag"></div><div class="big"><div class="veil"></div><p></p></div>`;
  document.body.appendChild(vx);
  const FX = document.createElement('canvas'); FX.className = 'fx'; vx.prepend(FX);
  const fctx = FX.getContext('2d');
  const fit = () => { FX.width = innerWidth * devicePixelRatio; FX.height = innerHeight * devicePixelRatio; FX.style.width = innerWidth + 'px'; FX.style.height = innerHeight + 'px'; };
  fit();
  // split text into per-character spans (keeps <em>, <br>)
  const splitChars = el => {
    const walk = n => [...n.childNodes].forEach(c => {
      if (c.nodeType === 3) { const f = document.createDocumentFragment(); [...c.textContent].forEach(ch => { const sp = document.createElement('span'); sp.className = 'ch'; sp.textContent = ch; f.appendChild(sp); }); c.replaceWith(f); }
      else if (c.nodeType === 1 && c.tagName !== 'BR') walk(c);
    });
    walk(el); return [...el.querySelectorAll('span.ch')];
  };
  let chars = [], subEls = [], mode = null, P = [], seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const hexA = () => getComputedStyle(document.documentElement).getPropertyValue('--a').trim() || '#ffd36e';
  const hexA2 = () => getComputedStyle(document.documentElement).getPropertyValue('--a2').trim() || '#6fe3f0';
  const initFx = m => {
    mode = m; seed = m === 'title' ? 11 : 29; P = [];
    for (let i = 0; i < 120; i++) P.push({ x: rnd(), y: rnd(), vx: (rnd() - .5) * .02, vy: (rnd() - .5) * .02, r: 1.4 + rnd() * 2.8, c: rnd() < .6, ph: rnd() * 6.28 });
  };

  const T = vx.querySelector('.title'), TAG = vx.querySelector('.tag'), BIG = vx.querySelector('.big');
  const view = $('#view');
  const api = {
    ready(id) { return !!(document.querySelector('.chapter') && location.hash === '#/c/' + id && L.debugStep); },
    go(id) { location.hash = '#/c/' + id; },
    home() { location.hash = '#/'; },
    step(i) { L.debugStep(i); },
    act(id) { const a = L.actOf(id), d = L.byId[id]; return { roman: a.roman, name: a.name, n: d.n, title: d.title, en: d.en, lede: d.lede, actN: a.n }; },
    setActColor(id) { const a = L.actOf(id); document.documentElement.style.setProperty('--a', a.a); document.documentElement.style.setProperty('--a2', a.a2); },
    cam(s, fx, fy, p = 0) { // zoom the visual only (cards stay put); focal point stays put, p∈[0,1] pans it toward screen centre
      const st = document.querySelector('.stage') || document.querySelector('.home-hero'); if (!st) return;
      const tx = p * (innerWidth / 2 - fx), ty = p * (innerHeight / 2 - fy);
      st.style.transformOrigin = `${fx}px ${fy}px`;
      st.style.transform = (s === 1 && !p) ? '' : `translate(${tx}px,${ty}px) scale(${s})`;
    },
    area() { const st = document.querySelector('.stage'); if (!st) return null; const cv = st.querySelector('canvas'); return { W: innerWidth, H: innerHeight }; },
    stepsRight() { const s = document.querySelector('.steps'); return s ? s.getBoundingClientRect().right : 0; },
    card(o) { document.documentElement.style.setProperty('--vcard', o); },
    cls(c, on) { document.documentElement.classList.toggle(c, !!on); },
    title(o, kick, h1, en, sub) {
      if (h1 !== undefined) { T.querySelector('.kick').textContent = kick || ''; T.querySelector('h1').innerHTML = h1; T.querySelector('.en').textContent = en || ''; T.querySelector('.sub').innerHTML = sub || '';
        chars = splitChars(T.querySelector('h1')); subEls = [T.querySelector('.kick'), T.querySelector('.en'), T.querySelector('.sub')]; initFx('title'); }
      T.style.opacity = o;
    },
    tag(o, html) { if (html !== undefined) TAG.innerHTML = html; TAG.style.opacity = o; },
    big(o, html) { if (html !== undefined) { BIG.querySelector('p').innerHTML = html; chars = splitChars(BIG.querySelector('p')); subEls = []; initFx('big'); } BIG.style.opacity = o; },
    // per-frame animation for text shots: staggered char reveal, shine sweep, living constellation behind
    fx(t, o, dur) {
      const n = chars.length, step = mode === 'title' ? .07 : Math.min(.06, 2.2 / Math.max(1, n));
      const t0 = mode === 'title' ? .35 : .25;
      chars.forEach((c, i) => {
        const u = Math.max(0, Math.min(1, (t - t0 - i * step) / .55)); const e = 1 - Math.pow(1 - u, 3);
        const shine = Math.exp(-Math.pow((t - (t0 + n * step + .5) - i * .05) / .16, 2));
        c.style.opacity = e; c.style.display = 'inline-block';
        c.style.transform = `translateY(${(1 - e) * 26}px) scale(${.92 + e * .08})`;
        c.style.filter = `blur(${(1 - e) * 9}px) brightness(${1 + shine * .9})`;
      });
      const after = t0 + n * step;
      subEls.forEach((el, k) => { const u = Math.max(0, Math.min(1, (t - after - .1 - k * .25) / .6)); el.style.opacity = u; el.style.transform = `translateY(${(1 - u) * 12}px)`; });
      const ln = T.querySelector('.line'); if (ln) ln.style.width = (mode === 'title' ? 520 * Math.max(0, Math.min(1, (t - after) / 1.2)) : 0) + 'px';
      const box = mode === 'title' ? T : BIG; box.style.transform = `scale(${1 + .035 * t / Math.max(1, dur)})`;
      // constellation: drifting nodes, links between neighbours, pulses travelling on links
      const W = innerWidth, H = innerHeight, d = devicePixelRatio; fctx.setTransform(d, 0, 0, d, 0, 0); fctx.clearRect(0, 0, W, H);
      if (!mode) return;
      const A = hexA(), A2 = hexA2(), cx = W / 2, cy = H / 2;
      const pts = P.map(p => {
        let x = ((p.x + p.vx * t) % 1 + 1) % 1, y = ((p.y + p.vy * t) % 1 + 1) % 1;
        x = x * W * 1.2 - W * .1; y = y * H * 1.2 - H * .1;
        // gentle parallax zoom from the centre
        const z = 1 + .06 * t / Math.max(1, dur); x = cx + (x - cx) * z; y = cy + (y - cy) * z;
        return { x, y, p };
      });
      fctx.globalAlpha = o; fctx.lineWidth = 1;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i], b = pts[j], dd = Math.hypot(a.x - b.x, a.y - b.y);
        if (dd < 190) {
          const al = (1 - dd / 190) * .5; fctx.strokeStyle = a.p.c ? A : A2; fctx.globalAlpha = o * al;
          fctx.beginPath(); fctx.moveTo(a.x, a.y); fctx.lineTo(b.x, b.y); fctx.stroke();
          if ((i * 7 + j) % 5 === 0) { // pulse
            const u = ((t * .5 + (i * .13 + j * .07)) % 1); fctx.globalAlpha = o * (1 - dd / 190);
            fctx.fillStyle = '#fff'; fctx.beginPath(); fctx.arc(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, 2.2, 0, 6.29); fctx.fill();
          }
        }
      }
      for (const q of pts) {
        const tw = .55 + .45 * Math.sin(t * 1.7 + q.p.ph); fctx.globalAlpha = o * tw;
        const g = fctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.p.r * 5); g.addColorStop(0, q.p.c ? A : A2); g.addColorStop(1, 'transparent');
        fctx.fillStyle = g; fctx.beginPath(); fctx.arc(q.x, q.y, q.p.r * 5, 0, 6.29); fctx.fill();
        fctx.fillStyle = '#fff'; fctx.globalAlpha = o * .9 * tw; fctx.beginPath(); fctx.arc(q.x, q.y, q.p.r * .6, 0, 6.29); fctx.fill();
      }
      // soft light sweep across the frame
      const sx = (t / Math.max(1, dur)) * W * 1.6 - W * .3; const lg = fctx.createLinearGradient(sx - 300, 0, sx + 300, 0);
      lg.addColorStop(0, 'transparent'); lg.addColorStop(.5, 'rgba(255,255,255,.07)'); lg.addColorStop(1, 'transparent');
      fctx.globalAlpha = o; fctx.fillStyle = lg; fctx.fillRect(0, 0, W, H); fctx.globalAlpha = 1;
    },
    fxOff() { mode = null; chars = []; subEls = []; fctx.setTransform(1, 0, 0, 1, 0, 0); fctx.clearRect(0, 0, FX.width, FX.height); },
    blurStage(on) { const st = document.querySelector('.stage'); if (st) st.style.filter = on ? 'blur(7px) brightness(.85) saturate(1.3)' : ''; },
    // ---- UI actions inside the active card ----
    ui() { return document.querySelector('.step.active .ui'); },
    sliders() { const u = api.ui(); return u ? [...u.querySelectorAll('input[type=range]')] : []; },
    slide(i, v) { const s = api.sliders()[i]; if (!s) return false; s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); return true; },
    sliderInfo() { return api.sliders().map(s => ({ min: +s.min, max: +s.max, v: +s.value, label: s.closest('.ctl')?.querySelector('span')?.textContent })); },
    click(text) {
      const u = document.querySelector('.step.active .card'); if (!u) return false;
      const bs = [...u.querySelectorAll('.ui button, button.btn, button.chip')].concat([...u.querySelectorAll('button')]);
      const b = bs.find(b => b.textContent.trim() === text) || bs.find(b => b.textContent.trim().includes(text));
      if (!b) return false; b.click(); return true;
    },
    buttons() { const u = document.querySelector('.step.active .card'); return u ? [...u.querySelectorAll('button')].map(b => b.textContent.trim()) : []; },
  };
  return api;
})();
