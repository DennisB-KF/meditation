// A native-feeling scroll wheel. Momentum, rubber-banding and snapping all come from the
// browser's own scroller; this only shapes the rows into a drum and reports the value.

export class Picker {
  #root; #wheel; #rows; #min; #max; #onChange;
  #value;
  #lit = [];
  #frame = 0;

  isOpen = false;

  constructor({ root, wheel, min, max, onChange, onDone }) {
    this.#root = root;
    this.#wheel = wheel;
    this.#min = min;
    this.#max = max;
    this.#onChange = onChange;

    wheel.append(...Array.from({ length: max - min + 1 }, (_, i) => {
      const row = document.createElement('b');
      row.textContent = min + i;
      row.setAttribute('aria-hidden', 'true');
      return row;
    }));
    this.#rows = [...wheel.children];
    wheel.setAttribute('aria-valuemin', min);
    wheel.setAttribute('aria-valuemax', max);

    wheel.addEventListener('scroll', () => {
      this.#frame ||= requestAnimationFrame(() => { this.#frame = 0; this.#shape(); });
    }, { passive: true });

    wheel.addEventListener('click', (event) => {
      const box = wheel.getBoundingClientRect();
      const offset = Math.round((event.clientY - box.top - box.height / 2) / this.#rowHeight);
      if (offset === 0) onDone(); else this.#moveTo(this.#value + offset);
    });

    wheel.addEventListener('keydown', (event) => {
      const step = {
        ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1,
        PageUp: 5, PageDown: -5, Home: -max, End: max,
      }[event.key];
      if (step) this.#moveTo(this.#value + step);
      else if (['Enter', 'Escape', ' '].includes(event.key)) onDone();
      else return;
      event.preventDefault();
    });

    // Rotation changes the wheel's height; keep the chosen row centred.
    new ResizeObserver(() => { if (this.isOpen) this.#centre(this.#value); }).observe(wheel);
  }

  get #rowHeight() { return this.#rows[0].offsetHeight; }

  open(value) {
    this.isOpen = true;
    this.#root.inert = false;
    this.#centre(value);
    this.#wheel.focus({ preventScroll: true });
  }

  /** Closes and returns the value under the band, even if the wheel is still turning. */
  close() {
    this.#shape();
    this.isOpen = false;
    this.#root.inert = true;
    return this.#value;
  }

  #clamp(value) { return Math.min(this.#max, Math.max(this.#min, value)); }

  #centre(value) {
    this.#value = value;
    this.#wheel.scrollTop = (value - this.#min) * this.#rowHeight;
    this.#shape();
  }

  #moveTo(value) {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.#wheel.scrollTo({
      top: (this.#clamp(value) - this.#min) * this.#rowHeight,
      behavior: calm ? 'auto' : 'smooth',
    });
  }

  #shape() {
    if (!this.isOpen) return;
    const centre = this.#wheel.scrollTop / this.#rowHeight;
    const first = Math.max(0, Math.floor(centre) - 3);
    const near = this.#rows.slice(first, first + 8);

    for (const row of this.#lit) if (!near.includes(row)) row.removeAttribute('style');
    near.forEach((row, i) => {
      const d = first + i - centre;
      const far = Math.min(3, Math.abs(d));
      row.style.opacity = (1 - 0.55 * Math.min(1, far) - 0.1 * Math.max(0, far - 1)).toFixed(3);
      row.style.transform = `perspective(520px) rotateX(${(-d * 17).toFixed(2)}deg) scale(${(1 - far * 0.07).toFixed(3)})`;
    });
    this.#lit = near;

    const value = this.#clamp(Math.round(centre) + this.#min);
    this.#wheel.setAttribute('aria-valuenow', value);
    this.#wheel.setAttribute('aria-valuetext', `${value} ${value === 1 ? 'minute' : 'minutes'}`);
    if (value !== this.#value) {
      this.#value = value;
      this.#onChange(value);
    }
  }
}
