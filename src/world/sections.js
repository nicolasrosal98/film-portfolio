import * as THREE from 'three';
import { sectionAnchor } from '../core/cameraRig.js';
import {
  filmPlateTexture,
  educationCardTexture,
  photoTexture,
  titleTexture,
  contactTexture,
  loadImageTexture,
} from './textures.js';

/**
 * Builds the objects for each section and returns the meshes that should be
 * hoverable/clickable.
 *
 * Media planes use MeshBasicMaterial on purpose: they read as self-luminous
 * screens, stay crisp regardless of the lighting rig, and hand the bright
 * pixels straight to the bloom pass. The practical lights exist to pool light
 * on the floor and sell the volume, not to light the artwork.
 */

/** Set from `look.accent` when the world is built. */
let ACCENT = new THREE.Color('#ff5b2e');

export function buildSections(scene, sections, look, manager) {
  ACCENT = new THREE.Color(look.accent ?? '#ff5b2e');

  const group = new THREE.Group();
  group.name = 'sections';
  const interactive = [];

  sections.forEach((section, index) => {
    const anchor = sectionAnchor(section, index);

    // Where the camera will be, on average, while this section is on screen.
    const viewPoint = new THREE.Vector3(
      -anchor.dir * 3,
      2.1,
      anchor.cz + (anchor.dir === 0 ? 13 : 11)
    );

    const sectionGroup = new THREE.Group();
    sectionGroup.name = section.id;

    switch (section.kind) {
      case 'title':
        buildTitle(sectionGroup, section, anchor);
        break;
      case 'films':
        buildFilms(sectionGroup, section, anchor, viewPoint, interactive, manager);
        break;
      case 'education':
        buildEducation(sectionGroup, section, anchor, viewPoint, interactive, manager);
        break;
      case 'photos':
        buildPhotos(sectionGroup, section, anchor, viewPoint, interactive, manager);
        break;
      case 'contact':
        buildContact(sectionGroup, section, anchor);
        break;
    }

    addPracticals(sectionGroup, section, anchor, look);
    group.add(sectionGroup);
  });

  scene.add(group);
  return { group, interactive };
}

/* ── helpers ─────────────────────────────────────────────────────────────── */

function plane(texture, width, height, { transparent = false, toneMapped = true } = {}) {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent,
      depthWrite: !transparent,
      // Text plates skip tone mapping so their whites stay at full value and
      // land above the bloom threshold instead of being rolled off by ACES.
      toneMapped,
    })
  );
}

/** Thin accent outline that makes a plate feel like a physical frame. */
function outline(mesh, width, height, color, opacity = 0.55) {
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.PlaneGeometry(width, height)),
    new THREE.LineBasicMaterial({ color: color ?? ACCENT, transparent: true, opacity })
  );
  edges.position.z = 0.01;
  mesh.add(edges);
  return edges;
}

function textureFor(item, fallback, manager) {
  return item.image ? loadImageTexture(item.image, manager) : fallback();
}

/** Registers a mesh for hover/click and records its resting transform. */
function makeInteractive(mesh, item, list) {
  mesh.userData.item = item;
  mesh.userData.baseScale = mesh.scale.x;
  list.push(mesh);
}

/* ── section kinds ───────────────────────────────────────────────────────── */

function buildTitle(group, section, anchor) {
  const mesh = plane(
    titleTexture({ heading: section.heading, sub: section.sub, note: section.note }),
    22,
    11,
    { transparent: true }
  );
  mesh.position.copy(anchor.center);
  mesh.renderOrder = 2;
  group.add(mesh);

  // Ground the slate with a soft horizontal light bar behind it.
  const bar = new THREE.Mesh(
    new THREE.PlaneGeometry(15, 0.05),
    new THREE.MeshBasicMaterial({ color: 0xffd9b0, transparent: true, opacity: 0.3 })
  );
  bar.position.set(anchor.center.x, 0.35, anchor.center.z - 1.5);
  group.add(bar);
}

