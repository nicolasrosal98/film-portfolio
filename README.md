# Film Portfolio — Viewfinder

A scroll-driven three.js portfolio template. You land looking through a camera
viewfinder; scrolling dollies you through a dark 3D volume, panning left and
right to face each section — films, education, photos, contact.

Nothing is loaded from the network. Every placeholder still, card and title is
drawn to a canvas at boot, so the template runs the moment you clone it.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # → dist/ (relative paths, drop it anywhere)
```

## Making it yours

Edit `src/config/portfolio.js`. It is the only file you need to touch — it
drives the 3D world, the camera path and the HUD together.

```js
{
  id: 'films',
  label: 'FILMS',          // shown in the marker list
  kind: 'films',           // title | films | education | photos | contact
  side: 'left',            // which way the camera pans: left | right | center
  lens: 40,                // focal length in mm — sets the real FOV and readout
  heading: 'FILMS',
  sub: 'Narrative / Commercial / Documentary',
  items: [ /* ... */ ],
}
```

Add a section to the array and the world extends itself: it gets its own patch
of space, two stations on the dolly path, and an entry in the marker list.

### Using real images

Every item takes an optional `image`. Put files in `public/` and reference them
from the site root:

```js
{ title: 'NIGHT SHIFT', year: '2026', image: '/stills/night-shift.jpg' }
```

Without one, a placeholder is generated from the item's `hue`. Film plates are
4:3, education cards 900×560, contact-sheet photos square.

### Look

The `look` object at the bottom of the config holds the grade: fog, bloom,
grain, vignette, lens distortion, chromatic aberration, and the letterbox
aspect (`letterbox: 0` disables the matte). `accent` is single-source — it
drives the CSS, the canvas artwork and the 3D outlines at once.

## How it works

```
src/
  config/portfolio.js   content + look — the file you edit
  core/
    cameraRig.js        dolly path, focal lengths, handheld motion
    scrollController.js native scroll → damped progress
  world/
    environment.js      fog, floor, dust
    sections.js         builds each section's objects and lights
    textures.js         canvas-generated artwork
  postfx/
    composer.js         bloom → tone map → viewfinder
    ViewfinderShader.js distortion, aberration, defocus, grade, vignette, grain
  ui/hud.js             timecode, lens data, focus state, markers
```

**Scrolling** uses a tall empty `#scroll-track` and reads `window.scrollY`, so
trackpad inertia, touch fling, scrollbar dragging and Page Up/Down all work
natively — nothing is scroll-jacked. That raw value is damped each frame; the
damped one drives the camera, which is where the weight of the move comes from.

**The camera** samples two Catmull-Rom curves — one for position, one for the
look-at target. Because station *i* falls exactly at `u = i / (n - 1)`, each
section owns a known slice of scroll progress. Panning is a side effect: the
position curve runs down the corridor while the target curve swings out to
whatever is off to the side.

**Focal lengths are real.** `lens: 40` becomes a 33.4° vertical FOV via the
full-frame sensor height, and the HUD prints the same number. On viewports
narrower than 16:10 the FOV widens to preserve horizontal coverage, capped so a
tall phone doesn't turn fisheye.

**The viewfinder pass** runs after `OutputPass`, on tone-mapped sRGB pixels, so
grain and vignette behave the way they would on a monitor rather than in linear
light. Scroll velocity feeds the defocus and aberration amounts, so fast moves
go soft and settle — the same reason the AF box hunts on a section change.

**Section headings are DOM, not geometry.** World-space placards clipped the
frame edge whenever the camera panned past them; in the HUD they are always
framed, always crisp, and cost nothing to render.

## Controls

| Input                      | Action                        |
| -------------------------- | ----------------------------- |
| Scroll / swipe / arrows    | Move along the dolly          |
| Click a marker (right)     | Jump to that section          |
| Hover a plate              | Subject readout               |
| `H`                        | Toggle the HUD                |

Items may carry a `url`, which makes them clickable.

## Performance & accessibility

- Pixel ratio is capped at 2 and drops to 1 automatically if the average frame
  time crosses ~28 ms.
- Media planes are unlit `MeshBasicMaterial`; the lights exist to pool light on
  the floor, so the lighting rig stays cheap.
- Raycasting runs every fourth frame and is distance-bounded.
- `prefers-reduced-motion` disables handheld camera shake, damps the grain and
  turns off smooth-scroll jumps.
- The end card's links are real anchors — focusable and keyboard-reachable.

Requires WebGL2. If the context can't be created, the boot screen says so
instead of failing silently.
