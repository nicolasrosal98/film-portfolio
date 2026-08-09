import * as THREE from 'three';

/**
 * Camera dolly.
 *
 * The whole journey is derived from the sections array, so adding a section in
 * src/config/portfolio.js extends the world and the path together.
 *
 * Layout: sections are strung along -Z, SPACING apart. A section's content sits
 * to the left, right or dead ahead of the corridor; the dolly runs down the
 * middle and *pans* to face each one. Two stations per section (enter/exit)
 * plus a lead-in give the camera something to interpolate between.
 */

export const SPACING = 46;
export const CORRIDOR_START = 22;

/** Where a section's content lives in world space. */
export function sectionAnchor(section, index) {
  const cz = -index * SPACING;
  const dir = section.side === 'left' ? -1 : section.side === 'right' ? 1 : 0;
  const height = section.kind === 'education' ? 3.6 : section.side === 'center' ? 2.4 : 2.6;
  return {
    dir,
    center: new THREE.Vector3(dir * 14, height, dir === 0 ? cz - 2 : cz),
    cz,
  };
}

/** Vertical FOV for a full-frame focal length, so the HUD's mm readout is honest. */
export function lensToFov(mm) {
  return THREE.MathUtils.radToDeg(2 * Math.atan(12 / mm));
}

/** Aspect ratio the framing is composed for. */
const REFERENCE_ASPECT = 1.6;
/** Full compensation on a tall phone means a fisheye, so cap the widening. */
const MAX_FOV = 68;

/**
 * Widens the vertical FOV on narrow viewports so horizontal coverage stays
 * constant. Without this a portrait phone crops the composition to a slit,
 * because a perspective camera's fov is vertical.
 */
export function fovForAspect(mm, aspect) {
  const vertical = THREE.MathUtils.degToRad(lensToFov(mm));
  if (aspect >= REFERENCE_ASPECT) return THREE.MathUtils.radToDeg(vertical);
  const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * REFERENCE_ASPECT);
  const widened = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(horizontal / 2) / aspect));
  return Math.min(widened, MAX_FOV);
}

export class CameraRig {
  constructor(camera, sections) {
    this.camera = camera;
    this.sections = sections;

    this.anchors = sections.map((s, i) => sectionAnchor(s, i));

    const positions = [];
    const targets = [];

    // Lead-in: parked behind the slate, looking down the corridor.
    positions.push(new THREE.Vector3(0, 1.75, CORRIDOR_START));
    targets.push(this.anchors[0].center.clone());

    sections.forEach((section, i) => {
      const { dir, center, cz } = this.anchors[i];
      const offX = -dir * 3;
      const enterZ = cz + (dir === 0 ? 20 : 20);
      const exitZ = cz + (dir === 0 ? 7 : 3);

      positions.push(new THREE.Vector3(offX, 1.75, enterZ));
      targets.push(center.clone());

      positions.push(new THREE.Vector3(offX, dir === 0 ? 1.75 : 1.85, exitZ));
      targets.push(center.clone());
    });

    this.positionCurve = new THREE.CatmullRomCurve3(positions, false, 'centripetal', 0.5);
    this.targetCurve = new THREE.CatmullRomCurve3(targets, false, 'centripetal', 0.5);

    // Station i sits exactly at u = i / (n - 1) when sampling with getPoint().
    const n = positions.length;
    this.stationU = positions.map((_, i) => i / (n - 1));

    // Section i occupies the span between its enter and exit stations.
    this.ranges = sections.map((section, i) => ({
      id: section.id,
      label: section.label,
      start: this.stationU[1 + i * 2],
      end: this.stationU[2 + i * 2],
      get mid() {
        return (this.start + this.end) / 2;
      },
    }));

    this._pos = new THREE.Vector3();
    this._target = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._forward = new THREE.Vector3();

    this.parallax = new THREE.Vector2();
    this.handheld = 1;
    this.fov = lensToFov(sections[0].lens ?? 35);
    this.focusDistance = 10;
  }

  /** Scroll progress (0..1) at which a section is centred. */
  progressForSection(index) {
    return this.ranges[index].mid;
  }

  /** Index of the section the viewer is currently closest to. */
  activeIndex(u) {
    let best = 0;
    let bestDist = Infinity;
    this.ranges.forEach((r, i) => {
      const d = Math.abs(u - r.mid);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    return best;
  }

  /** Blends focal length between the two nearest sections for a smooth zoom. */
  lensAt(u) {
    const mids = this.ranges.map((r) => r.mid);
    if (u <= mids[0]) return this.sections[0].lens ?? 35;
    if (u >= mids[mids.length - 1]) return this.sections[this.sections.length - 1].lens ?? 35;
    for (let i = 0; i < mids.length - 1; i++) {
      if (u >= mids[i] && u <= mids[i + 1]) {
        const t = (u - mids[i]) / (mids[i + 1] - mids[i]);
        const eased = t * t * (3 - 2 * t);
        return THREE.MathUtils.lerp(this.sections[i].lens ?? 35, this.sections[i + 1].lens ?? 35, eased);
      }
    }
    return 35;
  }

  update(u, elapsed, dt, pointer, velocity) {
    const clamped = THREE.MathUtils.clamp(u, 0, 1);

    this.positionCurve.getPoint(clamped, this._pos);
    this.targetCurve.getPoint(clamped, this._target);

    // Focal length drives real FOV; ease it so zooms feel mechanical, not snappy.
    const targetFov = fovForAspect(this.lensAt(clamped), this.camera.aspect);
    this.fov += (targetFov - this.fov) * (1 - Math.exp(-4 * dt));
    if (Math.abs(this.camera.fov - this.fov) > 0.001) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }

    // Operator parallax: the frame leans toward the pointer.
    const damp = 1 - Math.exp(-5 * dt);
    this.parallax.x += (pointer.x - this.parallax.x) * damp;
    this.parallax.y += (pointer.y - this.parallax.y) * damp;

    this.camera.position.copy(this._pos);
    this.camera.lookAt(this._target);

    this._forward.subVectors(this._target, this._pos).normalize();
    this._right.crossVectors(this._forward, this.camera.up).normalize();
    this._up.crossVectors(this._right, this._forward).normalize();

    this.camera.position
      .addScaledVector(this._right, this.parallax.x * 1.15)
      .addScaledVector(this._up, this.parallax.y * 0.7);
    this.camera.lookAt(this._target);

    // Handheld breathing. Layered primes so the loop never reads as periodic.
    if (this.handheld > 0) {
      const t = elapsed;
      const amp = this.handheld * (1 + Math.min(Math.abs(velocity) * 14, 1.6));
      const yaw = (Math.sin(t * 0.47) * 0.6 + Math.sin(t * 1.13) * 0.25) * 0.0016 * amp;
      const pitch = (Math.sin(t * 0.61 + 1.7) * 0.6 + Math.sin(t * 1.51) * 0.2) * 0.0014 * amp;
      const roll = Math.sin(t * 0.31 + 0.4) * 0.0022 * amp;
      this.camera.rotateY(yaw);
      this.camera.rotateX(pitch);
      this.camera.rotateZ(roll);
      this.camera.position.y += Math.sin(t * 0.83) * 0.012 * this.handheld;
    }

    this.focusDistance = this._pos.distanceTo(this._target);
    return clamped;
  }
}
