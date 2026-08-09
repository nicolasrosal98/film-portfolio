import './styles/main.css';
import * as THREE from 'three';
import { Timer } from 'three';

import { sections, look } from './config/portfolio.js';
import { CameraRig, fovForAspect } from './core/cameraRig.js';
import { ScrollController, prefersReducedMotion } from './core/scrollController.js';
import { buildEnvironment } from './world/environment.js';
import { buildSections } from './world/sections.js';
import { setAnisotropy, setAccent } from './world/textures.js';
import { buildComposer } from './postfx/composer.js';
import { Hud } from './ui/hud.js';

class Portfolio {
  constructor() {
    this.canvas = document.getElementById('viewport');
    this.reducedMotion = prefersReducedMotion();

    // Timer over Clock: it reads the rAF timestamp and, once connected to the
    // document, zeroes the delta while the tab is hidden instead of banking it.
    this.timer = new Timer();
    this.timer.connect(document);
    this.elapsed = 0;

    this.pointer = new THREE.Vector2(); // -1..1, for parallax
    this.ndc = new THREE.Vector2(); // for raycasting
    this.raycaster = new THREE.Raycaster();
    // Bounded so the crosshair can't pick up a plate from the section behind.
    this.raycaster.far = 34;
    this.hovered = null;
    this.frame = 0;

    this.flash = 0;
    this.blur = 0;

    // Rolling frame-time average, used to shed pixel ratio on weak GPUs.
    this.frameTimes = [];
    this.qualityReduced = false;
  }

  async start() {
    this.applyLook();
    this.setupRenderer();
    this.setupScene();

    this.hud = new Hud({
      sections,
      onJump: (index) => this.scroll.scrollToProgress(this.rig.progressForSection(index)),
    });

    await this.build();

    this.scroll = new ScrollController({
      track: document.getElementById('scroll-track'),
      sectionCount: sections.length,
    });

    this.bindEvents();
    this.applyMatte();

    this.hud.roll();
    this.timer.reset();
    this.renderer.setAnimationLoop((time) => this.tick(time));
  }

  /* ── setup ─────────────────────────────────────────────────────────────── */

  /** One accent value in the config drives the CSS, the canvas art and the 3D. */
  applyLook() {
    if (!look.accent) return;
    document.documentElement.style.setProperty('--accent', look.accent);
    setAccent(look.accent);
  }

  setupRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.45;
    setAnisotropy(this.renderer.capabilities.getMaxAnisotropy());
  }

  setupScene() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      fovForAspect(sections[0].lens ?? 35, window.innerWidth / window.innerHeight),
      window.innerWidth / window.innerHeight,
      0.1,
      600
    );
    this.manager = new THREE.LoadingManager();
  }

  /** Builds the world in steps so the boot bar reflects real work. */
  async build() {
    const steps = [
      [
        'CALIBRATING SENSOR',
        () => {
          buildEnvironment(this.scene, sections, look);
          this.dust = this.scene.getObjectByName('dust');
        },
      ],
      [
        'LOADING MAGAZINE',
        () => {
          const built = buildSections(this.scene, sections, look, this.manager);
          this.interactive = built.interactive;
        },
      ],
      [
        'MOUNTING LENS',
        () => {
          this.rig = new CameraRig(this.camera, sections);
          this.rig.handheld = this.reducedMotion ? 0 : 1;
        },
      ],
      [
        'SETTING WHITE BALANCE',
        () => {
          const fx = buildComposer(this.renderer, this.scene, this.camera, look);
          this.composer = fx.composer;
          this.viewfinder = fx.viewfinder;
          if (this.reducedMotion) this.viewfinder.uniforms.uGrain.value *= 0.4;
        },
      ],
      [
        'RACKING FOCUS',
        () => {
          // Warm the shader cache before the mattes open, so the first frame
          // after the reveal isn't the one that compiles everything.
          this.renderer.compile(this.scene, this.camera);
        },
      ],
    ];

    for (let i = 0; i < steps.length; i++) {
      const [label, run] = steps[i];
      this.hud.setBootStatus(label);
      this.hud.setBootProgress(i / steps.length);
      await nextFrame();
      run();
      this.hud.setBootProgress((i + 1) / steps.length);
    }

    await wait(320);
  }

  bindEvents() {
    window.addEventListener('resize', () => this.onResize());

    window.addEventListener(
      'pointermove',
      (e) => {
        const x = (e.clientX / window.innerWidth) * 2 - 1;
        const y = (e.clientY / window.innerHeight) * 2 - 1;
        this.pointer.set(x, -y);
        this.ndc.set(x, -y);
      },
      { passive: true }
    );

    window.addEventListener('pointerleave', () => this.pointer.set(0, 0), { passive: true });

    this.canvas.addEventListener('click', () => {
      const url = this.hovered?.userData.item?.url;
      if (url) window.open(url, '_blank', 'noopener');
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'h' || e.key === 'H') this.hud.toggle();
    });
  }

  /* ── frame ─────────────────────────────────────────────────────────────── */

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.viewfinder?.uniforms.uResolution.value.set(
      w * this.renderer.getPixelRatio(),
      h * this.renderer.getPixelRatio()
    );
    if (this.dust) {
      this.dust.userData.material.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio, 2);
    }
    this.applyMatte();
  }

  /** Letterbox height for the configured aspect ratio, capped so phones aren't slits. */
  applyMatte() {
    const ratio = look.letterbox;
    if (!ratio) {
      document.documentElement.style.setProperty('--matte', '0px');
      return;
    }
    const bar = Math.min(
      window.innerHeight * 0.12,
      Math.max(0, (window.innerHeight - window.innerWidth / ratio) / 2)
    );
    document.documentElement.style.setProperty('--matte', `${Math.round(bar)}px`);
  }

  tick(time) {
    if (document.hidden) return;

    this.timer.update(time);
    const dt = Math.min(this.timer.getDelta(), 0.1);
    this.elapsed += dt;
    this.frame++;

    const progress = this.scroll.update(dt);
    const velocity = this.scroll.velocity;

    this.rig.update(progress, this.elapsed, dt, this.pointer, velocity);

    const activeIndex = this.rig.activeIndex(progress);
    if (activeIndex !== this._lastActive) {
      if (this._lastActive !== undefined) this.flash = 0.1;
      this._lastActive = activeIndex;
    }

    if (this.dust) this.dust.userData.material.uniforms.uTime.value = this.elapsed;

    this.updateHover(dt);
    this.updateViewfinder(dt, velocity);

    this.hud.update({
      elapsed: this.elapsed,
      progress,
      activeIndex,
      lens: this.rig.lensAt(progress),
      focusDistance: this.rig.focusDistance,
      velocity,
      hasScrolled: this.scroll.hasScrolled,
    });

    this.composer.render(dt);
    this.trackQuality(dt);
  }

  /** Raycast on a subset of frames — it's for a hover readout, not physics. */
  updateHover(dt) {
    if (this.frame % 4 === 0 && this.interactive?.length) {
      this.raycaster.setFromCamera(this.ndc, this.camera);
      const hit = this.raycaster.intersectObjects(this.interactive, false)[0];
      const mesh = hit?.object ?? null;
      if (mesh !== this.hovered) {
        this.hovered = mesh;
        this.hud.setSubject(mesh?.userData.item ?? null);
        document.body.style.cursor = mesh?.userData.item?.url ? 'pointer' : 'crosshair';
      }
    }

    // Ease every plate toward its resting or lifted scale.
    const damp = 1 - Math.exp(-8 * dt);
    for (const mesh of this.interactive ?? []) {
      const goal = mesh === this.hovered ? mesh.userData.baseScale * 1.045 : mesh.userData.baseScale;
      const next = mesh.scale.x + (goal - mesh.scale.x) * damp;
      mesh.scale.setScalar(next);
    }
  }

  updateViewfinder(dt, velocity) {
    const u = this.viewfinder.uniforms;
    u.uTime.value = this.elapsed;

    // Fast moves throw focus and smear the colour fringing, then settle.
    const speed = Math.min(Math.abs(velocity) * 3.2, 1);
    const targetBlur = speed * 0.0032;
    this.blur += (targetBlur - this.blur) * (1 - Math.exp(-6 * dt));
    u.uBlur.value = this.blur;
    u.uAberration.value = (look.aberration ?? 0.0022) * (1 + speed * 2.2);

    this.flash = Math.max(0, this.flash - dt * 0.55);
    u.uFlash.value = this.flash;
  }

  /**
   * If the post chain is too much for the GPU, drop the pixel ratio once
   * rather than letting the whole thing crawl.
   */
  trackQuality(dt) {
    if (this.qualityReduced || this.frame < 90) return;
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 60) return;

    const average = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes.length = 0;

    if (average > 0.028 && this.renderer.getPixelRatio() > 1) {
      this.renderer.setPixelRatio(1);
      this.composer.setPixelRatio(1);
      this.onResize();
      this.qualityReduced = true;
    }
  }
}

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

new Portfolio().start().catch((error) => {
  console.error(error);
  const status = document.getElementById('boot-status');
  if (status) {
    status.textContent = 'SENSOR FAULT — WEBGL UNAVAILABLE';
    status.style.color = '#ff5b2e';
  }
});
