/* GRAVR public pages — shared motion utilities.
   One spring, used everywhere something travels: the nav marker, the screen
   viewer, the feature marker. Springs keep their velocity when retargeted, so
   every transition can be interrupted and reversed mid-flight. */
(() => {
  'use strict';
  const GR = (window.GRAVR = window.GRAVR || {});
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  GR.reduced = () => mq.matches;
  GR.clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  GR.lerp = (a, b, t) => a + (b - a) * t;
  GR.smooth = (a, b, v) => { const t = GR.clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

  /* Presets. Critical damping is 2·√stiffness: these sit just under it, so
     things settle without a bounce. */
  GR.springs = {
    travel: { stiffness: 320, damping: 34 },   // shared elements, markers
    settle: { stiffness: 170, damping: 26 },   // larger, calmer moves
    drift: { stiffness: 60, damping: 16 },     // background response
  };

  const live = new Set();
  let raf = 0, last = 0;
  function tick(now) {
    const dt = Math.min(0.064, (now - last) / 1000) || 0.016;
    last = now;
    for (const s of live) s._step(dt);
    raf = live.size ? requestAnimationFrame(tick) : 0;
  }
  function wake(s) {
    live.add(s);
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }

  GR.spring = function ({ stiffness = 320, damping = 34, value = 0, onUpdate, onRest } = {}) {
    const s = {
      value, target: value, velocity: 0, stiffness, damping, onRest,
      set(target, opts = {}) {
        s.target = target;
        if (opts.velocity != null) s.velocity = opts.velocity;
        if (opts.onRest !== undefined) s.onRest = opts.onRest;
        if (GR.reduced() || opts.immediate) return s.jump(target, true);
        wake(s);
        return s;
      },
      jump(v, rest) {
        s.value = s.target = v; s.velocity = 0; live.delete(s);
        onUpdate && onUpdate(v);
        if (rest && s.onRest) { const f = s.onRest; s.onRest = null; f(); }
        return s;
      },
      _step(dt) {
        // semi-implicit Euler in 4 ms substeps: stable at any refresh rate
        let n = Math.max(1, Math.ceil(dt / 0.004)); const h = dt / n;
        while (n--) {
          s.velocity += (-s.stiffness * (s.value - s.target) - s.damping * s.velocity) * h;
          s.value += s.velocity * h;
        }
        if (Math.abs(s.velocity) < 0.002 && Math.abs(s.value - s.target) < 0.0006) {
          s.value = s.target; s.velocity = 0; live.delete(s);
          onUpdate && onUpdate(s.value);
          if (s.onRest) { const f = s.onRest; s.onRest = null; f(); }
          return;
        }
        onUpdate && onUpdate(s.value);
      },
    };
    return s;
  };

  /* ---- the nav marker: rests under the current page's word, travels to the
     word under the pointer or the focus, and returns ---- */
  const nav = document.querySelector('.nav');
  if (nav) {
    const ind = nav.querySelector('.nav__ind');
    const links = [...nav.querySelectorAll('a')];
    const current = nav.querySelector('[aria-current=page]');
    let x = 0, w = 0, o = 0;
    const paint = () => { ind.style.transform = `translateX(${x}px) scaleX(${Math.max(0, w) / 100})`; ind.style.opacity = o; };
    const sx = GR.spring({ ...GR.springs.travel, onUpdate: v => { x = v; paint(); } });
    const sw = GR.spring({ ...GR.springs.travel, onUpdate: v => { w = v; paint(); } });
    const so = GR.spring({ ...GR.springs.travel, onUpdate: v => { o = GR.clamp(v); paint(); } });
    const box = a => ({ x: a.offsetLeft, w: a.offsetWidth });
    function go(a, immediate) {
      if (!a) { so.set(0, { immediate }); sw.set(0, { immediate }); return; }
      const b = box(a);
      if (o < 0.05 && !immediate) { sx.jump(b.x + b.w / 2); sw.jump(0); }   // grow from the word's centre
      sx.set(b.x, { immediate }); sw.set(b.w, { immediate }); so.set(1, { immediate });
    }
    go(current, true);
    for (const a of links) {
      a.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') go(a); });
      a.addEventListener('focus', () => { if (a.matches(':focus-visible')) go(a); });
      a.addEventListener('blur', () => go(current));
    }
    nav.addEventListener('pointerleave', () => go(current));
    addEventListener('resize', () => go(current, true));
    document.fonts && document.fonts.ready.then(() => go(current, true));
  }
})();
