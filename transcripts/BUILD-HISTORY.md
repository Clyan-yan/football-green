# Build history — transcript / dossier note

This file is a **build-history index only**. It is NOT a transcript and must
not be passed off as one. The required transcript bundle is made from the
actual agent session logs with the kit’s CLI
(`node cli/makefun.mjs bundle`, run from inside the unpacked kit), which
finds the sessions on disk / takes them with `--session <file>`. No session
has been rebuilt, summarised from memory, or invented here.

Competition: make.fun “Make the best soccer game”
(`best-soccer-game-20261207-1600`), $100, deadline 2026-12-08 16:00 UTC /
2026-12-09 00:00 CST. All work was done on 2026-12-08 (CST) by the Muse
agent (with a Gemini web/app version built from a copy-paste brief, merged
in as described below). The user is cai; he has a GitHub account but no
Solana wallet yet, and his GitHub username / repo name were not provided
during the build, so no repo, wallet, account or submission was created.

## Stages (in order)

1. **Muse version (first build)** — original offline 5v5 game, red (player)
   vs blue (AI), 2-minute match, first to 3 wins, WASD/arrows + Space shoot
   + X pass + Shift sprint + Tab/Q switch + mouse click shoot, night
   broadcast stadium visuals, kickoff screen, full-time screen.
   Files: `~/workspace/makefun-soccer-game/game/` (`index.html`,
   `style.css`, `game.js`), `main.ts`, `README.md`,
   `screenshots/01-kickoff.png`, `02-goal.png`, `03-fulltime.png`.
   Headless test suite reported 21 passed / 0 failed.
2. **Gemini version** — built by Gemini (web/app, Google AI Pro) from a
   copy-paste brief (`gemini-task-brief.md`). Same rules, different
   structure: split scoreboard, full-time shots/possession stats, scorer
   named in the goal banner, sound on by default. Verified playable, but
   with a balance flaw: blue scored within ~3 s with no input.
   Files: `~/workspace/makefun-soccer-game/gemini-version/` (`index.html`,
   `style.css`, `game.js`, `playable.html`).
3. **Merge** — Muse version as the base (gameplay, AI, physics, night
   stadium, kickoff screen), plus Gemini’s split scoreboard, full-time
   stats and scorer-named goal banner; sound kept off by default.
   Files: `~/workspace/makefun-soccer-game/merged/`.
4. **Polish + gameplay variety** — aim line, screen shake, kick dust,
   score-bump animation, urgent clock; difficulty (easy/normal/hard) and a
   60-second Rush challenge mode; power vs placed shots, through-ball,
   stamina bar. Test suite reported 25/25 passed.
5. **Corner-deadlock + switching fixes** — root cause found by telemetry:
   a ball resting against a wall sat where no player centre could reach
   it, so AI chasers froze in corners (up to ~80 s). Fixed with
   corner-aware steering, corner anti-stall clears, unstuck detection and
   player separation. Switching changed to distance-to-ball order (Tab
   next / Q previous), pass-follow control, no auto-switch mid-dribble,
   and a “当前控制：X号” HUD label.
   Files: `~/workspace/makefun-soccer-game/merged/` (updated).
6. **Human player models, bigger pitch, polished menu** — players redrawn
   as small footballers (head, kit + number, shorts, legs, running
   animation); canvas 960×600 → 1152×648; menu rebuilt as
   绿茵之夜 / NIGHT CUP with mode/difficulty cards and a gold start button.
   Files: `~/workspace/makefun-soccer-game/merged/` (updated).
7. **3D perspective version** — same gameplay/physics/AI/balance, new
   rendering: Canvas 2D + self-written perspective projection (2.5D, not
   WebGL), tilted pitch, upright players with ground shadows, lofted ball
   with a separate ground shadow, goals with depth, stands. Canvas
   1280×720. The 2D merged version was kept untouched as a fallback.
   Files: `~/workspace/makefun-soccer-game/merged-3d/`.
8. **Playability fix (“no start button”)** — the menu card was taller
   than the widget viewport, so the start button was clipped off and only
   it could start the game. Fixed by compacting the menu, making the
   kickoff overlay scrollable, and letting a pitch click / Space / Enter
   start the match, plus an on-screen touch pad. Verified 31 checks.
   Files: `~/workspace/makefun-soccer-game/merged-3d/` (updated).
9. **Bigger map, detailed crowd, new dribbling** — canvas 1280×720 →
   1600×900, pitch 1056×456 → 1344×576; crowd rebuilt as 1,010
   individual spectators (8 tiers, zones A–G, varied shirts/skins/hairstyles,
   scarves, flags, wave, goal bounce); floodlight towers, ad boards,
   corner flags, grass stripes/speckles, goal top/back nets. Dribbling
   rewritten: ball follows the carrier’s facing direction, close at a
   jog (median 32.4 px), pushed further on sprint (38.3 px), cushioned
   first touch, sprinting into a defender loses the ball.
   Test suite reported 42/42 passed.
   Files: `~/workspace/makefun-soccer-game/merged-3d/` (updated).
10. **Enlarged players (user-approved final)** — player sprites scaled
    1.75× visually only (collision radius kept at 16 px so balance and
    dribbling tuning were untouched): near-end ~107 px tall, far-end
    ~52 px; ball drawn 1.5× larger and after the players so it cannot
    hide behind the carrier; goal posts raised. Test suite reported
    42/42 passed. The user approved this version (“就这个吧”).
    Files: `~/workspace/makefun-soccer-game/merged-3d/` (updated).
11. **Submission package (this folder)** — copied from
    `~/workspace/makefun-soccer-game/merged-3d/` (game files byte-identical,
    verified by md5sum); `main.ts` replaced with the kit-compliant version
    (copies `game/` + `screenshots/` to `/output` and writes
    `dossier.json` via `vendor/makefun-game.ts`); screenshots re-taken
    from this final code at 1280×800 to meet the gate caps (long side
    ≤ 1280, short side ≥ 480, each ≤ 256 KiB); MIT LICENSE and README
    added; `vendor/makefun-game.ts` copied unchanged from the official
    kit (`https://make.fun/c/best-soccer-game-20261207-1600/kit`,
    sha256 `dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129`).
    Files: `~/workspace/makefun-soccer-game/submission/`.

## What the transcript bundle still needs

- The real session logs for stages 1–11 (Muse sessions and their
  subagents, plus the Gemini build as a handed-over session if it is to be
  included — Gemini web/app keeps no exportable session file, so see the
  skill’s handed-over rules before including it).
- Run `node cli/makefun.mjs bundle` from the unpacked kit to produce the
  bundle; do not hand-write session files.
- The kit’s `bundle --dry-run` should be run first to list the sessions it
  finds; if it finds none (this workspace is a hosted/cloud workspace and
  may hold no harness log the kit reads), that must be declared with the
  kit’s gap mechanism rather than worked around by writing sessions from
  memory.
