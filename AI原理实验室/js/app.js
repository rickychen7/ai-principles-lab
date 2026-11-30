/* app.js — routing, page transitions, rail, menu, command palette, concept tooltips */
(() => {
'use strict';
const L = window.Lab;
const $ = s => document.querySelector(s);
const view = $('#view'), rail = $('#rail'), crumb = $('#crumb'), bar = $('#progress i');
const root = document.documentElement;
let unmount = null, curId = null;

const setAct = act => { root.style.setProperty('--a', act.a); root.style.setProperty('--a2', act.a2); };

/* ---------- rail + menu ---------- */
const buildRail = () => {
  let html = '', lastAct = 0;
  L.manifest.forEach(m => {
    if (m.act !== lastAct && lastAct) html += '<div class="act-gap"></div>';
    lastAct = m.act;
    html += `<a href="#/c/${m.id}" data-id="${m.id}" aria-label="${m.title}" style="--ra:${L.acts[m.act - 1].a}"><span>${String(m.n).padStart(2, '0')} · ${m.title}</span><i></i></a>`;
  });
  rail.innerHTML = html;
};
/* dock-style magnification: dots swell near the cursor, nearest label shows */
(() => {
  let base = null;
  const items = () => [...rail.querySelectorAll('a')];
  const reset = () => { base = null; items().forEach(a => { a.style.setProperty('--s', 1); a.style.setProperty('--o', 0); a.classList.remove('near'); }); };
  rail.addEventListener('mouseenter', () => { base = items().map(a => { const r = a.getBoundingClientRect(); return r.top + r.height / 2; }); });
  rail.addEventListener('mousemove', e => {
    if (!base) return;
    const as = items(); let ni = 0, nd = Infinity;
    // positions measured at rest; the dock grows symmetrically around the cursor
    const off = (() => { const r = rail.getBoundingClientRect(); return r.top + r.height / 2; })();
    const restMid = (base[0] + base[base.length - 1]) / 2;
    as.forEach((a, i) => {
      const d = Math.abs(e.clientY - (base[i] - restMid + off));
      const s = 1 + 1.9 * Math.exp(-(d * d) / (2 * 26 * 26));
      a.style.setProperty('--s', s.toFixed(3));
      if (d < nd) { nd = d; ni = i; }
    });
    as.forEach((a, i) => { const k = Math.abs(i - ni); a.style.setProperty('--o', k === 0 ? 1 : k === 1 ? .38 : 0); a.classList.toggle('near', k === 0); });
  });
  rail.addEventListener('mouseleave', reset);
})();
const paintRail = () => {
  const seen = L.seen();
  rail.querySelectorAll('a').forEach(a => { a.classList.toggle('cur', a.dataset.id === curId); a.classList.toggle('seen', seen.has(a.dataset.id)); });
};
const openMenu = () => {
  const box = $('#menuBox');
  box.innerHTML = L.acts.map(act => `<div class="menu-act"><h5><em style="color:${act.a}">${act.roman}</em>${act.name}</h5>${
    L.manifest.filter(m => m.act === act.n).map(m => `<a href="#/c/${m.id}" class="${m.id === curId ? 'cur' : ''}"><span class="g">${m.grade}</span>${m.title}<span class="n">${String(m.n).padStart(2, '0')}</span></a>`).join('')}</div>`).join('')
    + `<div class="menu-act"><a href="#/">← 回到首页地图</a></div>`;
  $('#menu').hidden = false;
};
$('#openMenu').onclick = openMenu;
$('#menu').addEventListener('click', e => { if (e.target.id === 'menu' || e.target.closest('a')) $('#menu').hidden = true; });

/* ---------- routing ---------- */
const route = () => {
  const m = location.hash.match(/^#\/c\/([\w-]+)/);
  const id = m && L.byId[m[1]] && L.byId[m[1]].ready ? m[1] : null;
  const go = () => {
    if (unmount) { unmount(); unmount = null; }
    window.scrollTo(0, 0);
    curId = id;
    if (id) {
      const def = L.byId[id], act = L.actOf(id);
      setAct(act);
      crumb.innerHTML = `<span>${act.roman} · ${act.name}</span><span class="sep"></span><b>${def.title}</b>`;
      crumb.classList.add('show'); rail.classList.add('show');
      unmount = L.mountChapter(view, id);
      document.title = `${def.title} · AI 原理实验室`;
    } else {
      setAct(L.acts[0]);
      crumb.classList.remove('show'); rail.classList.remove('show');
      unmount = L.home.mount(view);
      document.title = 'AI 原理实验室';
    }
    paintRail();
    view.classList.remove('page-leave'); view.classList.add('page-enter');
    setTimeout(() => view.classList.remove('page-enter'), 950);
    onScroll();
  };
  if (view.childElementCount) {
    view.classList.add('page-leave');
    setTimeout(go, 360);
  } else go();
};
window.addEventListener('hashchange', route);

/* ---------- scroll progress ---------- */
const onScroll = () => {
  const max = document.documentElement.scrollHeight - innerHeight;
  bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
};
addEventListener('scroll', onScroll, { passive: true });

/* ---------- concept tooltips ---------- */
const tip = $('#tip'); let tipFor = null;
const showTip = el => {
  const g = L.glossary[el.dataset.term]; if (!g) return;
  const target = L.byId[g.ch];
  tip.innerHTML = `<b>${g.name}</b>${g.def}${target && g.ch !== curId ? `<small>点击前往 · ${String(target.n).padStart(2, '0')} ${target.title} →</small>` : ''}`;
  const r = el.getBoundingClientRect(); tip.classList.add('show');
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  let x = Math.min(innerWidth - tw - 12, Math.max(12, r.left + r.width / 2 - tw / 2));
  let y = r.top - th - 10; if (y < 70) y = r.bottom + 10;
  tip.style.left = x + 'px'; tip.style.top = y + 'px'; tipFor = el;
};
const hideTip = () => { tip.classList.remove('show'); tipFor = null; };
document.addEventListener('pointerover', e => { const t = e.target.closest('.term'); if (t) showTip(t); else if (tipFor && !e.target.closest('#tip')) hideTip(); });
document.addEventListener('click', e => {
  const t = e.target.closest('.term'); if (!t) return;
  const g = L.glossary[t.dataset.term];
  if (e.pointerType === 'touch' && tipFor !== t) { showTip(t); return; }
  if (g && g.ch !== curId && L.byId[g.ch].ready) { hideTip(); location.hash = '#/c/' + g.ch; }
});
addEventListener('scroll', hideTip, { passive: true });

/* ---------- command palette ---------- */
const pal = $('#palette'), pin = $('#paletteInput'), plist = $('#paletteList');
let items = [], sel = 0;
const allItems = () => [
  ...L.manifest.map(m => ({ kind: m.grade, title: `${String(m.n).padStart(2, '0')} · ${m.title}`, sub: m.lede, href: '#/c/' + m.id, hay: (m.title + m.en + m.lede + m.grade).toLowerCase(), ok: m.ready })),
  ...Object.entries(L.glossary).map(([k, g]) => ({ kind: '概念', title: g.name, sub: g.def, href: '#/c/' + g.ch, hay: (k + g.name + g.def).toLowerCase(), ok: L.byId[g.ch].ready })),
].filter(x => x.ok);
const renderPal = () => {
  const q = pin.value.trim().toLowerCase();
  items = allItems().filter(x => !q || x.hay.includes(q)).slice(0, 40);
  sel = Math.min(sel, Math.max(0, items.length - 1));
  plist.innerHTML = items.length ? items.map((x, i) => `<a class="pal-item${i === sel ? ' sel' : ''}" href="${x.href}" data-i="${i}"><span class="k">${x.kind}</span><span class="t">${x.title}<small>${x.sub}</small></span></a>`).join('') : '<div class="pal-empty">没有找到相关内容</div>';
};
const openPal = () => { pal.hidden = false; pin.value = ''; sel = 0; renderPal(); setTimeout(() => pin.focus(), 30); };
const closePal = () => { pal.hidden = true; };
$('#openPalette').onclick = openPal;
pin.addEventListener('input', () => { sel = 0; renderPal(); });
pal.addEventListener('click', e => { if (e.target === pal || e.target.closest('a')) closePal(); });
plist.addEventListener('pointermove', e => { const a = e.target.closest('.pal-item'); if (a && +a.dataset.i !== sel) { sel = +a.dataset.i; renderPal(); } });
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); pal.hidden ? openPal() : closePal(); return; }
  if (!pal.hidden) {
    if (e.key === 'Escape') closePal();
    else if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); renderPal(); plist.querySelector('.sel')?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); renderPal(); plist.querySelector('.sel')?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter' && items[sel]) { location.hash = items[sel].href; closePal(); }
    return;
  }
  if (e.key === 'Escape') { $('#menu').hidden = true; }
  if (e.target.closest('input,textarea')) return;
  if (curId && (e.key === ']' || e.key === '[')) {
    const m = L.byId[curId]; const n = L.manifest[m.n - 1 + (e.key === ']' ? 1 : -1)];
    if (n && n.ready) location.hash = '#/c/' + n.id;
  }
});

buildRail();
route();
})();
