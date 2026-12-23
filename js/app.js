import * as audio from './audio.js';
import * as store from './store.js';
import { allowSleep, detent, haptic, installOffline, keepAwake } from './device.js';
import { Picker } from './picker.js';
import { Ring } from './ring.js';
import { countStreak, dayKey, describeStreak } from './streak.js';

const MINUTE = 60_000;
const CHIME_GRACE = 1 * MINUTE;       // later than this, the closing sound would only startle
const COMPLETE_GRACE = 30 * MINUTE;   // later than this, reopen to a fresh timer

const $ = (id) => document.getElementById(id);
const app = $('app');
const action = $('action');
const touch = $('touch');              // lies over the button; see index.html
const time = $('time');
const digits = $('digits');
const streak = $('streak');

const ring = new Ring($('arc'), $('orbit'));
const calm = matchMedia('(prefers-reduced-motion: reduce)');

let phase = 'idle';                   // idle → running → complete
let session = null;                   // { startedAt, endsAt } while running
let minutes = store.loadMinutes();
let leftComplete = false;


// Time. Everything is derived from the clock, never counted, so nothing can drift.

const remaining = () => {
  const length = session.endsAt - session.startedAt;
  return Math.min(length, Math.max(0, session.endsAt - Date.now()));
};
const progress = () => {
  if (phase === 'running') return 1 - remaining() / (session.endsAt - session.startedAt);
  return phase === 'complete' ? 1 : 0;
};
const seconds = () => {
  if (phase === 'running') return Math.ceil(remaining() / 1000);
  return phase === 'complete' ? 0 : minutes * 60;
};
const isOver = () => phase === 'running' && Date.now() >= session.endsAt;


// Drawing

let frame = 0;
let painted = -1;

function draw() {
  frame = 0;
  if (isOver()) complete();
  ring.draw(progress());
  if (seconds() !== painted && !digits.fading) paintDigits();
  if (phase === 'running' || ring.gliding) animate();
}
const animate = () => { frame ||= requestAnimationFrame(draw); };

function paintDigits() {
  painted = seconds();
  const m = Math.floor(painted / 60);
  const s = painted % 60;
  $('minutes').textContent = String(m).padStart(2, '0');
  $('seconds').textContent = String(s).padStart(2, '0');
  time.setAttribute('aria-label', phase === 'running'
    ? `${m} minutes ${s} seconds remaining`
    : `Duration, ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}. Change`);
}

function paintStreak() {
  streak.textContent = describeStreak(countStreak(store.loadDays(), dayKey(new Date())));
}

/** Fade out, repaint with whatever is current by then, fade in. */
function crossfade(element, paint) {
  if (document.hidden) { paint(); return; }
  if (element.fading) return;
  element.fading = true;
  const out = element.animate([{ opacity: 0 }], { duration: 200, easing: 'ease-in', fill: 'forwards' });
  out.onfinish = () => {
    element.fading = false;
    paint();
    out.cancel();
    element.animate([{ opacity: 0, offset: 0 }], { duration: 420, easing: 'ease-out' });
  };
}

function refreshDigits() { if (seconds() !== painted) crossfade(digits, paintDigits); }

function refreshStreak() {
  const next = describeStreak(countStreak(store.loadDays(), dayKey(new Date())));
  if (next !== streak.textContent) crossfade(streak, paintStreak);
}

function speak(message) { $('spoken').textContent = message; }

function enter(next) {
  phase = next;
  app.dataset.phase = next;
  action.setAttribute('aria-label', next === 'running' ? 'Stop' : 'Start');
  time.disabled = next === 'running';
}

/** Let the light travel to its new place instead of jumping there. */
function glideRing() {
  const distance = Math.abs(progress() - ring.shown);
  if (calm.matches || document.hidden) ring.jump(progress());
  else if (distance > 0.002) ring.glide(600 + 900 * distance);
  animate();
}


// Session

function start() {
  if (picker.isOpen) closePicker();
  // The finished ring fades out by itself while the new one begins beneath it.
  if (phase === 'complete') ring.jump(0);

  const startedAt = Date.now();
  session = { startedAt, endsAt: startedAt + minutes * MINUTE };
  store.saveSession(session);

  audio.begin(session);
  keepAwake();
  run();
  speak('Meditation started');
}

