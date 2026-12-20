/* GRAVR public pages — the screen viewer.
   A screen in the rail grows into the full-size view and returns to its own
   tile: one element, one spring. Arrow keys and a sideways swipe change the
   screen; Escape, the veil or a downward drag sends it home. */
(() => {
  'use strict';
  const GR = window.GRAVR;
  const rail = document.querySelector('.rail');
  if (!rail || !window.HTMLDialogElement) return;
  const shots = [...rail.querySelectorAll('.shot')];
  const AR = 1206 / 2622;
  const icon = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

  /* ---- the rail itself: drag it with a mouse (it keeps its momentum),
     step it with the two buttons, or scroll it as usual by touch or trackpad ---- */
  const steps = [...document.querySelectorAll('[data-rail]')];
  const maxScroll = () => rail.scrollWidth - rail.clientWidth;
  const syncSteps = () => { for (const b of steps) b.disabled = +b.dataset.rail < 0 ? rail.scrollLeft < 2 : rail.scrollLeft > maxScroll() - 2; };
  rail.addEventListener('scroll', syncSteps, { passive: true }); addEventListener('resize', syncSteps); syncSteps();
  for (const b of steps) b.addEventListener('click', () => {
    cancelAnimationFrame(glide); rail.classList.remove('is-dragging');
    rail.scrollBy({ left: +b.dataset.rail * Math.max(240, rail.clientWidth * 0.7), behavior: GR.reduced() ? 'auto' : 'smooth' });
  });
  let pull = null, glide = 0, moved = false;
  rail.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button) return;
    cancelAnimationFrame(glide);
    pull = { x: e.clientX, left: rail.scrollLeft, lx: e.clientX, t: performance.now(), v: 0 }; moved = false;
  });
  addEventListener('pointermove', e => {
    if (!pull) return;
    const dx = e.clientX - pull.x, now = performance.now();
    if (!moved && Math.abs(dx) > 5) { moved = true; rail.classList.add('is-dragging'); }
    if (!moved) return;
    pull.v = 0.7 * pull.v + 0.3 * ((e.clientX - pull.lx) / Math.max(1, now - pull.t)); pull.lx = e.clientX; pull.t = now;
    rail.scrollLeft = pull.left - dx;
  });
  const drop = () => {
    if (!pull) return;
    let v = performance.now() - pull.t > 80 ? 0 : pull.v * 16; pull = null;        // px per frame; a pause before letting go stops it
    if (!moved) return;
    const coast = () => {
      if (Math.abs(v) < 0.3 || GR.reduced()) { rail.classList.remove('is-dragging'); return; }
      rail.scrollLeft -= v; v *= 0.94;
      if (rail.scrollLeft <= 0 || rail.scrollLeft >= maxScroll()) v = 0;
      glide = requestAnimationFrame(coast);
    };
    coast();
  };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  // the reader's own scrolling takes over from a glide
  for (const t of ['wheel', 'touchstart']) rail.addEventListener(t, () => { cancelAnimationFrame(glide); rail.classList.remove('is-dragging'); }, { passive: true });
  // a drag is not a click
  rail.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  rail.addEventListener('dragstart', e => e.preventDefault());

  const lb = document.createElement('dialog');
  lb.className = 'lb';
  lb.setAttribute('aria-label', 'Screens, full size');
  lb.innerHTML = `
    <div class="lb__veil"></div>
    <div class="lb__frame"><img alt="" draggable="false"></div>
    <div class="lb__bar">
      <span class="lb__title" aria-live="polite"></span>
      <span class="lb__count"></span>
      <button class="lb__btn" type="button" data-act="close" aria-label="Close">${icon('M18 6 6 18M6 6l12 12')}</button>
    </div>
    <button class="lb__btn lb__nav lb__nav--prev" type="button" data-act="prev" aria-label="Previous screen">${icon('m15 18-6-6 6-6')}</button>
    <button class="lb__btn lb__nav lb__nav--next" type="button" data-act="next" aria-label="Next screen">${icon('m9 18 6-6-6-6')}</button>`;
  document.body.append(lb);
  const veil = lb.querySelector('.lb__veil'), frame = lb.querySelector('.lb__frame'), img = frame.querySelector('img');
  const bar = lb.querySelector('.lb__bar'), title = lb.querySelector('.lb__title'), count = lb.querySelector('.lb__count');
  const prevB = lb.querySelector('[data-act=prev]'), nextB = lb.querySelector('[data-act=next]');
  const chrome = [bar, prevB, nextB];

  let index = 0, open = false, from = null, home = null, to = null, p = 0, swap = null, dim = 1, hush = 1;

  // the frame's resting box: as tall as the window allows, centred
  function rest() {
    const vw = innerWidth, vh = innerHeight, narrow = vw < 720;
    const h = Math.min(vh - (narrow ? 148 : 112), (vw - 32) / AR, 874);
    const w = h * AR;
    return { x: (vw - w) / 2, y: narrow ? 68 : (vh - h) / 2 + 8, w, h, r: Math.min(34, w * 0.085) };
  }
  const rectOf = el => { const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, r: 18 }; };

  // draw the frame somewhere between the tile (0) and the full view (1)
  function paint(v) {
    p = v;
    const t = v, a = from, b = to;
    const x = GR.lerp(a.x, b.x, t), y = GR.lerp(a.y, b.y, t), w = GR.lerp(a.w, b.w, t), r = GR.lerp(a.r, b.r, t);
    const s = w / home.w;
    frame.style.transform = `translate3d(${x}px,${y}px,0) scale(${s})`;
    frame.style.borderRadius = `${r / s}px`;
    const c = GR.clamp(v);
    veil.style.opacity = c * dim;
    const co = GR.smooth(0.55, 1, v) * hush;
    for (const el of chrome) el.style.opacity = co;
  }
  const grow = GR.spring({ ...GR.springs.travel, onUpdate: paint });

  function layout() {
    home = rest();
    frame.style.width = home.w + 'px'; frame.style.height = home.h + 'px';
  }
  function show(i) {
    index = i;
    const a = shots[i], thumb = a.querySelector('img');
    frame.style.backgroundImage = `url("${thumb.currentSrc || thumb.src}")`;   // the tile's own pixels, until the full size arrives
    img.style.opacity = 0;
    img.onload = () => { img.style.opacity = 1; };
    img.src = a.href; img.alt = thumb.alt;
    title.textContent = a.dataset.title;
    count.textContent = `${i + 1} / ${shots.length}`;
    prevB.disabled = i === 0; nextB.disabled = i === shots.length - 1;
  }
  function mark(i) { shots.forEach((s, k) => s.classList.toggle('is-away', open && k === i)); }

  function openAt(i) {
    layout(); show(i);
    from = rectOf(shots[i]); to = { ...home }; dim = hush = 1;
    if (!lb.open) lb.showModal();
    open = true; mark(i);
    grow.jump(p > 0.001 ? p : 0);
    grow.set(1);
  }
  function close(velocity) {
    if (!open) return;
    const a = shots[index];
    // bring the tile this screen belongs to into view, then land on it
    const rb = rail.getBoundingClientRect(), ab = a.getBoundingClientRect();
    if (ab.left < rb.left + 8 || ab.right > rb.right - 8) rail.scrollLeft += ab.left - rb.left - (rb.width - ab.width) / 2;
    from = rectOf(a);
    open = false;
    grow.set(0, { velocity, onRest: () => { if (open) return; mark(-1); lb.close(); a.focus({ preventScroll: true }); } });
  }
  function step(d) {
    const n = index + d;
    if (!open || n < 0 || n >= shots.length) return nudge(d);
    if (swap) swap.cancel();
    mark(-1);
    if (GR.reduced()) { show(n); mark(n); return; }
    swap = frame.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: `${-d * 28}px 0` }], { duration: 110, easing: 'cubic-bezier(.4,0,1,1)' });
    swap.onfinish = () => {
      show(n); mark(n);
      swap = frame.animate([{ opacity: 0, translate: `${d * 36}px 0` }, { opacity: 1, translate: '0 0' }], { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' });
    };
  }
  // at either end the frame leans and returns: there is nothing further that way
  function nudge(d) {
    if (GR.reduced()) return;
    frame.animate([{ translate: '0 0' }, { translate: `${-d * 14}px 0` }, { translate: '0 0' }], { duration: 300, easing: 'cubic-bezier(.22,1,.36,1)' });
  }

  for (const [i, a] of shots.entries()) a.addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault(); openAt(i);
  });
  lb.addEventListener('cancel', e => { e.preventDefault(); close(); });
  lb.addEventListener('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'close') close(); else if (act === 'prev') step(-1); else if (act === 'next') step(1);
    else if (e.target === veil || e.target === lb) close();
  });
  lb.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
  });
  addEventListener('resize', () => { if (lb.open && open) { layout(); to = { ...home }; from = rectOf(shots[index]); grow.jump(1); } });

  /* drag: down to send the screen home (it follows the finger and shrinks),
     sideways to change screen. Release velocity carries into the spring. */
  let drag = null;
  frame.addEventListener('pointerdown', e => {
    if (!open || e.button) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: null, t: performance.now(), vy: 0, ly: e.clientY, dx: 0, dy: 0 };
    frame.setPointerCapture(e.pointerId);
  });
  frame.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, now = performance.now();
    if (!drag.axis && Math.hypot(dx, dy) > 8) drag.axis = Math.abs(dy) > Math.abs(dx) ? 'y' : 'x';
    drag.vy = (e.clientY - drag.ly) / Math.max(1, now - drag.t); drag.ly = e.clientY; drag.t = now;
    drag.dx = dx; drag.dy = dy;
    if (drag.axis === 'y') {
      const d = Math.max(0, dy), k = 1 - Math.min(0.35, d / 1400);
      to = { x: home.x + (home.w * (1 - k)) / 2 + dx * 0.35, y: home.y + d, w: home.w * k, h: home.h * k, r: home.r };
      dim = 1 - Math.min(0.7, d / 520); hush = 1 - Math.min(1, d / 160);
      paint(1);
    } else if (drag.axis === 'x') {
      const edge = (dx > 0 && index === 0) || (dx < 0 && index === shots.length - 1);
      frame.style.translate = `${dx * (edge ? 0.25 : 1)}px 0`;
    }
  });
  const release = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (d.axis === 'y') {
      if (d.dy > 110 || d.vy > 0.6) {
        // continue from where the finger left it: the dragged box is the new "full" end
        close();
      } else {
        const start = { ...to }, d0 = dim, h0 = hush, back = GR.spring({ ...GR.springs.travel, value: 0, onUpdate: v => {
          dim = GR.lerp(d0, 1, GR.clamp(v)); hush = GR.lerp(h0, 1, GR.clamp(v));
          to = { x: GR.lerp(start.x, home.x, v), y: GR.lerp(start.y, home.y, v), w: GR.lerp(start.w, home.w, v), h: GR.lerp(start.h, home.h, v), r: home.r };
          if (open) paint(1);
        } });
        back.set(1);
      }
    } else if (d.axis === 'x') {
      const far = Math.abs(d.dx) > 56, dir = d.dx < 0 ? 1 : -1, n = index + dir;
      const cur = parseFloat(frame.style.translate) || 0;
      frame.style.translate = '';
      if (far && n >= 0 && n < shots.length) {
        mark(-1); show(n); mark(n);
        if (!GR.reduced()) frame.animate([{ opacity: 0, translate: `${dir * 40}px 0` }, { opacity: 1, translate: '0 0' }], { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' });
      } else if (!GR.reduced()) {
        frame.animate([{ translate: `${cur}px 0` }, { translate: '0 0' }], { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' });
      }
    }
  };
  frame.addEventListener('pointerup', release);
  frame.addEventListener('pointercancel', release);
})();
