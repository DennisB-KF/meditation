// Sound.
//
// Three <audio> elements rather than Web Audio: on iPhone, media elements ignore the
// silent switch and are allowed to keep playing behind the lock screen; Web Audio is not.
//
//   begin    one strike of the wooden block
//   end      three slow strikes
//   silence  an inaudible loop that plays for the length of a session. While it plays, iOS
//            keeps the page alive, so the closing strikes can sound with the screen locked.

const PATHS = {
  begin: 'audio/begin.wav',
  end: 'audio/end.wav',
  silence: 'audio/silence.wav',
};

const voices = Object.fromEntries(Object.entries(PATHS).map(([name, path]) => {
  const voice = new Audio();
  voice.preload = 'none';
  voice.src = path;
  return [name, voice];
}));
voices.silence.loop = true;

let unlocking = null;   // resolves once iOS lets the closing sound play by itself
let onPulse = () => {};

/** Hold every file in memory, so playback never waits for the network or the disk. */
export async function loadSounds() {
  await Promise.all(Object.entries(PATHS).map(async ([name, path]) => {
    try {
      const response = await fetch(path);
      if (!response.ok) return;
      const file = new Blob([await response.arrayBuffer()], { type: 'audio/wav' });
      const voice = voices[name];
      if (!voice.paused) return;
      voice.src = URL.createObjectURL(file);
      voice.preload = 'auto';
    } catch { /* keeps its direct path */ }
  }));
}

/** Called a few times a second during a session, even while the screen is locked. */
export function onHeartbeat(callback) { onPulse = callback; }
voices.silence.addEventListener('timeupdate', () => onPulse());
voices.end.addEventListener('ended', () => rest());

async function play(name) {
  const voice = voices[name];
  try {
    if (voice.currentTime > 0) voice.currentTime = 0;
    await voice.play();
    return true;
  } catch (error) {
    if (error.name !== 'NotSupportedError') return false;
    // The in-memory copy was lost (iOS can discard it): fall back to the cached file.
    voice.src = PATHS[name];
    return voice.play().then(() => true, () => false);
  }
}

/** iOS only lets an element play later if it has already been played by a touch. */
function unlock() {
  if (unlocking) return;
  const { end } = voices;
  end.muted = true;
  unlocking = end.play().then(
    () => { end.pause(); end.currentTime = 0; end.muted = false; },
    () => { end.muted = false; unlocking = null; },
  );
}

/** Must be called from a touch. */
export function begin(session) {
  voices.end.pause();
  play('begin');
  sustain(session);
}

/** Must be called from a touch the first time. Safe to repeat. */
export function sustain(session) {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* optional */ }
  unlock();
  if (voices.silence.paused) play('silence');
  describe(session);
}

export async function finish() {
  await unlocking;
  if (!(await play('end'))) rest();
}

export function rest() {
  voices.silence.pause();
  describe(null);
}

// iOS shows whatever is playing on the lock screen. Give it a name and the true position,
// and make sure its pause button cannot silence the end of a session.
function describe(session) {
  const media = navigator.mediaSession;
  if (!media) return;
  try {
    if (!session) {
      media.metadata = null;
      media.playbackState = 'none';
      return;
    }
    media.metadata = new MediaMetadata({
      title: 'Meditation',
      artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }],
    });
    media.playbackState = 'playing';
    const hold = () => { if (voices.silence.paused) voices.silence.play().catch(() => {}); };
    for (const action of ['play', 'pause']) media.setActionHandler(action, hold);
    const duration = (session.endsAt - session.startedAt) / 1000;
    const position = Math.min(duration, Math.max(0, (Date.now() - session.startedAt) / 1000));
    media.setPositionState({ duration, position, playbackRate: 1 });
  } catch { /* cosmetic only */ }
}
