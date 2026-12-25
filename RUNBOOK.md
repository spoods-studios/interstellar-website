# Runbook — interstellar-website

Official website, devblog, press kit, and community hub — the public publish
target for studio content. **Active — v1.0 shipped 2026-08-11**: Astro 7
static site live at `spoods-studios.github.io/interstellar-website` (GitHub
Pages, Actions deploy on every push to `main`). Full devblog archive
(manifesto + milestone announcements), roadmap pages, How It's Made
AI-transparency page, RSS + OpenGraph + Discord CTA. Since studio D-CK
(2026-10-30) the devlog, How It's Made page and RSS feed are taken down; the
root is a feature showcase, beside the roadmap pages and the feedback form.

**Steady-state today (rest of Era 1):** the repo is a publish target, not a
build site. Commit + push =
deploy. The per-phase technical deep-dive series (`technical/`) was
retired and unpublished (studio Decision Log D-BN) — engine devlogs no
longer dual-post here. Next build-out milestone is **Era 2** (press kit /
Steam launch campaign — Roadmap §5.4); no site milestone is scheduled
before then (Era 2 is parked in `../.forge/todo.md`; the old Roadmap is
archived at `~/.local/state/forge/spoods-studios/archive/Roadmap.md`).

## Skills available here

| Skill | What it does |
|---|---|
| forge (`/forge-new`, `/forge-quick`, `/forge-fast`) | Planned and ad-hoc work in this repo. `CLAUDE.md` routes to the `.forge/` docs. |
| `/forge-discuss` → `/forge-phase` → `/forge-verify` → `/forge-ship` | Feature loop for site build-out work a workspace track carries for this repo. Content promotion never runs through it. (v1.0 was built on the now-retired GSD loop, bootstrapped 2026-07-13; history in `~/.local/state/forge/interstellar-website/archive/gsd/`.) |

## Lifecycle

**No review gate (studio D-CG, 2026-10-30).** Forge's phase review and verify
cover this repo: the `/forge-phase` review step, the operator's manual test at
`/forge-verify` and the `/forge-ship` final review. Bugs/broken pages still
block; cosmetic nits don't.

**Content commits don't trigger milestones or review** — promoted roadmap and
page `.md` files deploy on push and need no ceremony (the devlog and
`/studio-milestone devlog` retired under studio D-CK). Forge
feature work is only for real site work (Era 2 press kit, feature changes).

## Publish rules (v1.0 invariants — violating these breaks live readers)

- **URLs are permanent.** Deployed devlog/roadmap URLs are pinned by
  Discord embeds, RSS guids, and studio-vault references. Renaming a promoted
  file requires a `SLUG_REDIRECTS` entry in `astro.config.mjs` in the SAME
  commit (base-free key, base-composed destination) — see CLAUDE.md.
- **Content renders as-is.** `roadmap/` and `pages/` are drop
  targets; never restyle or restructure their `.md` (VOICE.md is locked
  studio-side).
- **Deploy is self-checking.** `deploy.yml` runs a post-deploy live-probe
  smoke job (homepage, feed, launch post, 404-under-base, redirect stub);
  build-sha freshness stamp on every page. A red smoke job means readers see
  a broken site — fix before anything else.

## Visit it like a person

Before major site changes or public releases, send fresh visitor agents through a local preview (`npm run build && npm run preview`) using `VISITOR.md` and the headless Forge browser (`forge-browser start` / `forge-browser stop`, released immediately after each trip). The automated smoke tests (`npm test`) and post-deploy `live-probe.sh` do not replace it, and it does not replace them.

### Send the visitor

1. Record the exact git commit SHA the local preview was built from before launching any visitor.
2. Each visitor is a fresh agent in an empty working directory outside every checkout, with permission to call `jbc` browser tools, read `VISITOR.md` and its own screenshots, write `notes.md`, and run `forge-browser start` / `forge-browser stop`. Whoever writes `VISITOR.md` must not be the visitor, and the visitor reads nothing else (no source code, notes, git history, or other docs).
3. Run **one visitor at a time** on the shared headless `forge-browser` so concurrent trips never fight over viewport dimensions, tabs, or browser claims. Each visitor closes its tab and runs `forge-browser stop` before the next begins.
4. Prompt: read `<checkout>/VISITOR.md` and do what it says; it is the only document you may read; your trip is `<trip name>`; start at `<local preview URL>`; never touch the live site beyond looking at it, and never submit a form or newsletter sign-up; nobody can answer questions.
5. For the **Slow connection** trip, point the visitor at a local throttling proxy in front of `astro preview` (for example, ~400 Kbps with 150 ms RTT) so loading behavior and heavy assets are observed realistically.

