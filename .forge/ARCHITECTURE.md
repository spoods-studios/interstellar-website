# Architecture

<!-- components, how they connect, boundaries, where code lives -->

## Components

- Astro static site (`astro.config.mjs`) with two content collections defined in `src/content.config.ts`: `roadmap` and `pages`, loaded from repo-root `roadmap/` and `pages/` markdown directories.
- `astro.config.mjs` registers the `sitemap()` integration alongside the Sätteri markdown processor and a `SLUG_REDIRECTS` map sending every taken-down path to the site root.
- `src/layouts/BaseLayout.astro` is the shared HTML shell (head/meta/OG tags, header nav (Roadmap, Feedback, Discord CTA), footer, GoatCounter script, build-sha marker) used by every page; it imports no animation code.
- `src/layouts/PostLayout.astro` wraps `BaseLayout` and adds breadcrumbs, meta line, table of contents and back link; used by the roadmap and legal routes.
  A breadcrumb or back link without `href` is not linked; its global `<style>` sets blockquote, list and breadcrumb styles.
- `src/pages/index.astro` renders the start page: five sections (`data-shape`), one per shape the dots form, over a sticky canvas. The middle one shows the 3D models listed in `src/assets/models/models.json`, or a frame for a capture when `CAPTURE_FRAME` is on.
  Its bundled `<script>` is the only importer of `src/scripts/clip-play.ts` and `src/scripts/dots/`.
- `src/components/ShowcaseClip.astro` renders one `<video>` with WebM and MP4 sources, a poster from `src/assets/showcase/<name>-poster.png` and its capture date; it throws when either is missing. The start page uses it for the first entry of `captures.json` and shows an empty frame while there is none.
- `src/components/ModelView.astro` renders one model: the still `src/assets/models/<name>.png` (transparent ground), or a turning clip from `public/models/<name>.webm` and `.mp4` with the still as poster when its `clip` is true. A clip is drawn on the page's ground `#0b0c12`.
- `src/scripts/clip-play.ts` plays clips through an `IntersectionObserver` (200px margin, max two at once, never under reduced motion or Save-Data) and imports no animation library.
- `src/scripts/dots/` draws the dots with WebGL 2: `stage.ts` runs the page (scroll, mouse, touch, stills), `shaders.ts` places and moves every dot on the GPU, `shapes.ts` deals the dots to the shapes, `rules.ts` holds the scroll and slow-machine rules.
- `src/pages/roadmap/index.astro` renders `pages/roadmap.md` plus a generated list of links to closed-milestone detail pages.
- `src/pages/roadmap/[milestone].astro` renders one static page per visible `roadmap` entry.
  `splitFirstH1` cuts the entry's rendered HTML so the H1 precedes the table of contents.
- `src/pages/legal/[doc].astro` renders one `/legal/<doc>/` page per `pages/legal/*.md` entry through `PostLayout`, with a meta line from the entry's `version` and `effective` frontmatter.
  The `pages` loader in `src/content.config.ts` fails the build when a legal file lacks either field.
- `src/pages/404.astro` renders a static not-found page through `BaseLayout`.
- `src/pages/feedback.astro` renders `/feedback/` through `BaseLayout`: Bug/Suggestion choice, capped textarea, honeypot and a Discord fallback when `FEEDBACK_URL` is empty.
  Only its script imports `src/scripts/feedback-form.ts`, which posts through `src/lib/feedback.ts`.
- `src/pages/newsletter.astro` renders `/newsletter/` with the `page` variant of `NewsletterForm`.
- `src/components/NewsletterForm.astro` (`footer` or `page` variant, in every footer) is a native post form to `NEWSLETTER_URL`, or a Discord fallback when empty.
  Its script's `initNewsletterForm` (`src/scripts/newsletter-form.ts`) gates submit on a valid email and the age box.
- `src/lib/*` holds cross-route shared logic: `content-guards.ts` (empty-collection assert, draft filter), `describe-entry.ts` (OG descriptions), `title-from-h1.ts`, `milestone-key.ts`, `split-first-h1.ts`, `toc.ts`.
- `src/lib/feedback.ts` holds the code-point count, report payload and response-to-state mapping; `src/lib/site.mjs` holds site-wide constants and build-time config guards.
- `tools/brand.sh <folder>` puts a folder of logos on the site: favicon and header mark, the still behind the dots, and `public/og-default.png`.
- `tools/showcase-encode.sh` turns an engine capture directory into the committed clip (WebM and MP4) or still (PNG); `tools/perf-log.sh` prints the home page's eager byte count from `dist/`.

