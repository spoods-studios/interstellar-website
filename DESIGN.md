---
name: Setare Aerospace
description: Dark space, one field of dots that becomes everything the page talks about.
colors:
  space: "#0b0c12"
  panel: "#171921"
  paper: "#f2f3f5"
  paper-soft: "#b9bcc4"
  line: "#6d717d"
  rule: "rgba(242,243,245,.18)"
  fire: "#ff6b2c"
  on-fire: "#14100d"
  sun: "#ffc933"
  cyan: "#7fd6ff"
typography:
  display:
    fontFamily: "Unbounded, Archivo, sans-serif"
    fontWeight: 800
  label:
    fontFamily: "Archivo, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 700
    letterSpacing: ".06em"
    fontVariation: "'wdth' 88"
  body:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  cta: "2px"
spacing:
  gut: "clamp(16px,4vw,56px)"
  column-gap: "24px"
---

# Design System: Setare Aerospace

The tokens live in `src/styles/global.css`, the start page's layout in
`src/pages/index.astro` and the dots in `src/scripts/dots/`. The direction is in the
studio's `.forge/design/website.md`.

## Overview

The start page is one field of dots on near-black. The dots form the pulsar of the logo and,
as the visitor scrolls, flow into Earth with a craft in orbit, a
rocket on its plume and the black hole of Interstellar Engine. Beside each shape stand one
heading and one or two sentences. In the middle the dots thin out to stars and three large
3D models of the game take their place. Every other page has the same dark ground, colors and
fonts, without dots.

## Colors

The palette is "Fire and deep space". `space` is the logos' own ground.

- **fire** marks the call to action, focus outline, selection and current nav item. Text on it is `on-fire`.
- **sun** is the call to action on hover.
- **cyan** is for the engine's name only.
- **paper** is text, **paper-soft** is secondary text, **panel** fills inputs, code and the capture frame, **line** and **rule** draw borders.
- Text keeps a contrast of at least 4.5 to 1. Behind text the dots shrink and dim.

## Typography

Unbounded 800 for headings on the start page and every H1. Archivo for everything else;
labels and H2s outside the start page are Archivo capitals. Both are self-hosted latin
subsets with `font-display: swap`.

## Layout of the start page

- **Wide screens:** the canvas fills the window and stays; text is pinned on the left, the shape stands on the right. The capture frame is centered. The end text is centered under the black hole.
- **Upright screens** (`max-aspect-ratio: 21/20`): the shape has the upper 54% of the window (44% on short ones) and text stays below it. Text leaves under the lower edge of the shape's field and never crosses the shape.
- The header lies over the scene and scrolls away. Other pages keep it sticky.

## Motion

- Dots hang on damped springs. They give way to the mouse or a finger, circle it and flow back; a press or tap sends a pulse. Solid bodies give way less than gas.
- Scroll drives the change between shapes, both ways. A shape rests while its text is pinned.
- `prefers-reduced-motion: reduce` shows one still picture per section, with no pointer effects.
- Nothing is drawn out of sight or in a hidden tab.
- 17,000 dots, 8,000 on a phone. When more than half of 90 frames come late, a fifth of the dots go, down to 45%.
- Without JS or WebGL 2 the logo stands still in the canvas's place.

## Models

Three models on transparent ground, up to 82% of the window's height, with their name below.
On wide screens they scroll past on the right while the text stays pinned on the left. On
upright screens they follow the text and cover the canvas. The text says that they are 3D
models and not pictures from the game. No engine, pad or name of a company of today.

## Capture frame

16:9 on `panel` with a 1 px `line` border. A capture shows its date below. `CAPTURE_FRAME`
in `src/lib/site.mjs` shows the frame in place of the models; it is off.

## Logos

The logos are not final. `tools/brand.sh <folder>` replaces all of them.

## Other components

- **Call to action:** `fire` fill, 2 px radius, Archivo capitals, 1 px lift on hover.
- **Outlined button** (`.cta-line`): `paper` border, fills `paper` on hover.
- **Feedback and newsletter forms:** `panel` inputs with a 1 px `paper` border; dashed `paper-soft` box when no endpoint is set.
- **Roadmap, legal pages:** 12-column grid, 62ch text, hairlines between rows.
