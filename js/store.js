// Everything the app remembers, kept in localStorage on this device only.

export const MIN_MINUTES = 1;
export const MAX_MINUTES = 90;
const DEFAULT_MINUTES = 10;

const memory = new Map();   // stands in if storage is blocked

function read(name) {
  try {
    const raw = localStorage.getItem(`meditation.${name}`);
    return raw === null ? memory.get(name) : JSON.parse(raw);
  } catch {
    return memory.get(name);
  }
}

function write(name, value) {
  memory.set(name, value);
  try { localStorage.setItem(`meditation.${name}`, JSON.stringify(value)); } catch { /* memory only */ }
}

const validMinutes = (n) => Number.isInteger(n) && n >= MIN_MINUTES && n <= MAX_MINUTES;

export function loadMinutes() {
  const minutes = read('minutes');
  return validMinutes(minutes) ? minutes : DEFAULT_MINUTES;
}
export const saveMinutes = (minutes) => write('minutes', minutes);

/** The session in progress, or null. Two timestamps are all that is needed to resume it. */
export function loadSession() {
  const s = read('session');
  const length = s ? s.endsAt - s.startedAt : 0;
  return length >= MIN_MINUTES * 60000 && length <= MAX_MINUTES * 60000 ? s : null;
}
export const saveSession = (session) => write('session', session);
export const clearSession = () => write('session', null);

/** Calendar days with at least one completed session. */
export function loadDays() {
  const days = read('days');
  return Array.isArray(days) ? days.filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)) : [];
}
export function addDay(key) {
  const days = loadDays();
  if (!days.includes(key)) write('days', [...days, key].sort());
}
