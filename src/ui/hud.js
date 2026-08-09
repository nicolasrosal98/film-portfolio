/**
 * Viewfinder HUD.
 *
 * Owns every DOM readout on top of the canvas: timecode, lens data, focus
 * state, section markers and the boot sequence. Values come from the render
 * loop; nothing here touches three.js.
 */
export class Hud {
  constructor({ sections, onJump }) {
    this.sections = sections;
    this.onJump = onJump;

    this.el = {
      hud: document.getElementById('hud'),
      timecode: document.getElementById('timecode'),
      lens: document.getElementById('lens'),
      focusDistance: document.getElementById('focus-distance'),
      focusBox: document.getElementById('focus-box'),
      focusState: document.getElementById('focus-state'),
      markers: document.getElementById('markers'),
      clip: document.getElementById('clip'),
      clipTitle: document.getElementById('clip-title'),
      clipSub: document.getElementById('clip-sub'),
      endcard: document.getElementById('endcard'),
      subject: document.getElementById('subject'),
      progressFill: document.getElementById('progress-fill'),
      progressPct: document.getElementById('progress-pct'),
      hint: document.getElementById('hint'),
      boot: document.getElementById('boot'),
      bootFill: document.getElementById('boot-fill'),
      bootStatus: document.getElementById('boot-status'),
      meters: document.querySelectorAll('.meters i'),
    };

    this.activeIndex = -1;
    this.huntUntil = 0;
    this._lastTimecode = '';
    this._lastLens = '';
    this._lastFocus = '';
    this._lastPct = -1;
    this._subjectKey = null;

    this.buildMarkers();
    this.buildEndcard();
  }

  buildMarkers() {
    const frag = document.createDocumentFragment();
    this.markerButtons = this.sections.map((section, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'marker';
      button.textContent = section.label;
      button.addEventListener('click', () => this.onJump?.(index));
      frag.appendChild(button);
      return button;
    });
    this.el.markers.appendChild(frag);
  }

  /** Anchors for the end card: a mailto plus whatever links the config lists. */
  buildEndcard() {
    const contact = this.sections.find((s) => s.email || s.links?.length);
    if (!contact) return;

    const entries = [];
    if (contact.email) entries.push({ label: contact.email, url: `mailto:${contact.email}` });
    entries.push(...(contact.links ?? []));

    const frag = document.createDocumentFragment();
    for (const { label, url } of entries) {
      const a = document.createElement('a');
      a.className = 'mono';
      a.href = url;
      a.textContent = label;
      if (!url.startsWith('mailto:')) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
      frag.appendChild(a);
    }
    this.el.endcard.appendChild(frag);
    this.endcardSection = contact;
  }

  /* ── boot ──────────────────────────────────────────────────────────────── */

  setBootProgress(ratio) {
    this.el.bootFill.style.width = `${Math.round(ratio * 100)}%`;
  }

  setBootStatus(text) {
    this.el.bootStatus.textContent = text;
  }

  roll() {
    this.el.boot.classList.add('is-done');
    document.body.classList.add('is-rolling');
    this.el.hud.classList.add('is-live');
  }

  toggle() {
    this.el.hud.classList.toggle('is-hidden');
  }

  /* ── per-frame ─────────────────────────────────────────────────────────── */

  update({ elapsed, progress, activeIndex, lens, focusDistance, velocity, hasScrolled }) {
    // Timecode at 24 fps, counting from the moment the camera rolled.
    const total = Math.max(0, elapsed);
    const frames = Math.floor((total * 24) % 24);
    const seconds = Math.floor(total % 60);
    const minutes = Math.floor((total / 60) % 60);
    const hours = Math.floor(total / 3600);
    const tc = `${p(hours)}:${p(minutes)}:${p(seconds)}:${p(frames)}`;
    if (tc !== this._lastTimecode) {
      this.el.timecode.textContent = tc;
      this._lastTimecode = tc;
    }

    const lensText = `${Math.round(lens)}mm`;
    if (lensText !== this._lastLens) {
      this.el.lens.textContent = lensText;
      this._lastLens = lensText;
    }

    const focusText = `FOCUS ${focusDistance.toFixed(1)} m`;
    if (focusText !== this._lastFocus) {
      this.el.focusDistance.textContent = focusText;
      this._lastFocus = focusText;
    }

    const pct = Math.round(progress * 100);
    if (pct !== this._lastPct) {
      this.el.progressFill.style.width = `${pct}%`;
      this.el.progressPct.textContent = p(pct);
      this._lastPct = pct;
    }

    if (activeIndex !== this.activeIndex) {
      this.activeIndex = activeIndex;
      this.markerButtons.forEach((b, i) => b.classList.toggle('is-active', i === activeIndex));
      this.setClip(this.sections[activeIndex]);
      this.startFocusHunt(elapsed);
    }

    // Focus hunts for a beat after a section change, then locks.
    const hunting = elapsed < this.huntUntil;
    this.el.focusBox.classList.toggle('is-hunting', hunting);
    this.el.focusState.textContent = hunting ? 'AF ···' : 'LOCK';

    // Audio meters idle low and jump with camera movement.
    const drive = Math.min(1, Math.abs(velocity) * 5);
    this.el.meters.forEach((meter, i) => {
      const wobble = (Math.sin(elapsed * (7 + i * 3)) * 0.5 + 0.5) * 0.18;
      meter.style.setProperty('--level', (0.12 + wobble + drive * 0.7).toFixed(3));
    });

    if (hasScrolled) this.el.hint.classList.add('is-gone');
  }

  /**
   * Names the section being viewed. Suppressed on sections that already carry
   * their own full-frame text in 3D (the slate and the end card), so the two
   * don't say the same thing twice.
   */
  setClip(section) {
    this.el.endcard.classList.toggle('is-on', section === this.endcardSection);

    const show = Boolean(section?.items?.length && section.heading);
    this.el.clip.classList.toggle('is-on', show);
    if (!show) return;
    this.el.clipTitle.textContent = section.heading;
    this.el.clipSub.textContent = section.sub ?? '';
  }

  startFocusHunt(elapsed) {
    this.huntUntil = elapsed + 0.75;
  }

  /** Shows the hovered object's title under the frame. */
  setSubject(item) {
    const key = item ? `${item.kind}:${item.title ?? item.caption ?? ''}` : null;
    if (key === this._subjectKey) return;
    this._subjectKey = key;

    if (!item) {
      this.el.subject.classList.remove('is-on');
      return;
    }

    const title = item.title ?? item.caption ?? '';
    const detail =
      item.kind === 'film'
        ? `${item.year} · ${item.role}`
        : item.kind === 'education'
          ? `${item.place} · ${item.years}`
          : 'STILL';

    this.el.subject.innerHTML = '';
    const strong = document.createElement('span');
    strong.textContent = title;
    const em = document.createElement('span');
    em.className = 'dim';
    em.textContent = `  ${detail}`;
    this.el.subject.append(strong, em);
    this.el.subject.classList.add('is-on');
  }
}

function p(n) {
  return String(n).padStart(2, '0');
}