function buildFilms(group, section, anchor, viewPoint, interactive, manager) {
  const W = 6.9;
  const H = 5.18; // 4:3 plate
  const items = section.items ?? [];

  items.forEach((item, i) => {
    const mesh = plane(textureFor(item, () => filmPlateTexture(item, i), manager), W, H);
    mesh.position.set(
      anchor.center.x + (i % 2 === 0 ? -1.1 : 1.1),
      anchor.center.y + (i % 2 === 0 ? 0.85 : -0.55),
      // Laid out ahead of the enter station and receding, so the dolly passes
      // them in reading order instead of starting inside the first plate.
      anchor.cz + 12 - i * 8.5
    );
    mesh.lookAt(viewPoint);
    outline(mesh, W, H, ACCENT, 0.4);
    group.add(mesh);
    makeInteractive(mesh, { ...item, kind: 'film' }, interactive);
  });
}

function buildEducation(group, section, anchor, viewPoint, interactive, manager) {
  const W = 6.3;
  const H = 3.92; // 900:560 card
  const items = section.items ?? [];
  const mid = (items.length - 1) / 2;

  items.forEach((item, i) => {
    const mesh = plane(textureFor(item, () => educationCardTexture(item, i), manager), W, H);
    // A rising staircase — the wide lens reads the whole climb.
    mesh.position.set(
      anchor.center.x + (i % 2 === 0 ? 0.9 : -0.9),
      1.9 + i * 2.35,
      anchor.cz + (mid - i) * 5.4
    );
    mesh.lookAt(viewPoint);
    outline(mesh, W, H, 0x6ea8ff, 0.4);
    group.add(mesh);
    makeInteractive(mesh, { ...item, kind: 'education' }, interactive);
  });
}

function buildPhotos(group, section, anchor, viewPoint, interactive, manager) {
  const COLS = 4;
  const TILE = 2.1;
  const GAP = 0.28;
  const pitch = TILE + GAP;
  const items = section.items ?? [];
  const rows = Math.ceil(items.length / COLS);

  // One parent oriented at the viewer, children laid out in its local plane —
  // keeps the sheet perfectly flat instead of fanning every tile.
  const sheet = new THREE.Group();
  sheet.position.set(anchor.center.x, anchor.center.y + 1.2, anchor.cz);
  sheet.lookAt(viewPoint);
  group.add(sheet);

  items.forEach((item, i) => {
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const mesh = plane(textureFor(item, () => photoTexture(item, i), manager), TILE, TILE);
    mesh.position.set(
      (col - (COLS - 1) / 2) * pitch,
      ((rows - 1) / 2 - row) * pitch,
      0
    );
    outline(mesh, TILE, TILE, 0xffffff, 0.18);
    sheet.add(mesh);
    makeInteractive(mesh, { ...item, kind: 'photo', title: item.caption }, interactive);
  });

  // Backing card so the sheet reads as one object against the fog.
  const back = new THREE.Mesh(
    new THREE.PlaneGeometry(COLS * pitch + 0.9, rows * pitch + 0.9),
    new THREE.MeshBasicMaterial({ color: 0x0b0f16, transparent: true, opacity: 0.92 })
  );
  back.position.z = -0.05;
  sheet.add(back);
}

function buildContact(group, section, anchor) {
  const mesh = plane(
    contactTexture({
      heading: section.heading,
      sub: section.sub,
      note: section.note,
    }),
    22,
    11,
    { transparent: true }
  );
  mesh.position.copy(anchor.center);
  mesh.renderOrder = 2;
  group.add(mesh);
}

/* ── lighting ────────────────────────────────────────────────────────────── */

/**
 * Practicals: a visible warm fixture above the content plus a cold rim from
 * across the corridor. Only the floor is a lit material, so this is cheap.
 */
function addPracticals(group, section, anchor, look) {
  const key = new THREE.SpotLight(look.keyLight, 260, 60, Math.PI / 5, 0.7, 1.6);
  key.position.set(anchor.center.x, 11, anchor.cz + 2);
  key.target.position.set(anchor.center.x, 0, anchor.cz);
  group.add(key, key.target);

  const fixture = new THREE.Mesh(
    new THREE.BoxGeometry(anchor.dir === 0 ? 14 : 8, 0.12, 0.5),
    new THREE.MeshBasicMaterial({ color: look.keyLight })
  );
  fixture.position.set(anchor.center.x, 9.4, anchor.cz + 2);
  group.add(fixture);

  const rim = new THREE.PointLight(look.fillLight, 90, 48, 2);
  rim.position.set(-anchor.dir * 12 || 0, 4.5, anchor.cz + 12);
  group.add(rim);
}
