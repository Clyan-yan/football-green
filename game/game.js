/* Mini Soccer 5v5 — original, offline, no external assets.
   Red (you) attacks right, Blue (AI) attacks left.
   2-minute match, first to 3 also ends it. No fouls, arcade bounce walls. */
(function () {
  'use strict';
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var W = 1600, H = 900;
  // Bigger pitch (was 1056x456 on a 1280x720 canvas): the pitch is now
  // 1344x576 on a 1600x900 canvas, ~1.27x in each dimension, so there is
  // real room to build play instead of pinballing off the walls. Every
  // distance below (formations, keeper zones, shooting/corner zones,
  // speeds, kick powers, linework) is scaled from the old numbers by
  // the same ~1.27 factor unless noted. The canvas still scales down
  // cleanly (CSS width:100%, height:auto), so a height-limited chat
  // widget shows the whole pitch, just smaller.
  var PITCH = { x: 80, y: 120, w: 1344, h: 576 };
  var GOAL_H = 210, GOAL_W = 32;
  var MATCH_LEN = 120, WIN_SCORE = 3;
  var CX = PITCH.x + PITCH.w / 2, CY = PITCH.y + PITCH.h / 2;

  var scoreEl = document.getElementById('score');
  var scoreRedEl = document.getElementById('score-red');
  var scoreBlueEl = document.getElementById('score-blue');
  var clockEl = document.getElementById('clock');
  var bannerEl = document.getElementById('banner');
  var bannerTitleEl = document.getElementById('banner-title');
  var bannerSubEl = document.getElementById('banner-sub');
  var finalEl = document.getElementById('final');
  var finalTitle = document.getElementById('final-title');
  var focusHintEl = document.getElementById('focus-hint');
  // Focus hint: the game listens on window for keys, but in a chat-widget
  // iframe (or after clicking a button) keyboard focus can sit elsewhere
  // and WASD silently does nothing. Show a hint when playing unfocused.
  function updateFocusHint() {
    if (!focusHintEl) return;
    var lost = state === 'playing' && document.activeElement !== canvas;
    focusHintEl.hidden = !lost;
  }
  var finalScore = document.getElementById('final-score');
  var finalNote = document.getElementById('final-note');
  var finalShotsEl = document.getElementById('final-shots');
  var finalPossessionEl = document.getElementById('final-possession');
  var kickoffEl = document.getElementById('kickoff');

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // (SKINS is declared here, above the crowd, because crowd figures use it.)
  var SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#d99a5b'];
  // Detailed crowd: ~1000 individual spectators in 8 tiered rows, each
  // with a shirt colour, skin tone, hair, and (for some) a scarf, a flag
  // or raised arms. Deterministic, so the same crowd shows every load.
  // Rows sit in the far stand (screen y 54-187); vertical aisles split
  // the stand into sections A-G, walkways separate the tiers.
  var CROWD_ROWS = [
    { y: 58, s: 0.60 }, { y: 77, s: 0.64 }, { y: 96, s: 0.68 }, { y: 115, s: 0.73 },
    { y: 134, s: 0.78 }, { y: 153, s: 0.83 }, { y: 172, s: 0.89 }, { y: 191, s: 0.95 }
  ];
  var crowd = [];
  (function () {
    var rnd = mulberry32(20261208);
    var cols = ['#e5484d', '#3b82f6', '#ffd23e', '#f8fafc', '#22c55e', '#f97316',
      '#f472b6', '#a78bfa', '#14b8a6', '#fb923c', '#eab308', '#38bdf8', '#fca5a5', '#93c5fd'];
    var hairs = ['#1f2937', '#3f2d20', '#6b4a2f', '#b45309', '#e5e7eb', '#111827', '#7c2d12'];
    CROWD_ROWS.forEach(function (row) {
      for (var x = 12; x < W - 12; x += 11) {
        if ((x % 230) < 14) continue; // aisle between sections
        if (rnd() < 0.08) continue; // empty seat
        crowd.push({ x: x + rnd() * 4, y: row.y, s: row.s,
          c: cols[Math.floor(rnd() * cols.length)],
          skin: SKINS[Math.floor(rnd() * SKINS.length)],
          hair: hairs[Math.floor(rnd() * hairs.length)],
          ph: rnd() * 6.28, flag: rnd() < 0.05, waveArm: rnd() < 0.16,
          scarf: rnd() < 0.12, scarfC: rnd() < 0.5 ? '#e5484d' : '#3b82f6' });
      }
    });
  })();
  // Original, generic ad-board slogans only - no real brands, logos or trademarks.
  var ADS = [
    { t: 'MINI SOCCER', bg: '#0f2a4d', fg: '#ffd23e' },
    { t: 'GOAL RUSH', bg: '#7a1010', fg: '#ffffff' },
    { t: 'NIGHT CUP 2026', bg: '#123524', fg: '#9ed6a8' },
    { t: 'PLAY BOLD', bg: '#3b1d5e', fg: '#ffd23e' },
    { t: 'TOP CORNER', bg: '#0b4a5a', fg: '#ffffff' },
    { t: 'SUPER STRIKER', bg: '#5a3a00', fg: '#ffe9a8' },
    { t: 'NIGHT LEAGUE', bg: '#1c2b4a', fg: '#93c5fd' },
    { t: 'GOLDEN BOOT', bg: '#4a2c00', fg: '#ffd23e' },
    { t: 'MIDNIGHT FC', bg: '#2d1b4e', fg: '#f8fafc' },
    { t: 'SUPER SUNDAY', bg: '#083344', fg: '#67e8f9' }
  ];
  // Deterministic grass speckles, for a mown-grass texture (no image needed).
  var speckles = [];
  (function () {
    var rnd = mulberry32(20261209);
    for (var i = 0; i < 900; i++) {
      speckles.push({ x: PITCH.x + rnd() * PITCH.w, y: PITCH.y + rnd() * PITCH.h,
        r: 0.7 + rnd() * 1.4, light: rnd() < 0.5 });
    }
  })();
  // Worn grass: pale patches where play concentrates (centre spot, both
  // goalmouths) plus tiny wear flecks along the painted lines.
  var wearSpots = [
    { x: CX, y: CY, rx: 85, ry: 42 }, { x: PITCH.x + 110, y: CY, rx: 70, ry: 55 },
    { x: PITCH.x + PITCH.w - 110, y: CY, rx: 70, ry: 55 },
    { x: CX - 260, y: CY, rx: 55, ry: 30 }, { x: CX + 260, y: CY, rx: 55, ry: 30 }
  ];
  var lineWear = [];
  (function () {
    var rnd = mulberry32(20261210);
    for (var i = 0; i < 260; i++) {
      var edge = Math.floor(rnd() * 5);
      var p = { x: CX, y: CY };
      if (edge === 0) { p.x = PITCH.x + rnd() * PITCH.w; p.y = PITCH.y; }
      else if (edge === 1) { p.x = PITCH.x + rnd() * PITCH.w; p.y = PITCH.y + PITCH.h; }
      else if (edge === 2) { p.x = PITCH.x; p.y = PITCH.y + rnd() * PITCH.h; }
      else if (edge === 3) { p.x = PITCH.x + PITCH.w; p.y = PITCH.y + rnd() * PITCH.h; }
      else { p.x = CX; p.y = PITCH.y + rnd() * PITCH.h; }
      p.r = 0.8 + rnd() * 1.6;
      lineWear.push(p);
    }
  })();
  var ballTrail = [];

  function formation(team) {
    var dir = team === 'red' ? 1 : -1;
    var gx = team === 'red' ? PITCH.x + 48 : PITCH.x + PITCH.w - 48;
    var base = [
      { role: 'GK', x: gx, y: CY },
      { role: 'DF', x: CX - dir * 380, y: CY - 190 },
      { role: 'DF', x: CX - dir * 380, y: CY + 190 },
      { role: 'MF', x: CX - dir * 134, y: CY },
      { role: 'FW', x: CX + dir * 134, y: CY - 57 }
    ];
    return base.map(function (p, i) {
      return { team: team, num: i + 1, role: p.role, x: p.x, y: p.y, homeX: p.x, homeY: p.y,
        vx: 0, vy: 0, r: 16, controlled: false, kickCd: 0, bob: 0, speed: 0,
        skin: SKINS[(i + (team === 'blue' ? 2 : 0)) % SKINS.length], fx: dir, fy: 0,
        _faceAng: dir > 0 ? 0 : Math.PI, _turnRate: 0,
        unstickT: 0, unstickX: 0, unstickY: 0, _lx: p.x, _ly: p.y, _lt: 0, _stuckT: 0 };
    });
  }

  var players = [], ball, state, timeLeft, score, goalTimer, controlledIdx, keys, soundOn, audioCtx;
  var particles = [], crowdExcite = 0, elapsed = 0, repickTimer = 0, blueShotCd = 0, lastKickAt = -99;
  var lastKickX = CX, lastKickY = CY; // where the ball was when last struck
  var cornerCampT = 0; // how long the ball has sat slow in a corner (anti-stall)
  var dribbleBreakT = 0; // after a tackle/deflection, close control can't re-grip yet
  var dribbleActive = false; // close control is currently engaged (hysteresis: see below)
  // Last measured dribble state, for the SOCCER.dribble test hook.
  var dribbleInfo = { carrierNum: null, dist: 0, targetDist: 0, speed: 0, sprinting: false, turnRate: 0, mode: 'none' };
  var passTarget = null, passAt = 0; // pass-follow: control follows the receiver
  var switchFlash = 0; // seconds left of the "you just switched" ring pulse
  var screenShake = 0;
  var mouse = { x: CX, y: CY, inside: false };
  // Gameplay variety: difficulty + extra mode (default mode is unchanged for the submission).
  var mode = 'match'; // 'match' = 2-min 5v5 first to 3 | 'challenge' = 60s goal rush
  var difficulty = 'normal'; // 'easy' | 'normal' | 'hard'
  // Blue finishing is deliberately less clinical than the player's on normal:
  // slower shots, wider aim error and a longer cooldown, so an idle player
  // is not punished with an instant goal while a careless one still concedes.
  var DIFF = {
    easy:   { ai: 0.85, shotCd: 5.0, err: 44, power: 480, label: '简单' },
    normal: { ai: 1.0,  shotCd: 5.0, err: 42, power: 490, label: '普通' },
    hard:   { ai: 1.15, shotCd: 2.5, err: 18, power: 570, label: '困难' }
  };
  var CHALLENGE_LEN = 60;
  var stamina = 100; // sprint stamina: drains while sprinting, regens otherwise
  // Match stats (merged from the Gemini version): shots counted on real
  // shots, possession accumulated from the last team to touch the ball.
  var stats = { shotsRed: 0, shotsBlue: 0, possRed: 0, possBlue: 0 };
  var lastTouch = null; // player who last touched/kicked the ball (for scorer + possession)
  keys = {}; soundOn = false; audioCtx = null;

  function resetPositions(kickoffTeam) {
    players = formation('red').concat(formation('blue'));
    ball = { x: CX, y: CY, vx: 0, vy: 0, r: 9, spin: 0, z: 0, vz: 0 };
    var fw = players.filter(function (p) { return p.team === kickoffTeam && p.role === 'FW'; })[0];
    if (fw) { fw.x = ball.x - (kickoffTeam === 'red' ? 30 : -30); fw.y = ball.y; }
    controlledIdx = 0; repickTimer = 0; cornerCampT = 0; passTarget = null; switchFlash = 0;
    dribbleActive = false; dribbleBreakT = 0;
    players.forEach(function (p) { p.controlled = false; });
    pickControlled();
  }
  function resetMatch() {
    score = { red: 0, blue: 0 }; timeLeft = mode === 'challenge' ? CHALLENGE_LEN : MATCH_LEN;
    state = 'ready'; goalTimer = 0; stamina = 100;
    particles = []; crowdExcite = 0; blueShotCd = 0; screenShake = 0;
    stats = { shotsRed: 0, shotsBlue: 0, possRed: 0, possBlue: 0 }; lastTouch = null;
    resetPositions('red'); syncHUD(); hideBanner(); updateFocusHint();
    finalEl.classList.add('hidden'); kickoffEl.classList.remove('hidden');
  }
  function startMatch() {
    if (state === 'over') resetMatch();
    state = 'playing'; kickoffEl.classList.add('hidden'); finalEl.classList.add('hidden');
    // Grab keyboard focus for the canvas: in a chat-widget iframe the
    // keys go to whichever element is focused, and after clicking the
    // start button focus would otherwise stay on that button.
    try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); }
    updateFocusHint();
    beep(880, 0.12);
  }
  function endMatch() {
    state = 'over';
    syncHUD(); // keep the top scoreboard/clock in step with the final card
    var winner;
    if (mode === 'challenge') {
      winner = score.red > 0 ? '挑战结束！你进了 ' + score.red + ' 球！' : '挑战结束！这局没进球，再试一次！';
    } else {
      winner = score.red === score.blue ? '平局 Draw！'
        : (score.red > score.blue ? '红队获胜！Red wins!' : '蓝队获胜！Blue wins!');
    }
    finalTitle.textContent = 'FULL TIME 全场结束';
    finalScore.textContent = score.red + ' : ' + score.blue;
    finalNote.textContent = winner;
    if (finalShotsEl) finalShotsEl.textContent = stats.shotsRed + ' - ' + stats.shotsBlue;
    if (finalPossessionEl) {
      var totalPoss = stats.possRed + stats.possBlue;
      var redPct = totalPoss > 0 ? Math.round((stats.possRed / totalPoss) * 100) : 50;
      finalPossessionEl.textContent = redPct + '% - ' + (100 - redPct) + '%';
    }
    finalEl.classList.remove('hidden');
    updateFocusHint();
    beep(660, 0.2); setTimeout(function () { beep(880, 0.25); }, 220);
  }
  function showBanner(t, sub) {
    bannerTitleEl.textContent = t;
    bannerSubEl.textContent = sub || '';
    bannerEl.classList.remove('hidden');
  }
  function hideBanner() { bannerEl.classList.add('hidden'); }
  function bumpScoreEl(el) {
    if (!el) return;
    el.classList.remove('bump');
    void el.offsetWidth; // restart the animation
    el.classList.add('bump');
    setTimeout(function () { el.classList.remove('bump'); }, 260);
  }
  function syncHUD() {
    if (scoreRedEl) scoreRedEl.textContent = String(score.red);
    if (scoreBlueEl) scoreBlueEl.textContent = String(score.blue);
    scoreEl.textContent = score.red + ' : ' + score.blue; // kept for test-hook compat
    var s = Math.max(0, Math.ceil(timeLeft));
    clockEl.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    clockEl.classList.toggle('urgent', timeLeft <= 15 && state === 'playing');
    var minuteEl = document.getElementById('minute');
    if (minuteEl) {
      var len = mode === 'challenge' ? CHALLENGE_LEN : MATCH_LEN;
      var played = len - Math.max(0, timeLeft);
      minuteEl.textContent = String(Math.min(90, 1 + Math.floor(played / (len / 90)))).padStart(2, '0') + "'";
    }
    var staminaEl = document.getElementById('stamina-fill');
    if (staminaEl) staminaEl.style.width = Math.max(0, Math.min(100, stamina)) + '%';
    // Controlled-player HUD label: who you are driving right now.
    var ctrlLabel = document.getElementById('controlled-label');
    if (ctrlLabel && players.length && players[controlledIdx]) {
      var cp = players[controlledIdx];
      ctrlLabel.textContent = cp.num + '号 ' + ROLE_CN[cp.role];
    }
  }
  var ROLE_CN = { GK: '门将', DF: '后卫', MF: '中场', FW: '前锋' };
  function beep(freq, dur) {
    if (!soundOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = freq; o.type = 'sine';
      g.gain.setValueAtTime(0.12, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + dur);
    } catch (e) { /* sound is optional */ }
  }
  function burst(x, y, colors) {
    for (var i = 0; i < 46; i++) {
      var a = Math.random() * 6.283, sp = 60 + Math.random() * 220;
      particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80,
        c: colors[i % colors.length], life: 0.9 + Math.random() * 0.7, t: 0, r: 2 + Math.random() * 3 });
    }
  }
  // Small kick dust: a few white sparks where the ball was struck.
  function kickDust(x, y) {
    for (var i = 0; i < 8; i++) {
      var a = Math.random() * 6.283, sp = 30 + Math.random() * 90;
      particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        c: 'rgba(255,255,255,0.85)', life: 0.22 + Math.random() * 0.16, t: 0, r: 2 + Math.random() * 2.5 });
    }
  }

  function nearestRed() {
    var best = 0, bd = 1e9;
    players.forEach(function (p, i) {
      if (p.team !== 'red' || p.role === 'GK') return;
      var d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  function nearestBlue() {
    var best = null, bd = 1e9;
    players.forEach(function (p) {
      if (p.team !== 'blue' || p.role === 'GK') return;
      var d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (d < bd) { bd = d; best = p; }
    });
    return best;
  }
  // Red players sorted by distance to the ball (nearest first). The keeper
  // is only in the list when the ball is actually near the keeper.
  function redSwitchList() {
    var list = players.filter(function (p) { return p.team === 'red' && p.role !== 'GK'; });
    list.sort(function (a, b) {
      return Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y);
    });
    var gk = players.filter(function (p) { return p.team === 'red' && p.role === 'GK'; })[0];
    if (gk && Math.hypot(gk.x - ball.x, gk.y - ball.y) < 130) list.push(gk);
    return list;
  }
  // Best red player for the ball right now: nearest outfielder, or the
  // keeper when the ball is close to the keeper.
  function bestRedForBall() {
    var best = null, bd = 1e9;
    players.forEach(function (p) {
      if (p.team !== 'red') return;
      if (p.role === 'GK' && Math.hypot(p.x - ball.x, p.y - ball.y) >= 130) return;
      var d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (d < bd) { bd = d; best = p; }
    });
    return best || players[0];
  }
  function setControlled(p, flash) {
    players.forEach(function (q) { q.controlled = false; });
    controlledIdx = players.indexOf(p);
    p.controlled = true;
    repickTimer = 1.0; // brief lockout so auto-switch can't instantly undo a manual switch
    if (flash) switchFlash = 0.7;
    syncHUD();
  }
  function pickControlled() { setControlled(bestRedForBall(), false); }
  // Tab = next-nearest red player to the ball, Q = previous-nearest.
  // Cycling is by distance to the ball, not by formation order, so a press
  // always lands on a sensible player near the action.
  function switchPlayer(dir) {
    var list = redSwitchList();
    if (list.length < 2) return;
    var cur = list.indexOf(players[controlledIdx]);
    var next = list[(cur + dir + list.length) % list.length];
    setControlled(next, true);
  }
  // Is (x,y) inside a corner zone (near both a side wall and an end wall)?
  function isCornerZone(x, y) {
    var nearX = x < PITCH.x + 115 || x > PITCH.x + PITCH.w - 115;
    var nearY = y < PITCH.y + 115 || y > PITCH.y + PITCH.h - 115;
    return nearX && nearY;
  }
  // Clearance: boot a stuck ball upfield toward the middle, away from the corner.
  function clearBall(p) {
    var tx = p.team === 'red' ? CX + 250 : CX - 250;
    var ty = CY + (ball.y < CY ? 150 : -150);
    kick(tx, ty, 600, p, false);
  }
  function kick(tx, ty, power, kicker, isShot) {
    var dx = tx - ball.x, dy = ty - ball.y, len = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / len) * power; ball.vy = (dy / len) * power;
    // Loft: hard shots leave the ground, passes stay low. z is visual +
    // shadow separation only; ground physics (walls/goals) is unchanged.
    ball.vz = power > 600 ? 210 + Math.random() * 60 : power > 440 ? 120 : 60;
    lastKickAt = elapsed; lastKickX = ball.x; lastKickY = ball.y; beep(220, 0.08);
    kickDust(ball.x, ball.y);
    if (kicker) {
      lastTouch = kicker;
      if (isShot) { if (kicker.team === 'red') stats.shotsRed += 1; else stats.shotsBlue += 1; }
    }
  }
  function shootControlled() {
    var p = players[controlledIdx];
    if (Math.hypot(p.x - ball.x, p.y - ball.y) > 40) return;
    // Aim at the far corner from the shooter's lane: top corner if low, bottom if high.
    var aimY = ball.y < CY ? CY + GOAL_H / 2 - 12 : CY - GOAL_H / 2 + 12;
    // Sprinting costs accuracy: a full-pelt shot is wilder than a settled one.
    if (p.speed > 300) aimY += Math.random() * 90 - 45;
    kick(PITCH.x + PITCH.w + 40, aimY, 760, p, true);
  }
  function passControlled() {
    var me = players[controlledIdx];
    if (Math.hypot(me.x - ball.x, me.y - ball.y) > 40) return;
    // Pass to the most advanced red teammate who is not the keeper.
    var best = null, bd = -1e9;
    players.forEach(function (p) {
      if (p.team !== 'red' || p === me || p.role === 'GK') return;
      var ahead = p.x - me.x; // red attacks right
      if (ahead > 20 && ahead > bd) { bd = ahead; best = p; }
    });
    if (!best) best = players.filter(function (p) { return p.team === 'red' && p.role === 'MF'; })[0];
    // A sprinting pass is sloppier: the lead wanders off the receiver's run.
    var leadX = 38, leadY = 0;
    if (me.speed > 300) { leadX += Math.random() * 36 - 18; leadY += Math.random() * 50 - 25; }
    if (best) { kick(best.x + leadX, best.y + leadY, 460, me, false); passTarget = best; passAt = elapsed; }
  }
  function shootToward(clientX, clientY) {
    var p = players[controlledIdx];
    if (Math.hypot(p.x - ball.x, p.y - ball.y) > 46) return;
    var rect = canvas.getBoundingClientRect();
    var wpt = unproject((clientX - rect.left) * (W / rect.width), (clientY - rect.top) * (H / rect.height));
    var tx = wpt.x, ty = wpt.y;
    kick(tx, ty, 660, p, tx > CX); // a click into the blue half counts as a shot
  }
  function clampToPitch(p, m) {
    p.x = Math.max(PITCH.x + m, Math.min(PITCH.x + PITCH.w - m, p.x));
    p.y = Math.max(PITCH.y + m, Math.min(PITCH.y + PITCH.h - m, p.y));
  }
  function moveToward(p, tx, ty, speed, dt) {
    // Clamp the target inside the area a player's centre can actually
    // reach: a target beyond the wall (e.g. a ball resting in the corner)
    // is unreachable and used to make the player push into the wall forever.
    tx = Math.max(PITCH.x + p.r, Math.min(PITCH.x + PITCH.w - p.r, tx));
    ty = Math.max(PITCH.y + p.r, Math.min(PITCH.y + PITCH.h - p.r, ty));
    var dx = tx - p.x, dy = ty - p.y, len = Math.hypot(dx, dy);
    if (len < 4) { p.vx = 0; p.vy = 0; p.speed = 0; return; } // arrived: clear stale velocity
    p.fx = dx / len; p.fy = dy / len; p.vx = (dx / len) * speed; p.vy = (dy / len) * speed;
    p.x += (dx / len) * speed * dt; p.y += (dy / len) * speed * dt; p.speed = speed;
  }

  function update(dt) {
    elapsed += dt;
    // Particles + crowd excitement always animate, even on overlays.
    particles.forEach(function (pt) { pt.t += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 320 * dt; });
    particles = particles.filter(function (pt) { return pt.t < pt.life; });
    if (crowdExcite > 0) crowdExcite -= dt;
    if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 30);
    if (switchFlash > 0) switchFlash = Math.max(0, switchFlash - dt);

    if (state === 'goal') {
      goalTimer -= dt; ball.vx *= 0.94; ball.vy *= 0.94; ball.x += ball.vx * dt; ball.y += ball.vy * dt;
      if (goalTimer <= 0) {
        hideBanner();
        if (mode === 'match' && (score.red >= WIN_SCORE || score.blue >= WIN_SCORE)) { endMatch(); return; }
        resetPositions(score.red > score.blue ? 'blue' : 'red');
        state = 'playing';
      }
      return;
    }
    if (state !== 'playing') return;
    timeLeft -= dt; blueShotCd -= dt; repickTimer -= dt;
    if (timeLeft <= 0) { timeLeft = 0; syncHUD(); endMatch(); return; }

    // --- controlled red player (WASD/arrows, Shift = sprint) ---
    var ctrl = players[controlledIdx];
    var mx = (keys['arrowright'] || keys['d'] ? 1 : 0) - (keys['arrowleft'] || keys['a'] ? 1 : 0);
    var my = (keys['arrowdown'] || keys['s'] ? 1 : 0) - (keys['arrowup'] || keys['w'] ? 1 : 0);
    var ml = Math.hypot(mx, my) || 1;
    // Sprint stamina: drains while sprinting, regens when not; empty = no sprint until recovered.
    var wantSprint = !!keys['shift'] && (mx || my) && stamina > 0;
    if (wantSprint) stamina = Math.max(0, stamina - 30 * dt);
    else stamina = Math.min(100, stamina + 18 * dt);
    var sprint = wantSprint ? 1.45 : 1;
    var cs = 245 * sprint;
    ctrl.x += (mx / ml) * cs * dt * (mx || my ? 1 : 0);
    ctrl.y += (my / ml) * cs * dt * (mx || my ? 1 : 0);
    ctrl.vx = mx * cs; ctrl.vy = my * cs; ctrl.speed = (mx || my) ? cs : 0;
    if (mx || my) { ctrl.fx = mx / ml; ctrl.fy = my / ml; }

    // --- AI ---
    var chaser = nearestBlue();
    players.forEach(function (p) {
      if (p.controlled) return;
      // Unstuck override: a player that was diverted to break out of a
      // stall keeps walking toward its breakout point for ~1s.
      if (p.unstickT > 0) {
        moveToward(p, p.unstickX, p.unstickY, 230, dt);
        p.unstickT -= dt;
      } else if (p.role === 'GK') {
        var gx = p.team === 'red' ? PITCH.x + 48 : PITCH.x + PITCH.w - 48;
        var gy = CY + Math.max(-91, Math.min(91, (ball.y - CY) * 0.55));
        // Rush out only for a genuine threat: a slow ball close to the line
        // AND in line with the mouth. Chasing a ball hugging the wall far
        // outside the mouth dragged the keeper out and left the far side
        // of the goal open for the shot that followed.
        var mouthThreat = Math.abs(ball.y - CY) < 150;
        var bSpeed = Math.hypot(ball.vx, ball.vy);
        var incoming = p.team === 'red' ? ball.vx < -100 : ball.vx > 100;
        if (mouthThreat && Math.abs(ball.x - gx) < 200 && bSpeed < 480) moveToward(p, ball.x, ball.y, 295, dt);
        // Shot reaction: a fast ball flying at the goal from close range
        // gets a quicker keeper (245 vs 180). The 0.55 tracking factor is
        // unchanged, so a placed far-corner shot still beats the keeper —
        // its target never reaches the ball's crossing point — while a
        // slower blue shot from the wall now gets read in time.
        else if (incoming && bSpeed > 380 && Math.abs(ball.x - gx) < 340) {
          moveToward(p, gx, gy, 245, dt);
        }
        else moveToward(p, gx, gy, 180, dt);
      } else if (p.team === 'blue') {
        var aiMul = DIFF[difficulty].ai; // difficulty scales blue speed/pressing
        if (p === chaser) {
          moveToward(p, ball.x, ball.y, 220 * aiMul, dt);
          // Blue shoots when close to the red goal, at most once per difficulty cooldown.
          if (blueShotCd <= 0 && Math.hypot(p.x - ball.x, p.y - ball.y) < 28 && ball.x < PITCH.x + 400) {
            var aim = ball.y < CY ? CY + GOAL_H / 2 - 16 : CY - GOAL_H / 2 + 16;
            aim += Math.random() * DIFF[difficulty].err * 2 - DIFF[difficulty].err; // blue is not a perfect finisher: some shots miss
            kick(PITCH.x - 40, aim, DIFF[difficulty].power, p, true); blueShotCd = DIFF[difficulty].shotCd;
          }
        } else if (p.role === 'FW' && ball.x > CX + 130) {
          // Second blue forward presses when red carries the ball into blue's half.
          moveToward(p, ball.x, ball.y, 205 * aiMul, dt);
        } else if (p.role === 'FW') {
          // Second blue forward cuts toward the red goal to support.
          moveToward(p, PITCH.x + 380, ball.y * 0.6 + CY * 0.4, 200 * aiMul, dt);
        } else {
          moveToward(p, p.homeX + (ball.x - CX) * 0.22, p.homeY + (ball.y - CY) * 0.22, 200 * aiMul, dt);
        }
      } else {
        // Red teammates: press the ball when blue is carrying it into red's
        // half (nearest outfielder only); otherwise FW makes a run when red
        // has the ball, MF supports, DF hold shape.
        var hasBall = Math.hypot(ctrl.x - ball.x, ctrl.y - ball.y) < 60;
        var blueThreat = ball.x < CX || ball.vx < -120;
        var nearestMate = null, nd = 1e9;
        players.forEach(function (q) {
          if (q.team !== 'red' || q.controlled || q.role === 'GK') return;
          var dd = Math.hypot(q.x - ball.x, q.y - ball.y);
          if (dd < nd) { nd = dd; nearestMate = q; }
        });
        if (blueThreat && p === nearestMate && !hasBall) moveToward(p, ball.x, ball.y, 220, dt);
        else if (p.role === 'FW' && hasBall) moveToward(p, PITCH.x + PITCH.w - 260, ball.y < CY ? CY - 125 : CY + 125, 225, dt);
        else moveToward(p, p.homeX + (ball.x - CX) * 0.25, p.homeY + (ball.y - CY) * 0.25, 200, dt);
      }
      clampToPitch(p, 16);
    });
    clampToPitch(ctrl, 16);

    // Player separation: overlapping AI players push each other apart so
    // two chasers can't pile up on the same spot (e.g. in a corner) and
    // block each other. The controlled player is never shoved.
    for (var si = 0; si < players.length; si++) {
      for (var sj = si + 1; sj < players.length; sj++) {
        var pa = players[si], pb = players[sj];
        var sdx = pb.x - pa.x, sdy = pb.y - pa.y, sd = Math.hypot(sdx, sdy);
        if (sd > 0.01 && sd < 30) {
          var push = (30 - sd) / 2, snx = sdx / sd, sny = sdy / sd;
          if (!pa.controlled) { pa.x -= snx * push; pa.y -= sny * push; }
          if (!pb.controlled) { pb.x += snx * push; pb.y += sny * push; }
        }
      }
    }
    players.forEach(function (p) { if (!p.controlled) clampToPitch(p, 16); });

    // Unstuck detection (safety net): an AI outfielder that barely moves
    // for a second while it is right on the ball is stalled — either clear
    // the ball (if it can reach it) or divert the player toward the middle.
    players.forEach(function (p) {
      if (p.controlled || p.role === 'GK') return;
      if (elapsed - p._lt > 0.5) {
        var moved = Math.hypot(p.x - p._lx, p.y - p._ly);
        var dBall = Math.hypot(p.x - ball.x, p.y - ball.y);
        if (moved < 3 && dBall < 90) p._stuckT += 0.5; else p._stuckT = 0;
        p._lx = p.x; p._ly = p.y; p._lt = elapsed;
        if (p._stuckT >= 1.0) {
          p._stuckT = 0;
          if (dBall < 36) { clearBall(p); }
          else {
            p.unstickX = Math.max(PITCH.x + 30, Math.min(PITCH.x + PITCH.w - 30,
              ball.x + (CX - ball.x) * 0.25));
            p.unstickY = Math.max(PITCH.y + 30, Math.min(PITCH.y + PITCH.h - 30,
              ball.y + (CY - ball.y) * 0.25));
            p.unstickT = 1.0;
          }
        }
      }
    });

    // --- Dribbling: close control (rewritten) ---
    // Old behaviour snapped the ball to a fixed 24px in front of the
    // carrier's velocity direction, so the ball lagged behind on turns,
    // sat dead-centre when standing still, and a pass arrived at full
    // speed and bounced off the receiver. New behaviour:
    //  * the ball has a target point in front of the carrier's FACING
    //    (fx/fy), at a distance that grows with speed: close at a jog,
    //    pushed further ahead at a sprint;
    //  * the ball moves toward that point with feed-forward (it travels
    //    with the carrier) plus a soft correction, so it tracks turns
    //    without snapping or swinging wildly;
    //  * turning sharply at speed costs control: the touch gets heavier
    //    (target further out) and the correction gets looser, so the
    //    ball trails a little instead of teleporting round the turn;
    //  * a fast incoming pass is cushioned on first touch (see below).
    // Keepers never carry the ball: the glue let a keeper drag the ball
    // along the goal line and into its own net.
    var carrier = null, cd = 1e9;
    players.forEach(function (p) {
      if (p.role === 'GK') return;
      var d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (d < cd) { cd = d; carrier = p; }
    });
    // Facing turn rate per outfielder: how fast the player is rotating,
    // smoothed, in rad/s. Used to price sharp turns at speed.
    players.forEach(function (p) {
      if (p.role === 'GK') return;
      var ang = Math.atan2(p.fy || 0, p.fx || 1);
      var diff = ang - (p._faceAng === undefined ? ang : p._faceAng);
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p._turnRate = (p._turnRate || 0) * 0.7 + (Math.abs(diff) / Math.max(dt, 0.001)) * 0.3;
      p._faceAng = ang;
    });
    var ballSpeed = Math.hypot(ball.vx, ball.vy);
    if (dribbleBreakT > 0) dribbleBreakT -= dt;
    // First touch: a fast ball arriving at an outfielder is cushioned
    // (velocity damped toward the receiver's own motion) instead of
    // bouncing away. The guard is distance-based, not time-based: the
    // ball must have travelled 55px from where it was struck, so the
    // kicker can't trap their own pass — but a short pass, which arrives
    // ~0.15s after the kick, can still be cushioned. Not the keeper —
    // a keeper facing a hard shot parries it.
    if (ballSpeed > 260 && Math.hypot(ball.x - lastKickX, ball.y - lastKickY) > 55) {
      var recv = null, rd = 1e9;
      players.forEach(function (p) {
        if (p.role === 'GK') return;
        var d = Math.hypot(p.x - ball.x, p.y - ball.y);
        if (d < 40 && d < rd) { rd = d; recv = p; }
      });
      if (recv) {
        var toRx = recv.x - ball.x, toRy = recv.y - ball.y;
        var rl = Math.hypot(toRx, toRy) || 1;
        var approaching = (ball.vx * toRx + ball.vy * toRy) / rl;
        if (approaching > 60) {
          ball.vx = ball.vx * 0.32 + recv.vx * 0.45;
          ball.vy = ball.vy * 0.32 + recv.vy * 0.45;
          ballSpeed = Math.hypot(ball.vx, ball.vy);
          lastTouch = recv;
        }
      }
    }
    // Possession: the team of the last player to kick or actually control
    // (slow-dribble) the ball owns the clock. Mere proximity doesn't count:
    // a shot flying past a defender is not a touch, and it must not steal
    // the scorer credit for the goal that follows.
    if (carrier && cd < 44 && ballSpeed < 320) lastTouch = carrier;
    if (lastTouch) { if (lastTouch.team === 'red') stats.possRed += dt; else stats.possBlue += dt; }
    var dribbling = false;
    // Hysteresis: engage when the ball is close (36px), but stay engaged
    // out to 50px — a sharp turn at speed pushes the ball out to ~48px
    // for a moment, and dropping control mid-turn would feel broken.
    var engage = carrier && cd < 36 && ballSpeed < 300 && elapsed - lastKickAt > 0.2 && dribbleBreakT <= 0;
    var keep = dribbleActive && carrier && cd < 50 && ballSpeed < 320 && dribbleBreakT <= 0;
    if (engage || keep) {
      dribbling = true; dribbleActive = true;
      var cspeed = Math.hypot(carrier.vx, carrier.vy);
      var sprinting = cspeed > 300;
      // Touch distance: ~33px at a jog, ~40px at a sprint.
      var targetDist = 18 + 22 * Math.min(1, cspeed / 355);
      // Sharp turn at speed: heavier touch, ball pushed further out.
      var turnCost = Math.min(1, (carrier._turnRate || 0) / 6) * Math.min(1, cspeed / 300);
      targetDist += turnCost * 8;
      var fx = carrier.fx || (carrier.team === 'red' ? 1 : -1), fy = carrier.fy || 0;
      var fl = Math.hypot(fx, fy) || 1; fx /= fl; fy /= fl;
      var tx = carrier.x + fx * targetDist, ty = carrier.y + fy * targetDist;
      // Soft follow, not a snap: tight at low speed, looser when
      // sprinting or turning hard. Feed-forward (moving with the
      // carrier) cancels the steady-state lag a plain lerp would leave.
      var k = 20 - 9 * Math.min(1, cspeed / 355) - 5 * turnCost;
      var follow = Math.min(1, Math.max(0, k * dt));
      ball.x += carrier.vx * dt * 0.92; ball.y += carrier.vy * dt * 0.92;
      ball.x += (tx - ball.x) * follow; ball.y += (ty - ball.y) * follow;
      ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
      dribbleInfo = { carrierNum: carrier.num, dist: Math.hypot(ball.x - carrier.x, ball.y - carrier.y),
        targetDist: targetDist, speed: cspeed, sprinting: sprinting,
        turnRate: carrier._turnRate || 0, mode: 'dribble' };
    } else if (carrier) {
      dribbleActive = false;
      dribbleInfo = { carrierNum: carrier.num, dist: cd, targetDist: 0,
        speed: Math.hypot(carrier.vx, carrier.vy), sprinting: false,
        turnRate: carrier._turnRate || 0, mode: dribbleBreakT > 0 ? 'loose-break' : 'loose' };
    } else {
      dribbleActive = false;
      dribbleInfo.mode = 'none';
    }

    // Corner anti-stall (root-cause fix for the corner freeze): a ball can
    // rest exactly in a corner that no player's centre can reach — players
    // are clamped 16px from the wall while the ball rests 9px from it —
    // so the chaser's collision pushes the ball into the wall, the wall
    // clamp pushes it back, and the glue re-pins it, forever. If a slow
    // ball camps in a corner while an AI player (not you) carries it,
    // that player clears it upfield after 0.8s instead of standing there.
    // A controlled carrier counts too when you are idle (no direction
    // keys held): auto-switch can hand you a player pinning the ball in
    // a corner while you do nothing, and blocking the clear for any
    // controlled carrier then deadlocks the corner forever. A user who
    // IS steering (keys held) is never cleared — shielding in the
    // corner on purpose still works.
    var cornerCarrier = carrier && (!carrier.controlled || (!mx && !my)) ? carrier : null;
    if (isCornerZone(ball.x, ball.y) && ballSpeed < 80 && cornerCarrier) {
      // Attacking corner (the carrier's shooting end): give the attacker
      // time to shoot first. Defensive corner: clear quickly.
      var attackingCorner = cornerCarrier.team === 'red' ? ball.x > CX : ball.x < CX;
      var dwell = attackingCorner ? 2.5 : 0.8;
      cornerCampT += dt;
      if (cornerCampT > dwell) {
        var clearer = null, nd = 1e9;
        players.forEach(function (p) {
          if (p.role === 'GK') return;
          if (p.controlled && (mx || my)) return; // never clear for an active user
          var dd = Math.hypot(p.x - ball.x, p.y - ball.y);
          if (dd < nd) { nd = dd; clearer = p; }
        });
        if (clearer && nd < 40) { clearBall(clearer); cornerCampT = 0; }
      }
    } else cornerCampT = 0;

    // Pass follow: after you pass, control follows the receiver once the
    // ball is closer to them than to the passer (or after 0.6s) — the way
    // it works in real soccer games. No more passing and then standing
    // around as the passer while the ball runs away.
    if (passTarget) {
      var pti = players.indexOf(passTarget);
      if (pti < 0) { passTarget = null; }
      else if (Math.hypot(ball.x - passTarget.x, ball.y - passTarget.y) <
          Math.hypot(ball.x - ctrl.x, ball.y - ctrl.y) + 10 || elapsed - passAt > 0.6) {
        setControlled(passTarget, true);
        passTarget = null;
        ctrl = players[controlledIdx];
      }
    }
    // Auto-switch: never while you are carrying the ball (mid-dribble),
    // and never while you are holding a direction key — yanking control
    // mid-steer is exactly what feels bad. Otherwise, if a teammate is
    // much closer to the ball than you are, switch to them.
    if (!passTarget && repickTimer <= 0 && !mx && !my) {
      var best = bestRedForBall();
      var dCtrl = Math.hypot(ctrl.x - ball.x, ctrl.y - ball.y);
      var dBest = Math.hypot(best.x - ball.x, best.y - ball.y);
      var isCarrier = dCtrl < 40;
      if (best !== ctrl && !isCarrier && dCtrl > 170 && dBest + 90 < dCtrl) {
        setControlled(best, true);
      }
    }

    // --- ball: player contact, friction, walls, goals ---
    // Grace period after a kick: the shot must not collide with its own shooter.
    var inGrace = elapsed - lastKickAt < 0.25;
    players.forEach(function (p) {
      if (inGrace) return;
      var dx = ball.x - p.x, dy = ball.y - p.y, d = Math.hypot(dx, dy), min = p.r + ball.r;
      if (d < min && d > 0.01) {
        if (carrier === p && dribbling) return; // own close control: no bounce
        if (dribbling && p.team !== carrier.team) {
          // Tackle: running straight into a defender loses the ball.
          // The defender pokes it loose (away from themselves) and close
          // control breaks for 0.45s, so the ball can't be instantly
          // re-glued and the carrier can't just dribble through bodies.
          // A chaser behind the carrier can't reach the ball — it sits
          // in front of the carrier, out of the chaser's reach — so this
          // only fires on a genuine front/side challenge. A sprinting
          // carrier is easier to rob: the ball sits further ahead (see
          // the dribble target distance) and meets the defender sooner.
          ball.x = p.x + (dx / d) * min; ball.y = p.y + (dy / d) * min;
          ball.vx = (dx / d) * 190 + p.vx * 0.4; ball.vy = (dy / d) * 190 + p.vy * 0.4;
          dribbleBreakT = 0.45; lastTouch = p; dribbling = false; dribbleActive = false;
          return;
        }
        ball.x = p.x + (dx / d) * min; ball.y = p.y + (dy / d) * min;
        ball.vx += (dx / d) * 70 + p.vx * 0.3; ball.vy += (dy / d) * 70 + p.vy * 0.3;
      }
    });
    ball.vx *= Math.pow(0.55, dt); ball.vy *= Math.pow(0.55, dt);
    ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.02;
    if (ball.z > 0 || ball.vz !== 0) {
      ball.vz -= 640 * dt; ball.z += ball.vz * dt;
      if (ball.z <= 0) { ball.z = 0; ball.vz = Math.abs(ball.vz) > 90 ? -ball.vz * 0.35 : 0; }
    }
    // Trail on hard shots only - fades fast, never affects physics.
    if (Math.hypot(ball.vx, ball.vy) > 380) ballTrail.push({ x: ball.x, y: ball.y, t: 0 });
    ballTrail.forEach(function (pt) { pt.t += dt; });
    ballTrail = ballTrail.filter(function (pt) { return pt.t < 0.28; });
    if (ballTrail.length > 14) ballTrail.splice(0, ballTrail.length - 14);

    var gy0 = CY - GOAL_H / 2, gy1 = CY + GOAL_H / 2;
    var inMouth = ball.y > gy0 && ball.y < gy1;
    if (ball.x < PITCH.x - 6 && inMouth) { onGoal('blue'); return; }
    if (ball.x > PITCH.x + PITCH.w + 6 && inMouth) { onGoal('red'); return; }
    if (ball.x < PITCH.x + ball.r && !inMouth) { ball.x = PITCH.x + ball.r; ball.vx = Math.abs(ball.vx) * 0.55; }
    if (ball.x > PITCH.x + PITCH.w - ball.r && !inMouth) { ball.x = PITCH.x + PITCH.w - ball.r; ball.vx = -Math.abs(ball.vx) * 0.55; }
    if (ball.y < PITCH.y + ball.r) { ball.y = PITCH.y + ball.r; ball.vy = Math.abs(ball.vy) * 0.55; }
    if (ball.y > PITCH.y + PITCH.h - ball.r) { ball.y = PITCH.y + PITCH.h - ball.r; ball.vy = -Math.abs(ball.vy) * 0.55; }
    ball.x = Math.max(PITCH.x - GOAL_W, Math.min(PITCH.x + PITCH.w + GOAL_W, ball.x));
    syncHUD();
  }
  function onGoal(team) {
    score[team] += 1; syncHUD(); ball.z = 0; ball.vz = 0;
    bumpScoreEl(team === 'red' ? scoreRedEl : scoreBlueEl);
    state = 'goal'; goalTimer = 1.8; crowdExcite = 2.2; screenShake = 9;
    var gx = team === 'red' ? PITCH.x + PITCH.w - 10 : PITCH.x + 10;
    burst(gx, CY, ['#ffd23e', '#e5484d', '#3b82f6', '#f8fafc', '#22c55e']);
    // Scorer subtitle (from the Gemini version): name the scorer, or call it an own goal.
    var teamName = team === 'red' ? '红队' : '蓝队';
    var sub = teamName + ' 破门得分！';
    if (lastTouch && lastTouch.team === team) sub = teamName + ' ' + lastTouch.num + '号 精彩进球！';
    else if (lastTouch && lastTouch.team !== team) sub = teamName + ' 得分（乌龙球）！';
    showBanner('GOAL! ' + teamName + '进球！', sub);
    beep(523, 0.15); setTimeout(function () { beep(784, 0.2); }, 160);
  }

  // Aim line: dashed gold guide from the ball toward the cursor (projected).
  function drawAimLine() {
    if (!mouse.inside || state !== 'playing') return;
    var ctrl = players[controlledIdx];
    if (!ctrl || Math.hypot(ctrl.x - ball.x, ctrl.y - ball.y) > 42) return;
    var bp = project(ball.x, ball.y);
    var mp = project(mouse.x, mouse.y);
    var dx = mp.x - bp.x, dy = mp.y - bp.y, d = Math.hypot(dx, dy);
    if (d < 10) return;
    var len = Math.min(d, 110);
    var lift = (ball.z || 0) * bp.s * 0.9;
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(255,210,62,0.85)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(bp.x, bp.y - lift);
    ctx.lineTo(bp.x + (dx / d) * len, bp.y - lift + (dy / d) * len); ctx.stroke();
    ctx.restore();
  }

  // ---------- Perspective 3D (2.5D) rendering ----------
  // The simulation stays in flat 2D pitch coordinates (same physics, AI,
  // balance and corner fixes as the merged 2D version). Rendering maps
  // every ground point through a tilted-camera perspective projection:
  // the far touchline is higher and narrower, the near touchline lower
  // and wider, so the pitch reads as a 3D stadium seen from the stands.
  // Players are drawn upright (height above their ground point), sorted
  // by depth (far first), with ground shadows; the ball has real loft
  // (ball.z) whose shadow stays on the ground.
  function projScale(p) { return 0.58 + 0.62 * Math.pow(p, 1.1); }
  // Screen geometry for the 1600x900 canvas: far touchline at screen
  // y=232, near touchline at y=832, pitch centred on x=800 with a
  // 620px half-width at scale 1. The far stand (y 34-198) and far ad
  // boards (y 198-216) sit above the far line; the near ad band sits
  // just below the near line (y ~834-856).
  function project(lx, ly) {
    var p = Math.max(0, Math.min(1, (ly - PITCH.y) / PITCH.h));
    var s = projScale(p);
    return {
      x: 800 + ((lx - CX) / (PITCH.w / 2)) * 620 * s,
      y: 232 + 600 * Math.pow(p, 1.35),
      s: s, p: p
    };
  }
  function unproject(sx, sy) {
    var p = Math.pow(Math.max(0, Math.min(1, (sy - 232) / 600)), 1 / 1.35);
    var s = projScale(p);
    return { x: CX + ((sx - 800) / (620 * s)) * (PITCH.w / 2), y: PITCH.y + p * PITCH.h };
  }
  function quad(points) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (var i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
  }
  function strokePoly(points) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (var i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath(); ctx.stroke();
  }

  function drawGoal3D(gx, outward) {
    var gy0 = CY - GOAL_H / 2, gy1 = CY + GOAL_H / 2;
    var a = project(gx, gy0), b = project(gx, gy1);
    var ao = project(gx + outward, gy0 + 18), bo = project(gx + outward, gy1 - 18);
    var postH = 100; // taller to match the 1.75x players
    // Top net: crossbar back to the rear top edge, so the goal reads as
    // a box with real depth rather than a flat frame.
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    quad([{ x: a.x, y: a.y - postH * a.s }, { x: b.x, y: b.y - postH * b.s },
          { x: bo.x, y: bo.y - postH * bo.s }, { x: ao.x, y: ao.y - postH * ao.s }]); ctx.fill();
    // Rear net: vertical + horizontal mesh lines on the back plane.
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1;
    for (var rk = 0; rk <= 4; rk++) {
      var rt = rk / 4;
      ctx.beginPath();
      ctx.moveTo(ao.x + (bo.x - ao.x) * rt, ao.y - postH * ao.s + (bo.y - postH * bo.s - (ao.y - postH * ao.s)) * rt);
      ctx.lineTo(ao.x + (bo.x - ao.x) * rt, ao.y + (bo.y - ao.y) * rt);
      ctx.stroke();
    }
    [0.33, 0.66].forEach(function (ht) {
      ctx.beginPath();
      ctx.moveTo(ao.x, ao.y - postH * ao.s * ht);
      ctx.lineTo(bo.x, bo.y - postH * bo.s * ht);
      ctx.stroke();
    });
    // Side net: translucent quad from the goal line back to the net rear.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    quad([{ x: a.x, y: a.y - postH * a.s }, { x: ao.x, y: ao.y - postH * ao.s },
          { x: bo.x, y: bo.y }, { x: b.x, y: b.y }]); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    quad([{ x: a.x, y: a.y }, { x: ao.x, y: ao.y }, { x: bo.x, y: bo.y }, { x: b.x, y: b.y }]); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
    for (var k = 1; k < 4; k++) {
      var t = k / 4;
      ctx.beginPath();
      ctx.moveTo(a.x + (ao.x - a.x) * t, a.y - postH * a.s + (ao.y - postH * ao.s - (a.y - postH * a.s)) * t);
      ctx.lineTo(b.x + (bo.x - b.x) * t, b.y + (bo.y - b.y) * t);
      ctx.stroke();
    }
    // Frame: two posts + crossbar, bright white, height-scaled by depth.
    ctx.strokeStyle = '#ffffff'; ctx.lineCap = 'round';
    ctx.lineWidth = 4.5 * a.s;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(a.x, a.y - postH * a.s); ctx.stroke();
    ctx.lineWidth = 4.5 * b.s;
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x, b.y - postH * b.s); ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(a.x, a.y - postH * a.s); ctx.lineTo(b.x, b.y - postH * b.s); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(a.x, a.y - postH * a.s, 4 * a.s, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(b.x, b.y - postH * b.s, 4 * b.s, 0, 7); ctx.fill();
  }

  function drawPlayer3D(p) {
    function rr(x, y, w, h, r) {
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
    }
    var pr = project(p.x, p.y);
    var s = pr.s, u = s * 1.75, h = 98 * s; // PLAYER_SCALE 1.75: visual-only enlargement;
    // collision radius stays 16px, so dribbling/balance/corner logic is untouched.
    var cx = pr.x, gy = pr.y;
    var kit = p.role === 'GK' ? (p.team === 'red' ? '#f59e0b' : '#a855f7')
      : (p.team === 'red' ? '#e5484d' : '#3b82f6');
    var kitDark = p.role === 'GK' ? (p.team === 'red' ? '#b45309' : '#6b21a8')
      : (p.team === 'red' ? '#9f1d22' : '#1d4ed8');
    var shorts = p.role === 'GK' ? '#1f2937' : (p.team === 'red' ? '#7f1d1d' : '#1e3a8a');
    var sock = p.team === 'red' ? '#f8fafc' : '#dbeafe';
    // Ground shadow (stays on the grass even though the body stands up).
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(cx + 3 * u, gy + 2, 15 * u, 5 * u, 0, 0, 7); ctx.fill();
    // Controlled-player ring on the ground + tag above the head.
    if (p.controlled) {
      var pulse = 2 * Math.sin(elapsed * 5);
      ctx.strokeStyle = 'rgba(255,210,62,0.35)'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.ellipse(cx, gy + 2, (24 + pulse) * u, (8 + pulse * 0.4) * u, 0, 0, 7); ctx.stroke();
      ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(cx, gy + 2, 22 * u, 7 * u, 0, 0, 7); ctx.stroke();
      if (switchFlash > 0) {
        var fr = (22 + (0.7 - switchFlash) * 34) * u;
        ctx.strokeStyle = 'rgba(255,210,62,' + Math.max(0, switchFlash / 0.7).toFixed(2) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(cx, gy + 2, fr, fr * 0.32, 0, 0, 7); ctx.stroke();
      }
      var tag = 'YOU  你  ·  ' + p.num;
      ctx.font = 'bold 13px system-ui, sans-serif';
      var tw = ctx.measureText(tag).width + 14;
      var ty = gy - h - 20 * s;
      ctx.fillStyle = 'rgba(5,10,20,0.88)';
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(cx - tw / 2, ty, tw, 17, 8); ctx.fill(); }
      else ctx.fillRect(cx - tw / 2, ty, tw, 17);
      ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#ffd23e'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(tag, cx, ty + 8.5);
    }
    var bob = p.speed > 20 ? Math.sin(elapsed * 12 + p.num * 1.7) * 1.5 * u : 0;
    var phase = elapsed * 13 + p.num * 1.7;
    var swing = p.speed > 20 ? Math.sin(phase) * 6 * u : 0;
    var fx = p.fx || 1;
    var hipY = gy - 0.30 * h + bob, topY = gy - 0.68 * h + bob;
    // Legs: socks hip -> boots, swinging with the run; boots at ground level.
    var footL = { x: cx - 4 * u + fx * swing, y: gy };
    var footR = { x: cx + 4 * u - fx * swing, y: gy };
    ctx.lineCap = 'round';
    ctx.strokeStyle = sock; ctx.lineWidth = 4.5 * u;
    ctx.beginPath(); ctx.moveTo(cx - 4 * u, hipY); ctx.lineTo(footL.x, footL.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 4 * u, hipY); ctx.lineTo(footR.x, footR.y); ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.beginPath(); ctx.ellipse(footL.x + fx * 2 * u, footL.y - 1 * u, 4.5 * u, 3 * u, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(footR.x + fx * 2 * u, footR.y - 1 * u, 4.5 * u, 3 * u, 0, 0, 7); ctx.fill();
    // Arms swinging opposite to the legs.
    var armSwing = p.speed > 20 ? -swing * 0.5 : 0;
    ctx.strokeStyle = kitDark; ctx.lineWidth = 4 * u;
    ctx.beginPath(); ctx.moveTo(cx - 11 * u, topY + 6 * u); ctx.lineTo(cx - 15 * u + fx * armSwing, hipY - 2 * u); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 11 * u, topY + 6 * u); ctx.lineTo(cx + 15 * u - fx * armSwing, hipY - 2 * u); ctx.stroke();
    // Shorts.
    ctx.fillStyle = shorts;
    rr(cx - 9 * u, hipY - 2 * u, 18 * u, 8 * u, 3 * u); ctx.fill();
    // Torso: shaded kit, white trim, chest stripe, big readable number.
    var kg = ctx.createLinearGradient(cx - 11 * u, topY, cx + 11 * u, hipY);
    kg.addColorStop(0, '#ffffff'); kg.addColorStop(0.22, kit); kg.addColorStop(1, kitDark);
    ctx.fillStyle = kg;
    rr(cx - 11 * u, topY, 22 * u, hipY - topY, 6 * u); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.5;
    rr(cx - 11 * u, topY, 22 * u, hipY - topY, 6 * u); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2.5 * u;
    ctx.beginPath(); ctx.moveTo(cx - 9 * u, topY + 8 * u); ctx.lineTo(cx + 9 * u, topY + 8 * u); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold ' + Math.max(12, Math.round(12 * u)) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), cx, topY + (hipY - topY) * 0.55);
    // Head: skin tone, offset toward facing, dark hair cap.
    var hx = cx + fx * 3 * u, hy = gy - 0.78 * h + bob;
    ctx.fillStyle = p.skin; ctx.beginPath(); ctx.arc(hx, hy, 7.5 * u, 0, 7); ctx.fill();
    ctx.fillStyle = '#1f2937'; ctx.beginPath(); ctx.arc(hx, hy - 2.5 * u, 7.5 * u, Math.PI, 0); ctx.fill();
    ctx.fillStyle = p.skin; ctx.beginPath(); ctx.arc(hx, hy + 1 * u, 7.2 * u, 0, Math.PI); ctx.fill();
    if (p.role === 'GK') {
      ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText('GK', cx, gy - h - 12 * s);
    }
    ctx.textBaseline = 'alphabetic';
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (screenShake > 0.2) ctx.translate((Math.random() - 0.5) * screenShake, (Math.random() - 0.5) * screenShake);
    // --- Night sky + far stand (behind the far touchline) ---
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#02060f'); sky.addColorStop(0.22, '#0a1e38'); sky.addColorStop(1, '#071826');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // Floodlight towers in the top corners: 2x3 lamp head + glow.
    // (Masts and light beams are drawn after the stand / over the pitch
    // below, so they are not buried under the stand and grass.)
    [[110, 34], [W - 110, 34]].forEach(function (L) {
      var g = ctx.createRadialGradient(L[0], L[1], 2, L[0], L[1], 210);
      g.addColorStop(0, 'rgba(255,244,200,0.9)'); g.addColorStop(0.25, 'rgba(255,244,200,0.25)');
      g.addColorStop(1, 'rgba(255,244,200,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(L[0], L[1], 210, 0, 7); ctx.fill();
      ctx.fillStyle = '#2b3a55';
      ctx.fillRect(L[0] - 26, L[1] - 12, 52, 24);
      for (var li = 0; li < 6; li++) {
        ctx.fillStyle = '#fff8d6';
        ctx.beginPath(); ctx.arc(L[0] - 17 + (li % 3) * 17, L[1] - 5 + Math.floor(li / 3) * 10, 4.5, 0, 7); ctx.fill();
      }
    });
    // Far stand: dark tiers with walkway strips between every two rows,
    // vertical aisles splitting it into sections, and a section letter
    // over each block. Then the crowd, back row first.
    ctx.fillStyle = '#0b1526'; ctx.fillRect(0, 34, W, 164);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(0, 88, W, 3); ctx.fillRect(0, 126, W, 3); ctx.fillRect(0, 164, W, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    for (var aisle = 0; aisle * 230 < W; aisle++) ctx.fillRect(aisle * 230, 34, 14, 164);
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'center';
    'ABCDEFG'.split('').forEach(function (letter, si) {
      ctx.fillText(letter, si * 230 + 122, 48);
    });
    // Individual spectators: head + hair, shoulders/torso, scarf for
    // some, raised arms for the wavers, a small flag for a few. A
    // travelling wave runs across the stand (phase follows x), and on a
    // goal the whole stand bounces (crowdExcite).
    crowd.forEach(function (c) {
      var wavePh = elapsed * 2.4 + c.x * 0.006;
      var wave = Math.sin(wavePh) * 2.5;
      var bounce = crowdExcite > 0 ? Math.abs(Math.sin(elapsed * 9 + c.ph)) * 6 * c.s : 0;
      var cy2 = c.y + wave - bounce, s = c.s;
      ctx.fillStyle = c.c;
      ctx.fillRect(c.x - 5 * s, cy2 - 2 * s, 10 * s, 9 * s); // torso / shoulders
      if (c.scarf) { ctx.fillStyle = c.scarfC; ctx.fillRect(c.x - 5 * s, cy2 + 1 * s, 10 * s, 2.5 * s); }
      ctx.fillStyle = c.skin;
      ctx.beginPath(); ctx.arc(c.x, cy2 - 6 * s, 3.6 * s, 0, 7); ctx.fill(); // head
      ctx.fillStyle = c.hair;
      ctx.beginPath(); ctx.arc(c.x, cy2 - 7 * s, 3.6 * s, Math.PI, 0); ctx.fill(); // hair cap
      var armsUp = c.waveArm && (Math.sin(wavePh) > 0.55 || crowdExcite > 0);
      if (armsUp) {
        ctx.strokeStyle = c.c; ctx.lineWidth = 1.8 * s; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(c.x - 4 * s, cy2); ctx.lineTo(c.x - 8 * s, cy2 - 9 * s); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(c.x + 4 * s, cy2); ctx.lineTo(c.x + 8 * s, cy2 - 9 * s); ctx.stroke();
      }
      if (c.flag) {
        var flap = Math.sin(elapsed * 6 + c.ph) * 1.5;
        ctx.strokeStyle = '#8a6d3b'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(c.x + 6 * s, cy2 - 2 * s); ctx.lineTo(c.x + 6 * s, cy2 - 14 * s); ctx.stroke();
        ctx.fillStyle = Math.floor(c.ph * 10) % 2 ? '#e5484d' : '#ffd23e';
        ctx.beginPath();
        ctx.moveTo(c.x + 6 * s, cy2 - 14 * s);
        ctx.lineTo(c.x + 14 * s + flap, cy2 - 11.5 * s);
        ctx.lineTo(c.x + 6 * s, cy2 - 9 * s);
        ctx.closePath(); ctx.fill();
      }
    });
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('NIGHT CUP  ·  MINI SOCCER STADIUM  ·  迷你足球场', W / 2, 30);
    // Floodlight masts, in front of the stand down to its base.
    ctx.strokeStyle = 'rgba(200,210,230,0.75)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(110, 44); ctx.lineTo(110, 198); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W - 110, 44); ctx.lineTo(W - 110, 198); ctx.stroke();
    // Far ad boards: a band of 8 varied boards just above the far touchline.
    for (var ai = 0; ai < 8; ai++) {
      var ad = ADS[ai % ADS.length];
      var bw = 196, bx = ai * 200 + 2;
      ctx.fillStyle = ad.bg; ctx.fillRect(bx, 198, bw, 18);
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(bx, 198, bw, 1);
      ctx.fillStyle = ad.fg; ctx.font = 'bold 10px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(ad.t, bx + bw / 2, 211);
    }
    // --- Pitch in perspective: grass trapezoid + mowing stripes ---
    var cFL = project(PITCH.x, PITCH.y), cFR = project(PITCH.x + PITCH.w, PITCH.y);
    var cNL = project(PITCH.x, PITCH.y + PITCH.h), cNR = project(PITCH.x + PITCH.w, PITCH.y + PITCH.h);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#2a8f47';
    quad([cFL, cFR, cNR, cNL]); ctx.fill();
    ctx.restore();
    for (var i = 0; i < 16; i++) {
      var x0 = PITCH.x + (i * PITCH.w) / 16, x1 = PITCH.x + ((i + 1) * PITCH.w) / 16;
      ctx.fillStyle = i % 2 ? '#2ea853' : '#268741';
      quad([project(x0, PITCH.y), project(x1, PITCH.y), project(x1, PITCH.y + PITCH.h), project(x0, PITCH.y + PITCH.h)]);
      ctx.fill();
    }
    speckles.forEach(function (sp) {
      var pp = project(sp.x, sp.y);
      ctx.fillStyle = sp.light ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
      ctx.beginPath(); ctx.arc(pp.x, pp.y, sp.r * pp.s, 0, 7); ctx.fill();
    });
    // Worn grass where play concentrates, and flecks along the lines.
    wearSpots.forEach(function (ws) {
      var wp = project(ws.x, ws.y);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.beginPath(); ctx.ellipse(wp.x, wp.y, ws.rx * wp.s, ws.ry * wp.s, 0, 0, 7); ctx.fill();
    });
    lineWear.forEach(function (lw) {
      var lp = project(lw.x, lw.y);
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.beginPath(); ctx.arc(lp.x, lp.y, lw.r * lp.s, 0, 7); ctx.fill();
    });
    // Floodlight pools on the grass + soft beams from the towers.
    [[0.28, 260], [0.72, 260]].forEach(function (pool) {
      var pc = project(PITCH.x + PITCH.w * pool[0], CY);
      ctx.fillStyle = 'rgba(255,250,210,0.05)';
      ctx.beginPath(); ctx.ellipse(pc.x, pc.y, pool[1] * pc.s, 175 * pc.s, 0, 0, 7); ctx.fill();
    });
    ctx.save(); ctx.globalAlpha = 0.045; ctx.fillStyle = '#fff8d6';
    ctx.beginPath(); ctx.moveTo(110, 34); ctx.lineTo(520, 832); ctx.lineTo(1080, 832); ctx.lineTo(W - 110, 34); ctx.closePath(); ctx.fill();
    ctx.restore();
    // Line work in perspective: boundary, halfway line, centre circle, boxes, corners.
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 3;
    strokePoly([cFL, cFR, cNR, cNL]);
    ctx.beginPath();
    var h0 = project(CX, PITCH.y), h1 = project(CX, PITCH.y + PITCH.h);
    ctx.moveTo(h0.x, h0.y); ctx.lineTo(h1.x, h1.y); ctx.stroke();
    var cc = project(CX, CY);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    for (var a = 0; a <= 48; a++) {
      var ang = (a / 48) * Math.PI * 2;
      var cp = project(CX + Math.cos(ang) * 92, CY + Math.sin(ang) * 92);
      if (a === 0) ctx.moveTo(cp.x, cp.y); else ctx.lineTo(cp.x, cp.y);
    }
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(cc.x, cc.y, 4 * cc.s, 0, 7); ctx.fill();
    // Penalty boxes (world rects -> projected quads).
    [[PITCH.x, 190], [PITCH.x + PITCH.w - 190, 190]].forEach(function (box) {
      var bx = box[0], bw = box[1];
      strokePoly([project(bx, CY - 165), project(bx + bw, CY - 165),
                  project(bx + bw, CY + 165), project(bx, CY + 165)]);
    });
    // Penalty arcs.
    [[PITCH.x + 190, 0], [PITCH.x + PITCH.w - 190, Math.PI]].forEach(function (arc) {
      ctx.beginPath();
      for (var k = 0; k <= 20; k++) {
        var aa = arc[1] - 0.9 + (k / 20) * 1.8;
        var ap = project(arc[0] + Math.cos(aa) * 89, CY + Math.sin(aa) * 89);
        if (k === 0) ctx.moveTo(ap.x, ap.y); else ctx.lineTo(ap.x, ap.y);
      }
      ctx.stroke();
    });
    // Corner arcs.
    [[PITCH.x, PITCH.y, 0], [PITCH.x + PITCH.w, PITCH.y, 1], [PITCH.x, PITCH.y + PITCH.h, 2], [PITCH.x + PITCH.w, PITCH.y + PITCH.h, 3]].forEach(function (cn) {
      var base = [0, Math.PI / 2, -Math.PI / 2, Math.PI][cn[2]];
      ctx.beginPath();
      for (var m = 0; m <= 10; m++) {
        var ca = base + (m / 10) * (Math.PI / 2);
        var cp2 = project(cn[0] + Math.cos(ca) * 23, cn[1] + Math.sin(ca) * 23);
        if (m === 0) ctx.moveTo(cp2.x, cp2.y); else ctx.lineTo(cp2.x, cp2.y);
      }
      ctx.stroke();
    });
    // Goals with depth (drawn after the lines, before the players).
    drawGoal3D(PITCH.x, -GOAL_W);
    drawGoal3D(PITCH.x + PITCH.w, GOAL_W);
    // Corner flags: little poles with waving pennants on all four corners.
    [[PITCH.x, PITCH.y, '#ffd23e'], [PITCH.x + PITCH.w, PITCH.y, '#e5484d'],
     [PITCH.x, PITCH.y + PITCH.h, '#e5484d'], [PITCH.x + PITCH.w, PITCH.y + PITCH.h, '#ffd23e']].forEach(function (cf) {
      var fp = project(cf[0], cf[1]);
      var fh = 30 * fp.s, flap = Math.sin(elapsed * 5 + cf[0]) * 2;
      ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(fp.x, fp.y); ctx.lineTo(fp.x, fp.y - fh); ctx.stroke();
      ctx.fillStyle = cf[2];
      ctx.beginPath();
      ctx.moveTo(fp.x, fp.y - fh);
      ctx.lineTo(fp.x + 13 * fp.s + flap, fp.y - fh + 4 * fp.s);
      ctx.lineTo(fp.x, fp.y - fh + 8 * fp.s);
      ctx.closePath(); ctx.fill();
    });
    if (state === 'goal') {
      var pulse = 0.20 + 0.12 * Math.sin(Date.now() / 90);
      ctx.fillStyle = 'rgba(255,210,62,' + pulse + ')';
      quad([cFL, cFR, cNR, cNL]); ctx.fill();
    }
    // Confetti (projected; lifts as it falls).
    particles.forEach(function (pt) {
      var pp = project(pt.x, pt.y);
      ctx.globalAlpha = Math.max(0, 1 - pt.t / pt.life);
      ctx.fillStyle = pt.c;
      ctx.fillRect(pp.x, pp.y - (1 - pt.t / pt.life) * 16 * pp.s, pt.r, pt.r);
    });
    ctx.globalAlpha = 1;
    // Players, far first (depth-sorted).
    var sorted = players.slice().sort(function (x, y) { return x.y - y.y; });
    sorted.forEach(function (p) { drawPlayer3D(p); });
    // Ball trail + ball, drawn AFTER the players: with the 1.75x player
    // sprites the ball would otherwise vanish behind the carrier when
    // dribbling away from the camera. Ball-on-top is the arcade trade-off
    // for readability; the ground shadow still anchors it to the grass.
    drawAimLine();
    ballTrail.forEach(function (pt) {
      var tp = project(pt.x, pt.y);
      ctx.globalAlpha = Math.max(0, 0.35 * (1 - pt.t / 0.28));
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(tp.x, tp.y, 8 * tp.s, 0, 7); ctx.fill();
    });
    ctx.globalAlpha = 1;
    var bp = project(ball.x, ball.y);
    var bz = (ball.z || 0) * bp.s * 0.9;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(bp.x + 4 * bp.s, bp.y + 3, 15 * bp.s, 6 * bp.s, 0, 0, 7); ctx.fill();
    var br = Math.max(8, ball.r * bp.s * 1.5); // drawn 1.5x so it reads against the bigger players
    var bg = ctx.createRadialGradient(bp.x - 3 * bp.s, bp.y - bz - 3 * bp.s, 1, bp.x, bp.y - bz, br + 1);
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.7, '#e8eef4'); bg.addColorStop(1, '#9fb0c0');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(bp.x, bp.y - bz, br, 0, 7); ctx.fill();
    ctx.fillStyle = '#111827';
    for (var s2 = 0; s2 < 3; s2++) {
      var a2 = ball.spin + s2 * 2.094;
      ctx.beginPath(); ctx.arc(bp.x + Math.cos(a2) * 6.5 * bp.s, bp.y - bz + Math.sin(a2) * 6.5 * bp.s, 3.2 * bp.s, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(bp.x, bp.y - bz, br, 0, 7); ctx.stroke();
    // Near ad boards: 5 varied segments along the near touchline
    // (foreground), each with its own slogan and colour.
    var nearAds = [ADS[2], ADS[6], ADS[0], ADS[7], ADS[4]];
    for (var ni = 0; ni < 5; ni++) {
      var t0 = ni / 5, t1 = (ni + 1) / 5;
      var nL0 = project(PITCH.x + PITCH.w * t0, PITCH.y + PITCH.h);
      var nR0 = project(PITCH.x + PITCH.w * t1, PITCH.y + PITCH.h);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      quad([{ x: nL0.x, y: nL0.y + 2 }, { x: nR0.x, y: nR0.y + 2 }, { x: nR0.x, y: nR0.y + 22 }, { x: nL0.x, y: nL0.y + 22 }]);
      ctx.fill();
      ctx.fillStyle = nearAds[ni].bg;
      quad([{ x: nL0.x, y: nL0.y + 3 }, { x: nR0.x, y: nR0.y + 3 }, { x: nR0.x, y: nR0.y + 21 }, { x: nL0.x, y: nL0.y + 21 }]);
      ctx.fill();
      ctx.fillStyle = nearAds[ni].fg; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(nearAds[ni].t, (nL0.x + nR0.x) / 2, nL0.y + 17);
    }
    // Vignette for depth.
    var vig = ctx.createRadialGradient(800, 470, 380, 800, 470, 950);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,0.30)');
    ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  window.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    keys[k] = true;
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) >= 0) e.preventDefault();
    if (k === ' ' && state === 'playing') shootControlled();
    // Menu start: Enter AND Space both start the match. Before this fix
    // only Enter worked and Space did nothing in 'ready', so a user
    // pressing the most obvious key saw nothing happen.
    if ((k === ' ' || k === 'enter') && state === 'ready') { e.preventDefault(); startMatch(); return; }
    if ((k === ' ' || k === 'enter') && state === 'over') { e.preventDefault(); resetMatch(); startMatch(); return; }
    if (k === 'x' && state === 'playing') passControlled();
    if ((k === 'tab' || k === 'q') && state === 'playing') { e.preventDefault(); switchPlayer(k === 'q' ? -1 : 1); }
    if (k === 'p' && (state === 'playing' || state === 'paused')) state = state === 'playing' ? 'paused' : 'playing';
    if (k === 'r') { resetMatch(); startMatch(); }
  });
  window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });
  // If the window loses focus (tab switch, clicking outside the widget
  // iframe), release every key so the player never keeps running on its own.
  window.addEventListener('blur', function () { for (var k in keys) keys[k] = false; });
  window.addEventListener('focusin', updateFocusHint);
  window.addEventListener('focusout', function () { setTimeout(updateFocusHint, 0); });
  // Click the pitch to start: in 'ready' the kickoff overlay covers the
  // canvas, so a pitch click otherwise did nothing at all.
  canvas.addEventListener('click', function (e) {
    try { canvas.focus({ preventScroll: true }); } catch (err) { canvas.focus(); }
    if (state === 'ready') { startMatch(); return; }
    if (state === 'playing') shootToward(e.clientX, e.clientY);
  });
  // Clicking the menu background (not a button) also starts the match, so
  // the game never depends on one single button being visible.
  kickoffEl.addEventListener('click', function (e) {
    if (state !== 'ready') return;
    if (e.target.closest('button')) return; // mode/difficulty buttons only select
    startMatch();
  });
  canvas.addEventListener('mousemove', function (e) {
    var rect = canvas.getBoundingClientRect();
    var sx = (e.clientX - rect.left) * (W / rect.width);
    var sy = (e.clientY - rect.top) * (H / rect.height);
    var w = unproject(sx, sy);
    mouse.x = w.x; mouse.y = w.y;
    mouse.inside = true;
  });
  canvas.addEventListener('mouseleave', function () { mouse.inside = false; });
  document.getElementById('start').addEventListener('click', startMatch);
  // Kickoff choices: difficulty + mode. Defaults: normal difficulty, standard match.
  function markChoice(group, value) {
    document.querySelectorAll('[data-' + group + ']').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-' + group) === value);
    });
  }
  document.querySelectorAll('[data-difficulty]').forEach(function (b) {
    b.addEventListener('click', function () { difficulty = b.getAttribute('data-difficulty'); markChoice('difficulty', difficulty); });
  });
  document.querySelectorAll('[data-mode]').forEach(function (b) {
    b.addEventListener('click', function () { mode = b.getAttribute('data-mode'); markChoice('mode', mode); resetMatch(); });
  });
  document.getElementById('restart').addEventListener('click', function () { resetMatch(); startMatch(); });
  document.getElementById('pause').addEventListener('click', function () {
    if (state === 'playing') state = 'paused'; else if (state === 'paused') state = 'playing';
  });
  document.getElementById('sound').addEventListener('click', function (e) {
    soundOn = !soundOn;
    e.currentTarget.textContent = soundOn ? '🔊 音效 Sound: ON' : '🔇 音效 Sound: OFF';
    e.currentTarget.setAttribute('aria-pressed', String(soundOn));
    if (soundOn) beep(660, 0.1);
  });

  // On-screen pad (mouse/touch fallback): hold a direction to move, tap
  // an action to shoot/pass/switch. Drives the same `keys` state as the
  // keyboard, so it works even when no keyboard events ever arrive
  // (phone, chat-widget iframe). Buttons never take keyboard focus:
  // pointerdown is cancelled and focus stays on the canvas.
  function bindPadButton(btn) {
    var key = btn.getAttribute('data-key');
    var act = btn.getAttribute('data-act');
    function press(e) {
      if (e) e.preventDefault();
      if (state === 'ready') { startMatch(); if (!key) return; /* direction: keep holding to move */ }
      if (state !== 'playing') return;
      if (key) keys[key] = true;
      if (act === 'shoot') shootControlled();
      else if (act === 'pass') passControlled();
      else if (act === 'switch') switchPlayer(1);
    }
    function release(e) { if (e) e.preventDefault(); if (key) keys[key] = false; }
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointerleave', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  document.querySelectorAll('.pad-btn').forEach(bindPadButton);

  // Screenshot presets (?scene=kickoff|goal|fulltime) — deterministic states for captures only.
  // Screenshots always use the default mode (2-min match, normal difficulty).
  var scene = new URLSearchParams(location.search).get('scene');
  mode = 'match'; difficulty = 'normal';
  resetMatch();
  if (scene === 'goal') {
    state = 'goal'; goalTimer = 10; score = { red: 1, blue: 0 }; timeLeft = 74; syncHUD();
    kickoffEl.classList.add('hidden');
    ball.x = PITCH.x + PITCH.w + 8; ball.y = CY - 10; ball.vx = 60; ball.vy = 0;
    var fw = players.filter(function (p) { return p.team === 'red' && p.role === 'FW'; })[0];
    if (fw) { fw.x = PITCH.x + PITCH.w - 175; fw.y = ball.y - 35; lastTouch = fw; }
    stats = { shotsRed: 4, shotsBlue: 2, possRed: 42, possBlue: 32 };
    crowdExcite = 2.2; burst(PITCH.x + PITCH.w - 10, CY, ['#ffd23e', '#e5484d', '#3b82f6', '#f8fafc']);
    bumpScoreEl(scoreRedEl);
    showBanner('GOAL! 红队进球！', '红队 5号 精彩进球！');
  } else if (scene === 'fulltime') {
    score = { red: 3, blue: 1 }; timeLeft = 0;
    stats = { shotsRed: 5, shotsBlue: 3, possRed: 66, possBlue: 54 };
    kickoffEl.classList.add('hidden');
    endMatch();
  } else if (scene === 'playing') {
    // Natural mid-match frame, no overlay: ball with the red FW near the blue box.
    state = 'playing'; timeLeft = 74; syncHUD(); kickoffEl.classList.add('hidden');
    ball.x = CX + 330; ball.y = CY - 35;
    var fw2 = players.filter(function (p) { return p.team === 'red' && p.role === 'FW'; })[0];
    if (fw2) { fw2.x = ball.x - 30; fw2.y = ball.y; }
  }

  var last = performance.now();
  function loop(now) {
    var dt = Math.min(0.033, (now - last) / 1000 || 0.016); last = now;
    if (state !== 'paused') update(dt);
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // Test/debug hooks (no network, no account): used by the local Playwright test only.
  window.SOCCER = {
    get state() { return state; }, get score() { return score; }, get timeLeft() { return timeLeft; },
    get stats() { return { shotsRed: stats.shotsRed, shotsBlue: stats.shotsBlue, possRed: stats.possRed, possBlue: stats.possBlue }; },
    get mode() { return mode; }, get difficulty() { return difficulty; }, get stamina() { return stamina; },
    setMode: function (m) { if (m === 'match' || m === 'challenge') { mode = m; resetMatch(); } },
    setDifficulty: function (d) { if (DIFF[d]) difficulty = d; },
    get ball() { return { x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy, z: ball.z, vz: ball.vz }; },
    get players() { return players.map(function (p) { return { team: p.team, num: p.num, role: p.role, x: p.x, y: p.y, controlled: p.controlled, fx: p.fx, fy: p.fy, speed: p.speed }; }); },
    get dribble() { return { carrierNum: dribbleInfo.carrierNum, dist: dribbleInfo.dist, targetDist: dribbleInfo.targetDist, speed: dribbleInfo.speed, sprinting: dribbleInfo.sprinting, turnRate: dribbleInfo.turnRate, mode: dribbleInfo.mode }; },
    get crowdCount() { return crowd.length; },
    get pitch() { return { x: PITCH.x, y: PITCH.y, w: PITCH.w, h: PITCH.h, cx: CX, cy: CY, goalH: GOAL_H, canvasW: W, canvasH: H }; },
    get controlled() { return players[controlledIdx] ? players[controlledIdx].num : null; },
    get controlledDetail() { var p = players[controlledIdx]; return p ? { team: p.team, num: p.num, role: p.role } : null; },
    get controlledLabel() { var el = document.getElementById('controlled-label'); return el ? el.textContent : null; },
    get debug() { return { repickTimer: repickTimer, switchFlash: switchFlash, cornerCampT: cornerCampT, passTarget: passTarget ? passTarget.num : null }; },
    start: startMatch, reset: resetMatch,
    setBall: function (x, y, vx, vy) { ball.x = x; ball.y = y; ball.vx = vx || 0; ball.vy = vy || 0; },
    setPlayer: function (team, num, x, y) {
      var p = players.filter(function (q) { return q.team === team && q.num === num; })[0];
      if (p) { p.x = x; p.y = y; p.vx = 0; p.vy = 0; }
    },
    setTime: function (s) { timeLeft = s; syncHUD(); }
  };
})();