function run() {
  enter('running');
  glideRing();
  refreshDigits();
}

function stop() {
  store.clearSession();
  audio.rest();
  toIdle();
  speak('Meditation stopped');
}

function toIdle() {
  allowSleep();
  if (phase === 'complete') ring.jump(0);
  session = null;
  enter('idle');
  glideRing();
  refreshDigits();
}

function complete() {
  const { endsAt } = session;
  const late = Date.now() - endsAt;
  store.addDay(dayKey(new Date(endsAt)));
  store.clearSession();
  session = null;
  leftComplete = false;

  if (late <= CHIME_GRACE) audio.finish(); else audio.rest();
  if (late > COMPLETE_GRACE) {
    toIdle();
  } else {
    allowSleep();
    enter('complete');
    glideRing();
    refreshDigits();
    speak('Meditation complete');
  }
  refreshStreak();
}


// Duration

const picker = new Picker({
  root: $('picker'),
  wheel: $('wheel'),
  min: store.MIN_MINUTES,
  max: store.MAX_MINUTES,
  onChange(value) {
    minutes = value;
    paintDigits();
    detent();
    clearTimeout(picker.saving);
    picker.saving = setTimeout(() => store.saveMinutes(minutes), 200);
  },
  onDone: () => { haptic(); closePicker(); time.focus({ preventScroll: true }); },
});

function openPicker() {
  if (phase === 'complete') toIdle();
  app.toggleAttribute('data-picking', true);
  time.inert = true;
  picker.open(minutes);
}

function closePicker() {
  minutes = picker.close();
  clearTimeout(picker.saving);
  store.saveMinutes(minutes);
  app.toggleAttribute('data-picking', false);
  time.inert = false;
  paintDigits();
}


// Touch

let lastPress = -Infinity;
function press() {
  // A nervous double tap must not start and immediately stop.
  if (performance.now() - lastPress < 450) return;
  lastPress = performance.now();
  haptic();
  if (phase === 'running') stop(); else start();
}
action.addEventListener('click', press);   // keyboard and VoiceOver
touch.addEventListener('click', press);

time.addEventListener('click', () => { haptic(); openPicker(); });

// Respond the instant a finger lands, and let even the quickest tap be seen.
for (const [surface, button] of [[touch, action], [time, time]]) {
  surface.addEventListener('pointerdown', () => button.classList.add('pressed'));
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
    surface.addEventListener(type, () => setTimeout(() => button.classList.remove('pressed'), 90));
  }
}

document.addEventListener('pointerdown', (event) => {
  if (picker.isOpen && !$('wheel').contains(event.target) && event.target !== touch) closePicker();
});

// After a restart mid-session iOS needs one touch, anywhere, before sound may play again.
for (const type of ['touchend', 'click']) {
  document.addEventListener(type, () => {
    if (phase === 'running') { audio.sustain(session); keepAwake(); }
  }, { passive: true });
}

for (const type of ['gesturestart', 'dblclick', 'contextmenu']) {
  document.addEventListener(type, (event) => event.preventDefault());
}


// Interruptions: locking, switching apps, calls, restarts, midnight

function returnToApp() {
  if (document.hidden) { leftComplete = phase === 'complete'; return; }
  if (isOver()) {
    complete();
  } else if (phase === 'running') {
    audio.sustain(session);
    keepAwake();
    run();
  } else if (phase === 'complete' && leftComplete) {
    toIdle();
  }
  refreshStreak();
}
document.addEventListener('visibilitychange', returnToApp);
addEventListener('pageshow', (event) => { if (event.persisted) returnToApp(); });

// requestAnimationFrame sleeps with the screen; these two do not.
audio.onHeartbeat(() => { if (isOver()) complete(); });
setInterval(() => { if (isOver()) complete(); }, 500);

(function atMidnight() {
  const next = new Date();
  next.setHours(24, 0, 1, 0);
  setTimeout(() => { refreshStreak(); atMidnight(); }, next - Date.now());
})();


// Launch

paintStreak();
session = store.loadSession();
if (session) {
  phase = 'running';
  if (isOver()) complete(); else { keepAwake(); run(); }
}
enter(phase);
paintDigits();
animate();

audio.loadSounds();
installOffline();
