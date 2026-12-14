# Conventions

<!-- patterns specific to this project that the global rules don't cover -->

## Patterns

- Filter drafts only with `isVisible` (`src/lib/content-guards.ts`); nothing re-implements the `status === 'draft'` check.
- Guard every collection read with `assertNonEmpty` (`src/lib/content-guards.ts`); content-schema and loader errors throw loudly naming the offending file/path.
- Keep the site and base path only in `astro.config.mjs`; pages read the normalized base helper (`src/lib/base.ts` once landed in `found-code/homes-others`).
- A deployed page's URL is permanent (D-66): a rename or takedown adds the old base-free path to `SLUG_REDIRECTS` in `astro.config.mjs` in the same commit, with destinations composed from `NORMALIZED_BASE`.
- Define collections in `src/content.config.ts`.
- Site-wide constants live in `src/lib/site.mjs`.
- Pure helpers live in `src/lib/*.ts` with top-level `node:assert/strict` checks in `tests/lib.smoke.mjs` (no separate JS test framework is installed).
- Smoke tests are `tests/<area>.smoke.sh`, discovered by `tests/run-all.sh`; site-build smoke tests source `tests/helpers/build.sh` (`build_site`). Expected content counts come from `tests/helpers/content-expectations.mjs`.
- Content commits (promoted roadmap and page `.md` files) deploy on push; `PROMOTE-MANIFEST.md` records promotion rules from `../vault/`.
- Showcase copy uses the technical devlog voice (`vault/devlog/VOICE.md`); showcase media change only through `tools/showcase-encode.sh` from a verified engine capture (clips within 1.0 MB WebM / 1.5 MB MP4, stills within 2 MB).
- Repo decisions live in `.forge/REJECTED.md`; cross-repo decisions live in `../.forge/REJECTED.md`.

## Shared Homes

- `src/lib/` (`content-guards.ts`, `site.mjs`, and planned `src/lib/base.ts` in `found-code/homes-others`, Point 22).
- `src/components/`, `src/layouts/BaseLayout.astro`.
- `tests/helpers/` (`build.sh`, `content-expectations.mjs`).

## Do Not Copy

- Inline `rawBase` normalization over `import.meta.env.BASE_URL` (`src/pages/index.astro`, `src/layouts/BaseLayout.astro`) — use `src/lib/base.ts` once landed.
- Inline `status === 'draft'` or `status !== 'draft'` checks — use `isVisible` (`src/lib/content-guards.ts`).
- Hardcoded `/interstellar-website` paths outside `astro.config.mjs`.
- Re-deriving `SITE=` and `BASE=` with `grep -oP` across smoke scripts (`tests/site.smoke.sh`) — share via `tests/helpers/build.sh`.

## Reach

- **Counted entry points (Point 21):** Live published pages, redirects, assets, and forms as a visitor reaches them on the deployed website (security and personal-data findings are judged by what an outside caller can send), plus the build, test, and release pipeline (`astro.config.mjs`, `tools/`, `tests/`, `.forgejo/`, `.github/`).
- **Not counted (developer-only):** Local preview-only helper scripts and unpromoted draft files filtered by `isVisible`.

## Personal-Data Shapes

- The static site sets no visitor cookies and stores no visitor identifiers.
- Any visitor-submitted form data (waitlist/newsletter sign-up or feedback links) stays outside git and forge records; the privacy page documents what is collected. Never commit third-party email addresses or personal tokens into site content or forge records (forge Point 45).

## Checks and Ratchets

`tools/check-conventions.mjs` runs in T0 (`tests/changed.sh`) and T1 (`tools/run-tier.sh`) and via `tests/conventions.smoke.sh`:

- **Zero-violation checks (fail on any hit):**
  - `status === 'draft'` / `status !== 'draft'` checks in `src/` outside `src/lib/content-guards.ts`.
  - Literal `/interstellar-website` in `src/` outside `astro.config.mjs`.
- **Ratchet checks (`.forge/conventions-baseline.json`, count may only fall; lower with `node tools/check-conventions.mjs --update-baseline`):**
  - `raw_base_url`: direct `import.meta.env.BASE_URL` uses in `src/` outside `src/lib/base.ts`.
