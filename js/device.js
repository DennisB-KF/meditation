// Small bridges to the hardware. Each one quietly does nothing where unsupported.

/** A light tap. (On iPhone the switch over the button does this; see index.html.) */
export function haptic() {
  try { navigator.vibrate?.(10); } catch { /* no haptics here */ }
}

/** The faint click of a wheel passing a value. */
export function detent() {
  try { navigator.vibrate?.(4); } catch { /* no haptics here */ }
}

let lock = null;
let wanted = false;

/** Keep the screen on. iOS drops the lock whenever the app is hidden, so call again on return. */
export async function keepAwake() {
  wanted = true;
  if (lock || document.hidden || !navigator.wakeLock) return;
  try {
    const granted = await navigator.wakeLock.request('screen');
    if (!wanted || lock) { granted.release(); return; }
    lock = granted;
    lock.addEventListener('release', () => { if (lock === granted) lock = null; });
  } catch { /* low battery, or not allowed yet */ }
}

export function allowSleep() {
  wanted = false;
  lock?.release().catch(() => {});
  lock = null;
}

export function installOffline() {
  try {
    navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
    navigator.storage?.persist?.().catch(() => {});
  } catch { /* embedded or private browsing: the app still runs, just not offline */ }
}
