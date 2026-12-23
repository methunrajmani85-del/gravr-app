/* The set at the top of the home page. Scrolling puts the plates on, takes
   the athlete down and up, and logs it; scrolling back undoes it. The
   pictures are rendered from the app's own scene. The dots behind are one
   even halftone, as in the app; a logged set runs through them once. */
(() => {
  'use strict';
  const root = document.querySelector('.lift');
  if (!root || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const LOAD = 16, REP = 27;                       // pictures 0–15 load the bar, 15–42 are the way down
  const pin = root.querySelector('.lift__pin'), body = root.querySelector('.lift__body'), dots = root.querySelector('.lift__dots');
  const steps = [...root.querySelectorAll('.step')], set = root.querySelector('.set');
  const kg = set.querySelector('[data-kg]'), log = set.querySelector('.set__log');
  const b = body.getContext('2d'), d = dots.getContext('2d');
  const light = matchMedia('(prefers-color-scheme: light)');
  const clamp = (v, a = 0, z = 1) => Math.min(z, Math.max(a, v));
  const ease = t => t * t * (3 - 2 * t);
  const part = (p, a, z) => clamp((p - a) / (z - a));

  let pictures = [], w = 0, h = 0, ratio = 1, small = false, place = { x: 0, y: 0, s: 0 };
  let p = -1, goal = 0, raf = 0, last = 0, step = -1, wave = -1, seen = true;
  const pointer = { x: -1e4, y: 0, on: 0, goal: 0 };

  function fetchPictures() {
    const look = light.matches ? 'light' : 'dark', set = pictures = [];
    const get = i => new Promise(done => {
      const image = new Image();
      image.onload = image.onerror = () => { if (image.naturalWidth) set[i] = image; done(); };
      image.src = `img/squat/${look}/${String(i).padStart(2, '0')}.webp`;
    });
    // The first, then every fourth so an early scroll has something to show.
    const order = [...Array(LOAD + REP).keys()].sort((a, z) => (a % 4 ? 1 : 0) - (z % 4 ? 1 : 0) || a - z);
    get(0).then(async () => {
      if (set !== pictures) return;
      root.classList.add('is-live'); wake();
      const lanes = [0, 1, 2, 3].map(async lane => { for (let i = lane; i < order.length; i += 4) { await get(order[i]); if (set === pictures) wake(); } });
      await Promise.all(lanes);
    });
  }

  function measure() {
    w = pin.clientWidth; h = pin.clientHeight; ratio = Math.min(devicePixelRatio || 1, 2); small = w < 900;
    for (const c of [body, dots]) { c.width = Math.round(w * ratio); c.height = Math.round(h * ratio); }
    // The feet stand at 87% of the picture.
    if (small) { const s = Math.min(w * 1.12, h * .56); place = { x: (w - s) / 2, y: Math.max(14, h * .5 - s * .87), s }; }
    else { const s = Math.min(h * 1.06, w * .66); place = { x: w - s - Math.max(0, (w - 1500) / 2) + s * .02, y: h * .94 - s * .87, s }; }
    read(); wake();
  }

  function read() {
    const box = root.getBoundingClientRect(), span = box.height - innerHeight;
    goal = span > 0 ? clamp(-box.top / span) : 0;
    if (p < 0) p = goal;
    seen = box.bottom > 0;
    wake();
  }
  const wake = () => { if (!raf && seen) { raf = requestAnimationFrame(frame); } };

  const nearest = i => { for (let k = 0; k < LOAD + REP; k++) { if (pictures[i - k]) return pictures[i - k]; if (pictures[i + k]) return pictures[i + k]; } };

  function frame(now) {
    raf = 0;
    const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
    p += (goal - p) * (1 - Math.exp(-dt * 11));
    if (Math.abs(goal - p) < .0003) p = goal;
    pointer.on += (pointer.goal - pointer.on) * (1 - Math.exp(-dt * 7));
    if (wave >= 0) { wave += dt / 1.25; if (wave > 1) wave = -1; }

    const loading = part(p, .15, .38), way = part(p, .47, .77), depth = ease(way < .5 ? way * 2 : 2 - way * 2), logged = p > .86;
    drawBody(loading, depth);
    drawDots();
    words(p, loading, way, logged);
    if (p !== goal || wave >= 0 || Math.abs(pointer.goal - pointer.on) > .01) wake();
  }

  function drawBody(loading, depth) {
    b.setTransform(ratio, 0, 0, ratio, 0, 0); b.clearRect(0, 0, w, h);
    const image = nearest(Math.round(depth > 0 ? LOAD - 1 + depth * REP : loading * (LOAD - 1)));
    if (image) b.drawImage(image, place.x, place.y, place.s, place.s);
  }

  function drawDots() {
    d.setTransform(ratio, 0, 0, ratio, 0, 0); d.clearRect(0, 0, w, h);
    const gap = small ? 11 : 13, cx = place.x + place.s * .5, cy = place.y + place.s * .4;
    const ink = light.matches ? '22,20,15' : '245,245,247', hot = light.matches ? '201,56,7' : '255,129,73', front = wave * Math.hypot(w, h) * .8;
    const dot = (x, y, r) => { d.moveTo(x + r, y); d.arc(x, y, r, 0, 7); }, lit = [];
    d.fillStyle = `rgba(${ink},${light.matches ? .13 : .11})`; d.beginPath();
    for (let row = 0, y = gap / 2; y < h; y += gap, row++) for (let x = row % 2 ? gap : gap / 2; x < w; x += gap) {
      let r = 1;
      if (pointer.on > .01) r += .7 * Math.max(0, 1 - Math.hypot(pointer.x - x, pointer.y - y) / 130) * pointer.on;
      if (wave >= 0) { const k = Math.max(0, 1 - Math.abs(Math.hypot(cx - x, cy - y) - front) / 70) * (1 - wave); if (k > .02) { lit.push([x, y, 1 + 1.1 * k, k]); continue; } }
      dot(x, y, r);
    }
    d.fill();
    for (const [x, y, r, k] of lit) { d.fillStyle = `rgba(${hot},${Math.max(.12, k).toFixed(2)})`; d.beginPath(); dot(x, y, r); d.fill(); }
  }

  let shown = '', rest = 0, timer = 0;
  function words(p, loading, way, logged) {
    const now = p < .13 ? 0 : p < .44 ? 1 : p < .8 ? 2 : 3;
    if (now !== step) { steps.forEach((s, i) => { s.classList.toggle('on', i === now); s.style.setProperty('--way', i < now ? -1 : 1); }); step = now; }
    // The bar is 20; a pair of 25s, another, then the 10s.
    const on = loading < .3 ? 20 : loading < .62 ? 70 : loading < .92 ? 120 : 140;
    if (kg.textContent !== String(on)) kg.textContent = on;
    set.classList.toggle('is-pressed', p > .83 && !logged);
    if (logged && !set.classList.contains('is-logged')) {
      set.classList.add('is-logged'); wave = 0; rest = 180; tell();
      timer = setInterval(() => { rest = Math.max(0, rest - 1); tell(); }, 1000);
    } else if (!logged && set.classList.contains('is-logged')) { set.classList.remove('is-logged'); clearInterval(timer); }
    if (!logged && shown !== 'Log set 3') log.textContent = shown = 'Log set 3';
  }
  const tell = () => { log.textContent = shown = `Rest ${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')}`; };

  addEventListener('scroll', read, { passive: true });
  new ResizeObserver(measure).observe(pin);
  light.addEventListener('change', () => { fetchPictures(); wake(); });
  if (matchMedia('(hover: hover)').matches) {
    pin.addEventListener('pointermove', e => { const r = pin.getBoundingClientRect(); pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; pointer.goal = 1; wake(); });
    pin.addEventListener('pointerleave', () => { pointer.goal = 0; wake(); });
  }
  measure(); fetchPictures();
})();
