/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  PORTFOLIO CONTENT
 * ─────────────────────────────────────────────────────────────────────────────
 *  This is the only file you need to edit to make the template yours.
 *  Everything below drives both the 3D world and the viewfinder HUD.
 *
 *  Images: every item accepts an optional `image` path. Drop files in `public/`
 *  and reference them as '/stills/my-film.jpg'. If `image` is omitted, a
 *  procedural placeholder is generated from `hue`, so the site always runs.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export const identity = {
  name: 'YOUR NAME',
  role: 'Director / Cinematographer',
  reel: 'Selected Work 2019 — 2026',
  email: 'hello@example.com',
  links: [
    { label: 'INSTAGRAM', url: 'https://instagram.com/' },
    { label: 'VIMEO', url: 'https://vimeo.com/' },
    { label: 'IMDB', url: 'https://imdb.com/' },
  ],
};

/**
 * Sections are traversed in array order. Each one owns a station on the camera
 * dolly path (see src/core/cameraRig.js) and a patch of world space.
 *
 *  side   'center' | 'left' | 'right'  — which way the camera pans to see it
 *  lens   focal length in mm, drives the real camera FOV and the HUD readout
 */
export const sections = [
  {
    id: 'intro',
    label: 'SLATE',
    kind: 'title',
    side: 'center',
    lens: 35,
    heading: identity.name,
    sub: identity.role,
    note: identity.reel,
  },

  {
    id: 'films',
    label: 'FILMS',
    kind: 'films',
    side: 'left',
    lens: 40,
    heading: 'FILMS',
    sub: 'Narrative / Commercial / Documentary',
    items: [
      { title: 'NIGHT SHIFT', year: '2026', role: 'Director, DP', meta: 'Short · 14 min · Arri Alexa 35', hue: 18 },
      { title: 'SALT FLATS', year: '2025', role: 'Cinematographer', meta: 'Feature · 96 min · 35mm', hue: 34 },
      { title: 'HOLDING PATTERN', year: '2024', role: 'Director', meta: 'Doc · 22 min · Sony FX6', hue: 196 },
      { title: 'BLUE HOUR', year: '2023', role: 'Director, Editor', meta: 'Music Video · 4 min', hue: 222 },
      { title: 'THE LONG WAY', year: '2022', role: 'Second Unit DP', meta: 'Series · 6 × 45 min', hue: 8 },
    ],
  },

  {
    id: 'education',
    label: 'EDUCATION',
    kind: 'education',
    side: 'right',
    lens: 28,
    heading: 'EDUCATION',
    sub: 'Training & Residencies',
    items: [
      { title: 'MFA FILM PRODUCTION', place: 'National Film School', years: '2021 — 2023', meta: 'Thesis: light as narration', hue: 210 },
      { title: 'BA VISUAL ARTS', place: 'University of the Arts', years: '2017 — 2020', meta: 'First class honours', hue: 262 },
      { title: 'CINEMATOGRAPHY LAB', place: 'Summer Residency', years: '2022', meta: 'Anamorphic & large format', hue: 32 },
      { title: 'COLOUR SCIENCE', place: 'Post House Workshop', years: '2024', meta: 'DaVinci Resolve certified', hue: 154 },
    ],
  },

  {
    id: 'photos',
    label: 'PHOTOS',
    kind: 'photos',
    side: 'left',
    lens: 50,
    heading: 'PHOTOGRAPHY',
    sub: 'Contact Sheet — 35mm & Digital',
    items: [
      { caption: 'HARBOUR, 06:12', hue: 200 },
      { caption: 'STAIRWELL', hue: 24 },
      { caption: 'CROSSING', hue: 320 },
      { caption: 'DUNES', hue: 40 },
      { caption: 'NEON / RAIN', hue: 280 },
      { caption: 'PORTRAIT, K.', hue: 12 },
      { caption: 'PYLONS', hue: 186 },
      { caption: 'LAST LIGHT', hue: 30 },
      { caption: 'MOTEL 6AM', hue: 220 },
      { caption: 'FOG LINE', hue: 168 },
      { caption: 'THE PIER', hue: 206 },
      { caption: 'HOME', hue: 44 },
    ],
  },

  {
    id: 'contact',
    label: 'CONTACT',
    kind: 'contact',
    side: 'center',
    lens: 35,
    heading: 'END OF REEL',
    sub: identity.email,
    email: identity.email,
    note: 'Available for commissions worldwide',
    links: identity.links,
  },
];

/** Look & feel knobs. Tweak freely — everything is read at runtime. */
export const look = {
  fogColor: 0x070a0f,
  fogDensity: 0.0098,
  keyLight: 0xffd9b0, // tungsten practicals
  fillLight: 0x4a6cff, // cold bounce
  accent: '#ff5b2e',
  grain: 0.05,
  vignette: 0.42,
  aberration: 0.0022,
  distortion: 0.09,
  bloom: 0.22,
  letterbox: 2.39, // aspect ratio of the matte, set to 0 to disable
};
