# Testing

<!-- test layout, commands, markers, which tests enforce which rules -->

Tests that bind ports add `FORGE_PORT_OFFSET` to their base port and tests that create databases use the name in `FORGE_TEST_DB`; when they are unset, the offset is 0 and the default DB is used.

## Layout

- `tests/lib.smoke.mjs`: committed assertion script for pure `src/lib/*.ts` helpers, run directly with `node`.
- `tests/*.smoke.sh`: shell smoke scripts asserting against `dist/`, one per area (build, media, showcase, sitemap, takedown).
  They source `tests/helpers/build.sh`: `build_site` builds `dist/` once per `tests/run-all.sh` run (a script run alone builds it itself), and every other build runs in a scratch copy of the site under `mktemp -d`, so no test edits a tracked file.
  `showcase.smoke.sh` checks the dots' scroll and slow-machine rules, the start page with the models, with a turning model, with the empty frame and with a capture, its links and its byte budgets.
- `src/lib/site.mjs` reads `DISCORD_INVITE_URL`, `GOATCOUNTER_CODE`, `CAPTURE_FRAME`, `FEEDBACK_URL` and `NEWSLETTER_URL` from the environment before its committed values; the fixture builds set them there.
- `feedback.smoke.sh` builds twice with `FEEDBACK_URL` set.
  A fixture https URL checks the form, honeypot, noscript fallback, no cookies, no Worker host in built JS and the nav link on every page.
  An empty URL checks the Discord fallback replaces the form.
- `newsletter.smoke.sh` runs the `initNewsletterForm` gate against stubs, then builds twice with `NEWSLETTER_URL` set.
- `newsletter.smoke.sh` with a fixture https URL checks every footer and `/newsletter/` carry a native post form and the sitemap entry.
  It also checks for no iframe and no Buttondown host in built JS.
- `newsletter.smoke.sh` with an empty URL checks the Discord fallback replaces every form.
- `lib.smoke.mjs` covers `src/lib/feedback.ts` (payload building, code-point cap, `Retry-After` minutes, response-to-state mapping), `assertFeedbackConfigured` and `assertNewsletterConfigured`.
- `site.smoke.sh` allows only the GoatCounter tag and same-origin hashed modules as scripts.
- `legal.smoke.sh` checks each legal page shows its version and date, is in the sitemap, sets no cookie and has no self-linking breadcrumb.
  It also checks every footer links both pages and a missing `version` or `effective` fails the build naming the file.
- `media.smoke.sh` pins media size caps; `takedown.smoke.sh` checks the root redirects in the built stubs and the absent feed.
- `tests/run-all.sh`: runs `node tests/lib.smoke.mjs` then every `tests/*.smoke.sh` in sorted order; adding a new smoke script needs no harness edit.
  Given script paths, it runs only those.
- `tests/changed.sh`: maps changed paths to scripts: a changed script runs itself, a changed `src/lib` helper runs `lib.smoke.mjs`, and changed site source or content runs `site.smoke.sh` plus scripts naming the file's stem.
- Build config, lockfiles, `tests/helpers/` and the runners run the full suite; paths outside the site run nothing.
- `tests/live-probe.sh`: probes the deployed GitHub Pages site after deploy, not run locally as part of `npm test`.
- `VISITOR.md`: manual visitor-agent trips against a local preview, run before major site changes or public releases; it complements the smoke scripts and `live-probe.sh`.
  `RUNBOOK.md` ("Visit it like a person") holds the procedure.
- `tests/release-config.smoke.sh`: validates `.forge/release.json` via `tools/check-release.mjs` and checks negative schema cases in a scratch directory.
- `tests/hardening.smoke.sh` builds its schema, `GITHUB_SHA` and `GOATCOUNTER_CODE` fixtures in scratch copies.

## Commands

- `npm test` runs `bash tests/run-all.sh`.
- Setup: `npm ci`
- All tests: `npm test`
- Test: `bash tests/run-all.sh {test}` (a script path, e.g. `tests/post.smoke.sh`).
- Changed tests: `bash tests/changed.sh {files}`
- T0: `bash tests/changed.sh {files}`, runner local, budget 2m
- T1: `tools/run-tier.sh T1 {files}`, runner local, budget 5m
- T2: same as T1
- T3: `tools/run-tier.sh T3`, runner local, budget 2m
- T4: none
- Perf log: `npm run build && bash tools/perf-log.sh`

## Gates

- `.github/workflows/deploy.yml`: `test` job, then `build` job (`withastro/action`), then `deploy` to GitHub Pages, then a `smoke` job that runs `tests/live-probe.sh` against the live `page_url`, on every push to `main`.
- The GitHub `test` job in `deploy.yml` runs `npm ci --ignore-scripts` then `npm test` (`tests/lib.smoke.mjs` plus every `tests/*.smoke.sh`) before `build`; `build` needs it, so a failing suite skips build, deploy and smoke.
- Forgejo CI runs no per-push test workflow (Point 10): local forge T1/T2 runs (`tools/run-tier.sh`) are the test evidence; `.forgejo/workflows/release.yml` keeps only tag checks and the GitHub mirror.
