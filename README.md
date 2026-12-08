[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/Clyan-yan/football-green/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/Clyan-yan/football-green/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

# Mini Soccer 5v5 — 绿茵之夜 / NIGHT CUP

A complete, original soccer game built for the make.fun bounty
**“Make the best soccer game”** (`best-soccer-game-20261207-1600`, $100,
deadline 2026-12-08 16:00 UTC / 2026-12-09 00:00 CST).

Perspective-3D (2.5D) rendering: Canvas 2D with a self-written perspective
projection — no WebGL, no external library, no CDN, no network request.
All art, names, slogans and sounds are original; nothing is copied from a
commercial game. 5v5, red (you) vs blue (AI), on a night stadium pitch
with a detailed crowd, floodlights, ad boards and corner flags.

## How to play

Open `game/index.html` in a desktop browser (Chrome recommended). It plays
fully offline — open the file directly or serve `game/` with any static
server. No build step, no install.

Click the pitch, press Space/Enter, or click **▶ 开始比赛 · KICK OFF**
to start. The kickoff menu lets you pick a mode and a difficulty first.

### Controls

| Input | Action |
|---|---|
| WASD / arrow keys | Move the controlled red player |
| Space | Power shot (aims at the far corner) |
| X | Pass / through-ball to the most advanced teammate |
| Shift | Sprint (drains the stamina bar; empty = no sprint until it recovers) |
| Tab / Q | Switch controlled player (by distance to the ball; Tab next, Q previous) |
| Mouse click on the pitch | Placed shot toward the clicked point (gold aim line shows the direction) |
| P | Pause · R | Restart |
| On-screen pad (below the pitch) | Direction / shoot / pass / switch / sprint buttons — mouse or touch |

After a pass, control follows the receiver. The controlled player is marked
with a gold ring and a “YOU 你 · n号” tag; the HUD shows who you control.

### Modes and difficulty

- **标准比赛 (Match, default):** 2 minutes, first to 3 goals wins; otherwise
  the higher score at full time wins.
- **限时挑战 (Rush):** 60 seconds — score as many goals as you can.
- **Difficulty:** 简单 Easy / 普通 Normal (default) / 困难 Hard — the blue
  AI’s speed, pressing, shot cooldown, shot error and shot power change.

The full-time screen shows the result plus real match stats: shots and
possession %. Goal banners name the scorer (e.g. “红队 5号 精彩进球！”).

## How to build / hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22+) copies `game/` and `screenshots/` to the output
directory and writes `dossier.json` with `buildDossier` from
`vendor/makefun-game.ts` (the kit’s file, copied unchanged). Outside the
grader, `MAKEFUN_OUTPUT_DIR` stands in for `/output`.

## Files

- `main.ts` — entry program (Node 22, standard library only).
- `game/index.html`, `game/style.css`, `game/game.js` — the playable game,
  plain static files; every file it loads lives under `game/`.
- `vendor/makefun-game.ts` — make.fun’s library, copied unchanged from the
  official kit downloaded from
  `https://make.fun/c/best-soccer-game-20261207-1600/kit`
  (kit `bundle_sha256 88e39380a631930ced9f822933d1ee0cb914170d1aeae7f05d75e216dbad8e7b`;
  this file’s sha256 is
  `dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129`,
  matching the kit’s `kit.json`).
- `screenshots/` — 3 real renders of this game’s own code, taken in a
  headless browser at 1280×800 (within the gate’s caps: long side ≤ 1280,
  short side ≥ 480, each ≤ 256 KiB). The first by name is the cover.
- `LICENSE` — MIT (OSI-approved).
- `transcripts/BUILD-HISTORY.md` — build-history note for the transcript
  bundle; the actual agent session logs are bundled separately with the
  kit’s CLI (`node cli/makefun.mjs bundle`) and are not in this folder.
