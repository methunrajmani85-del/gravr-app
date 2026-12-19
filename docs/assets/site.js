'use strict';

// The studio's stories: three real screens from the app, and what they show.
const stories = {
  overview: {
    title: 'Log every set. Beat last week.',
    line: 'A lifting and food log for iPhone, with a coach that has read every set.',
    screens: [['train', 'Train: today’s workout, ready to preview'],
      ['logger', 'The logger in the middle of a set'],
      ['coach', 'Coach: today’s reading and questions to ask']]
  },
  workout: {
    title: 'Log a set in a tap.',
    line: 'Last time’s weight and reps are already there, and rest starts on its own.',
    screens: [['preview', 'A workout before it starts, fitted to today'],
      ['logger', 'Logging a set of squats'],
      ['rest', 'The rest timer between sets']]
  },
  coach: {
    title: 'A coach that has read your log.',
    line: 'Ask about any lift. It answers from your own sessions, draws the chart, and shows what it changed.',
    screens: [['coach', 'Coach, before you ask'],
      ['chat', 'An answer with a chart drawn from the log'],
      ['review', 'A review of the last session']]
  },
  progress: {
    title: 'See it add up.',
    line: 'Records as you set them, your week’s load, and every session kept.',
    screens: [['data', 'Training volume over six weeks'],
      ['receipt', 'The receipt for a finished session'],
      ['records', 'Personal records']]
  },
  food: {
    title: 'Food, counted.',
    line: 'Photograph a meal, describe it or type it. What’s left today follows your training.',
    screens: [['food', 'Today’s calories and macros'],
      ['meal', 'A meal read from a photo, item by item'],
      ['water', 'Water through the day']]
  },
  'first-run': {
    title: 'Your week in a minute.',
    line: 'Pick a goal, your days and your kit, and GRAVR drafts the plan.',
    screens: [['welcome', 'The welcome screen'],
      ['goal', 'Choosing what brings you to the gym'],
      ['week', 'Choosing training days and equipment']]
  },
  plans: {
    title: 'Your week, or a programme.',
    line: 'Build it by hand, draft it from your goal, or ask the coach to write it.',
    screens: [['plan', 'This week’s plan'],
      ['library', 'The exercise library, 1,365 lifts'],
      ['exercise', 'One exercise, animated, with its form guide']]
  }
};

const still = matchMedia('(prefers-reduced-motion: reduce)');
const studio = document.querySelector('.studio');
const devices = [...document.querySelectorAll('.stage .device')];
const pills = [...document.querySelectorAll('.pills [data-story]')];
const title = document.getElementById('story-title');
const line = document.getElementById('story-line');
let current = pills.find(p => p.getAttribute('aria-pressed') === 'true')?.dataset.story || 'overview';
let turn = 0;

const source = name => `img/screens/${name}.webp`;

function arrive() {
  if (still.matches) return;
  devices.forEach((device, i) => {
    device.classList.remove('arrive');
    void device.offsetWidth; // restart the animation
    device.style.setProperty('--delay', `${i * 80}ms`);
    device.classList.add('arrive');
  });
}

async function select(key, { push = true } = {}) {
  const story = stories[key];
  if (!story || key === current) return;
  current = key;
  const mine = ++turn;
  pills.forEach(p => p.setAttribute('aria-pressed', String(p.dataset.story === key)));
  if (push) history.replaceState(null, '', `#${key}`);

  // Decode the new screens before anything leaves, so nothing flashes.
  const images = story.screens.map(([name]) => {
    const img = new Image();
    img.src = source(name);
    return img.decode().catch(() => {});
  });
  devices.forEach(d => d.classList.add('leave'));
  await Promise.all([...images, new Promise(r => setTimeout(r, still.matches ? 0 : 220))]);
  if (mine !== turn) return;

  title.textContent = story.title;
  line.textContent = story.line;
  devices.forEach((device, i) => {
    const [name, alt] = story.screens[i];
    const img = device.querySelector('img');
    img.src = source(name);
    img.alt = alt;
    device.classList.remove('leave');
  });
  arrive();
  const stage = document.querySelector('.stage');
  if (stage.scrollWidth > stage.clientWidth) stage.scrollTo({ left: 0, behavior: still.matches ? 'auto' : 'smooth' });
}

pills.forEach((pill, i) => {
  pill.addEventListener('click', () => select(pill.dataset.story));
  pill.addEventListener('pointerenter', () => stories[pill.dataset.story].screens
    .forEach(([name]) => { new Image().src = source(name); }), { once: true });
  // Arrow keys walk the stories like a tab bar.
  pill.addEventListener('keydown', e => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = pills[(i + step + pills.length) % pills.length];
    next.focus();
    select(next.dataset.story);
  });
});

// A soft light follows the pointer across the studio.
if (matchMedia('(hover: hover)').matches) {
  let frame = 0;
  studio.addEventListener('pointermove', e => {
    if (still.matches || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const r = studio.getBoundingClientRect();
      studio.style.setProperty('--mx', `${e.clientX - r.left}px`);
      studio.style.setProperty('--my', `${e.clientY - r.top}px`);
      studio.style.setProperty('--spot', '1');
    });
  });
  studio.addEventListener('pointerleave', () => studio.style.setProperty('--spot', '0'));
}

const linked = location.hash.slice(1);
if (stories[linked] && linked !== current) select(linked, { push: false });
else arrive();