### Freeze, audit and verify

1. Freeze each run's `notes.md` and `shots/` (`sha256sum`) before comparing or fixing anything.
2. Audit the visitor's session log (`agent.jsonl`): verify it opened no files besides `VISITOR.md` and its own `./shots/*.png` / `notes.md`, ran no browser JS evaluation (`browser_evaluate` / `browser_run_code_unsafe`), stayed on localhost, and ran no unauthorized shell commands. Any contaminated run is discarded and re-run.
3. **Never pass a complaint on before the second check.** Have a second fresh agent hold every complaint in `notes.md` against the saved screenshots (checking layout overflow, nav wrapping, tap-target crowding, focus rings, keyboard traps, skip links, broken links/states, video/image preloading, layout jumps, and whether the visitor misread or missed a control). On Setare, 11 of 234 complaints were the player's own mistake.
4. Separate verified true faults from false alarms, matters of brand taste, and operator text (voice, claims, dates, names — never altered without operator direction; list them instead). Record in the report what the writer of `VISITOR.md` had read about the site beforehand.
5. Fix plainly broken layout, dead links, wrong states, accessibility and slow loading on branches with before-and-after screenshots and tests.

### What a visitor can't judge

| Not judged | Handled instead |
|---|---|
| Phone ergonomics (`390 × 844` in desktop headless Chrome is a narrow window, not a phone: no touch input, no virtual keyboard, no mobile browser quirks, no one-handed reach) | Real device check by the operator |
| Smooth scrolling, frame rate and motion smoothness (single pictures show before/after states, not motion between frames) | Operator eye on a live browser and performance traces |
| Brand taste and visual direction | Operator review against `DESIGN.md` |
| Operator text (voice, claims, dates, names) | Listed for the operator; never rewritten unilaterally |
| Real external form submission (Buttondown, feedback Worker, live Discord invite) | Staging/operator verification; visitors never submit forms |

## Known gaps (v1.0 close, accepted)

- **ANLT-01 deferred (D-61):** GoatCounter analytics mechanism shipped but not
  live-certified — needs signup → `GOATCOUNTER_CODE` in `src/lib/site.mjs` →
  push → confirm dashboard records (incl. 404 traffic per D-62).
- Nyquist VALIDATION.md for Phases 3–4 left `draft` — coverage TODO.
- Full audit: `~/.local/state/forge/interstellar-website/archive/gsd/MILESTONES.md` + `milestones/v1.0-MILESTONE-AUDIT.md`.

## What do I do next?

| State | Action |
|---|---|
| Broken page / red smoke job | Fix now — this is the only state that blocks everything else. |
| Era 2 opens (press kit) | `/forge-new` at the workspace root opens the track and adds the website feature; then `/forge-discuss` here, `/forge-phase` per phase, `/forge-verify`, `/forge-ship`. |
| Small site fix | `/forge-quick` or `/forge-fast`. |
| Unsure | Read `../RUNBOOK.md`; live org state: `forge status` at the workspace root. |

## Git workflow (forge — D-BJ/D-BK)

`origin` = `ssh://git@git.home.spoodsstudio.com:2222/spoods-studios/interstellar-website.git`
(Forgejo, LAN/Tailscale); `github` = mirror. Push to `origin` only. This repo is
the one exception to the org's tag-only mirror: `.forgejo/workflows/release.yml`
mirrors **every** `main` push to GitHub, where `deploy.yml` publishes Pages —
so "commit + push = deploy" still holds, and a manual `git push github main`
is never needed. Issues live on the forge. Full rules:
`../.forge/docs/git-forge-workflow.md`.

## Org context

- `../RUNBOOK.md` — org-wide skill catalog + current state
- `../.forge/docs/milestones/m1.x/manifest.md` — this repo's m1.x slice (closed; the org manifest machinery is retired, kept as history)
- `../.forge/docs/gate-tiers.md` — the retired review-gate tiers (studio D-CG), kept for the record
- `../vault/devlog/discord/POSTING.md` — Discord half of the retired dual-post flow (archive, studio D-CK)
- No hook surfaces obligations: this repo's `.claude/settings.json` is `{}` and the user-level settings add no SessionStart hook. Obligation specs live in `../vault/obligations/`; read them there. (Auto-surfacing went with the retired `/studio-milestone open|status|close` machinery.)
