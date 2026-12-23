/* Small things every page shares: the row of lifts can be pushed along with
   a mouse, films play only while they are on screen, and the weight drops
   into its ring at the end. */
(() => {
  'use strict';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  for (const row of document.querySelectorAll('.lifts__row')) {
    let from = null, speed = 0, last = 0, raf = 0;
    const glide = () => { speed *= .94; row.scrollLeft -= speed; raf = Math.abs(speed) > .3 ? requestAnimationFrame(glide) : (row.classList.remove('is-held'), 0); };
    row.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button) return;
      cancelAnimationFrame(raf); from = e.clientX; last = e.clientX; speed = 0; row.classList.add('is-held'); row.setPointerCapture(e.pointerId);
    });
    row.addEventListener('pointermove', e => { if (from === null) return; speed = e.clientX - last; last = e.clientX; row.scrollLeft -= speed; });
    const up = () => { if (from === null) return; from = null; if (still) row.classList.remove('is-held'); else raf = requestAnimationFrame(glide); };
    row.addEventListener('pointerup', up); row.addEventListener('pointercancel', up);
  }

  const films = [...document.querySelectorAll('video[data-film]')];
  if (films.length) {
    const light = matchMedia('(prefers-color-scheme: light)');
    const dress = film => { const look = light.matches ? 'light' : 'dark'; film.poster = `img/${film.dataset.film}-${look}.webp`; if (!still) { film.src = `img/${film.dataset.film}-${look}.mp4`; } };
    films.forEach(dress);
    light.addEventListener('change', () => films.forEach(dress));
    if (!still) {
      const watch = new IntersectionObserver(all => all.forEach(e => e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause()), { threshold: .35 });
      films.forEach(f => watch.observe(f));
    }
  }

  const end = document.querySelector('.end');
  if (end) new IntersectionObserver((all, watch) => { if (all.some(e => e.isIntersecting)) { end.classList.add('is-seen'); watch.disconnect(); } }, { threshold: .4 }).observe(end);
})();
