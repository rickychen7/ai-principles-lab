// Injected before page scripts: deterministic virtual time for frame-by-frame capture.
(() => {
  let vt = 0, rid = 0, tid = 0;
  const rafs = new Map(), timers = new Map();
  const realNow = performance.now.bind(performance);
  const nativeRAF = window.requestAnimationFrame.bind(window);
  window.__present = () => new Promise(r => nativeRAF(() => nativeRAF(r)));
  performance.now = () => vt;
  const d0 = Date.now(); Date.now = () => d0 + vt;
  window.requestAnimationFrame = cb => { rafs.set(++rid, cb); return rid; };
  window.cancelAnimationFrame = id => rafs.delete(id);
  window.setTimeout = (cb, ms = 0, ...a) => { timers.set(++tid, { cb, at: vt + (+ms || 0), a }); return tid; };
  window.clearTimeout = id => timers.delete(id);
  window.setInterval = (cb, ms = 0, ...a) => { const id = ++tid; const ev = { cb, at: vt + Math.max(1, +ms || 0), a, every: Math.max(1, +ms || 0) }; timers.set(id, ev); return id; };
  window.clearInterval = id => timers.delete(id);
  const runTimers = () => {
    for (let guard = 0; guard < 200; guard++) {
      let best = null, bid = 0;
      for (const [id, t] of timers) if (t.at <= vt && (!best || t.at < best.at)) { best = t; bid = id; }
      if (!best) break;
      if (best.every) best.at += best.every; else timers.delete(bid);
      try { typeof best.cb === 'function' ? best.cb(...best.a) : 0; } catch (e) { console.error(e); }
    }
  };
  const syncAnims = () => {
    if (!document.getAnimations) return;
    for (const a of document.getAnimations()) {
      if (a.__t0 === undefined) { a.__t0 = vt; try { a.pause(); } catch (e) {} }
      try { a.currentTime = vt - a.__t0; } catch (e) {}
    }
  };
  // advance virtual time by ms in small substeps (keeps physics stable)
  window.__tick = (ms, sub = 1) => {
    const step = ms / sub;
    for (let i = 0; i < sub; i++) {
      vt += step; runTimers();
      const cbs = [...rafs.values()]; rafs.clear();
      for (const cb of cbs) { try { cb(vt); } catch (e) { console.error(e); } }
    }
    syncAnims();
  };
  window.__vt = () => vt;
  window.__VIDEO = true;
})();