## Boundaries

- Content lives in flat markdown trees outside `src/` (`roadmap/`, `pages/`), never inside `src/content/`; `src/content.config.ts` is the only place that binds them into collections.
- `src/lib/site.mjs` is plain ESM with no Astro imports so `astro.config.mjs` can evaluate it at config-load time; it is the single source of the Discord invite, GoatCounter code, OG copy, `FEEDBACK_URL`, `NEWSLETTER_URL` and their build-time assertions.
- `FEEDBACK_URL` is the site's only Worker reference; `assertFeedbackConfigured` returns null while it is empty and fails the build on a non-https value.
- Markdown rendering runs through Sätteri (`@astrojs/markdown-satteri`), configured once in `astro.config.mjs` (`mdastPlugins`, Shiki theme).
  `validateContentLoudFail` over `CONTENT_TREES` re-runs every `roadmap/` and `pages/` file at config-load time so a markdown error fails the build.
- `pages/legal/` is a subdirectory of the `pages` tree; its `CONTENT_TREES` entry is `recursive` so the loud-fail validation covers it.
- The `BaseLayout.astro` footer links `/legal/eula/` and `/legal/privacy/` on every page.
- `isVisible` (`src/lib/content-guards.ts`) is the one draft-filter every route and generated cross-link must call — no route re-implements visibility.
- The dots load only through `src/pages/index.astro`; every other page ships no animation JS.
  All text is in the HTML. Until the first drawn picture sets `dots-on`, the still logo stands in for the canvas, so the page works without JS and WebGL. Every touch listener is passive, so touch always scrolls.
- Clips are plain git files in `public/showcase/`, never LFS, with URLs composed from `import.meta.env.BASE_URL`.
- `SLUG_REDIRECTS` in `astro.config.mjs` is the one place a removed or renamed path is redirected; destinations must be base-composed (`${NORMALIZED_BASE}...`) because Astro emits string redirect destinations verbatim into the stub.
- GitHub Pages deploy is defined in `.github/workflows/deploy.yml`; `base` in `astro.config.mjs` (`/interstellar-website`) and `BASE_URL`-relative links throughout `src/` keep routes portable under that subpath.
- No server/backend: the site is fully static output from `astro build`.
  Client scripts are the optional GoatCounter tag, the dots bundle on `/`, the feedback form script on `/feedback/`, which posts to the Worker at `FEEDBACK_URL`, and the newsletter gate script on every page.
## Layout

- `roadmap/`, `pages/` — markdown content trees at repo root, one per content collection.
- `src/content.config.ts` — collection schemas and loaders.
- `src/pages/` — file-based routes: `index.astro` (start page), `roadmap/index.astro`, `roadmap/[milestone].astro`, `feedback.astro`, `newsletter.astro`, `legal/[doc].astro`, `404.astro`.
- `src/layouts/` — `BaseLayout.astro` (shell) and `PostLayout.astro` (content-page chrome).
- `src/components/` — `TableOfContents.astro`, `ShowcaseClip.astro`, `NewsletterForm.astro`.
- `src/scripts/` — `dots/`, `clip-play.ts`, `feedback-form.ts`, `newsletter-form.ts`.
- `src/lib/` — shared TypeScript/JS helpers consumed across routes and `astro.config.mjs`.
- `src/assets/` — `fonts/` (self-hosted Archivo and Unbounded), `brand/` (logo), `dots/` (land map from Natural Earth, public domain), `models/` (stills of 3D models and their list), `showcase/` (clip posters and `captures.json` capture dates).
- `src/styles/global.css` — the site's shared stylesheet; layout and page rules also sit in `<style>` blocks in `.astro` files.
- `public/` — static passthrough files (favicon, default OG image, clips).
- `tests/` — shell smoke tests driven by `run-all.sh`, a bare-Node `lib.smoke.mjs` and `live-probe.sh` for post-deploy checks.
