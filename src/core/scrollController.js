/**
 * Scroll input.
 *
 * A tall, empty track element gives the page real height, so we inherit native
 * trackpad inertia, touch fling, scrollbar dragging, Page Up/Down and Home/End
 * for free. We only read scrollY and damp it — no scroll-jacking.
 */
export class ScrollController {
  constructor({ track, sectionCount, viewportsPerSection = 1.15, damping = 4.5 }) {
    this.track = track;
    this.sectionCount = sectionCount;
    this.viewportsPerSection = viewportsPerSection;
    this.damping = damping;

    this.progress = 0; // damped, drives the camera
    this.target = 0; // raw, straight off the scrollbar
    this.velocity = 0; // per-second change in progress
    this.hasScrolled = false;

    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

    this._onScroll = () => {
      this.target = this.readTarget();
      if (!this.hasScrolled && window.scrollY > 4) this.hasScrolled = true;
    };
    this._onResize = () => this.resize();

    window.addEventListener('scroll', this._onScroll, { passive: true });
    window.addEventListener('resize', this._onResize);

    this.resize();
    window.scrollTo(0, 0);
  }

  get maxScroll() {
    return Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  }

  readTarget() {
    return Math.min(1, Math.max(0, window.scrollY / this.maxScroll));
  }

  resize() {
    const height = (this.sectionCount + 1) * window.innerHeight * this.viewportsPerSection;
    this.track.style.height = `${Math.round(height)}px`;
    this.target = this.readTarget();
  }

  update(dt) {
    const previous = this.progress;
    const factor = 1 - Math.exp(-this.damping * Math.min(dt, 0.1));
    this.progress += (this.target - this.progress) * factor;
    this.velocity = dt > 0 ? (this.progress - previous) / dt : 0;
    return this.progress;
  }

  /** Scrolls so a given normalised progress lands under the playhead. */
  scrollToProgress(progress, smooth = true) {
    window.scrollTo({
      top: progress * this.maxScroll,
      behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto',
    });
  }

  dispose() {
    window.removeEventListener('scroll', this._onScroll);
    window.removeEventListener('resize', this._onResize);
  }
}

export function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
