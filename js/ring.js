// The progress ring and the light that travels around it.

const CIRCUMFERENCE = 2 * Math.PI * 152;   // matches r in index.html
const IMPERCEPTIBLE = 0.04;                // device pixels

const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

export class Ring {
  #arc; #orbit;
  #shown = 0;
  #painted = -1;
  #glide = null;

  constructor(arc, orbit) {
    this.#arc = arc;
    this.#orbit = orbit;
    arc.style.strokeDasharray = `${CIRCUMFERENCE} ${CIRCUMFERENCE}`;
    this.#paint(0);
  }

  get shown() { return this.#shown; }
  get gliding() { return this.#glide !== null; }

  /** Ease from wherever the light is now to whatever draw() asks for next. */
  glide(duration) {
    this.#glide = { from: this.#shown, start: performance.now(), duration };
  }

  jump(progress) {
    this.#glide = null;
    this.#shown = progress;
    this.#paint(progress);
  }

  draw(progress) {
    let value = progress;
    if (this.#glide) {
      const { from, start, duration } = this.#glide;
      const t = Math.min(1, Math.max(0, (performance.now() - start) / duration));
      value = from + (progress - from) * ease(t);
      if (t === 1) this.#glide = null;
    }
    this.#shown = value;

    // Long sessions move a fraction of a pixel per second. Repaint only when the light has
    // travelled far enough to matter: still perfectly smooth, and far kinder to the battery.
    const travelled = Math.abs(value - this.#painted) * CIRCUMFERENCE * devicePixelRatio;
    if (travelled >= IMPERCEPTIBLE || value === 0 || value === 1) this.#paint(value);
  }

  #paint(value) {
    if (value === this.#painted) return;
    this.#painted = value;
    this.#arc.style.strokeDashoffset = CIRCUMFERENCE * (1 - value);
    this.#arc.style.visibility = value > 0 ? 'visible' : 'hidden';
    this.#orbit.style.transform = `rotate(${value * 360}deg)`;
  }
}
