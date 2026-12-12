// Lantern Depths — main loop and rules.
// Walk the dark with WASD or click-to-walk; the map fills as you go.
// Three ember keys unbar the exit gate. Oil feeds the lantern, flares
// stun wardens, chalk marks the way back, and a warden's touch sends
// you to the stair minus a heart and fifteen seconds.

import { createRun, startDepth, say, markExplored, lanternRadius, DEPTHS } from './world.js';
import { isWall, findPath } from './maze.js';
import { draw, screenToTile, VIEW_W, VIEW_H, PANEL_X } from './render.js';
import { createInput } from './input.js';
import { unlockAudio, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.width = Math.round(VIEW_W * scale * (window.devicePixelRatio || 1));
  canvas.height = Math.round(VIEW_H * scale * (window.devicePixelRatio || 1));
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function toLogical(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left) / rect.width * VIEW_W,
    y: (clientY - rect.top) / rect.height * VIEW_H,
  };
}
const input = createInput(canvas, toLogical);

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 7);
const run = createRun(seed);
startDepth(run, 0);
run.screen = 'title';

function announce(text) { statusEl.textContent = text; }

// ---- movement with wall collision (circle vs wall tiles, axis split) ----
function moveActor(level, actor, dx, dy, radius) {
  const { maze } = level;
  function blocked(x, y) {
    const x0 = Math.floor(x - radius), x1 = Math.floor(x + radius);
    const y0 = Math.floor(y - radius), y1 = Math.floor(y + radius);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (!isWall(maze, tx, ty)) continue;
        const cx = Math.max(tx, Math.min(x, tx + 1));
        const cy = Math.max(ty, Math.min(y, ty + 1));
        if ((x - cx) ** 2 + (y - cy) ** 2 < radius * radius) return true;
      }
    }
    return false;
  }
  if (!blocked(actor.x + dx, actor.y)) actor.x += dx;
  if (!blocked(actor.x, actor.y + dy)) actor.y += dy;
}

function followPath(level, actor, path, index, speed, dt) {
  if (!path || index >= path.length) return index;
  const [tx, ty] = path[index];
  const gx = tx + 0.5, gy = ty + 0.5;
  const dx = gx - actor.x, dy = gy - actor.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.08) return index + 1;
  const step = Math.min(d, speed * dt);
  moveActor(level, actor, dx / d * step, dy / d * step, 0.3);
  return index;
}

function lineOfSight(level, ax, ay, bx, by) {
  const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 4);
  for (let i = 1; i < steps; i++) {
    const x = ax + (bx - ax) * i / steps;
    const y = ay + (by - ay) * i / steps;
    if (isWall(level.maze, Math.floor(x), Math.floor(y))) return false;
  }
  return true;
}

function dropChalk() {
  const { level } = run;
  const tx = Math.floor(level.player.x), ty = Math.floor(level.player.y);
  const idx = ty * level.maze.w + tx;
  if (level.chalk.has(idx)) { level.chalk.delete(idx); say(run, 'Chalk mark wiped away'); return; }
  if (level.chalkLeft <= 0) { say(run, 'No chalk left'); sfx.locked(); return; }
  level.chalk.add(idx);
  level.chalkLeft--;
  sfx.chalk();
}

function fireFlare() {
  const { level } = run;
  if (level.oil < 9) { say(run, 'Too little oil for a flare'); sfx.locked(); return; }
  level.oil -= 9;
  run.flareT = 2.6;
  markExplored(level, lanternRadius(level, 2.6));
  let stunned = 0;
  for (const w of level.wardens) {
    if (Math.hypot(w.x - level.player.x, w.y - level.player.y) < 6) { w.stun = 4; stunned++; }
  }
  say(run, stunned ? 'Flare! The warden reels, blinded' : 'Flare — the corridors flash into memory');
  sfx.flare();
}

function caught() {
  const { level } = run;
  level.hearts--;
  run.catches++;
  run.time += 15;
  run.flash = 1;
  run.shake = 1;
  sfx.caught();
  if (level.hearts <= 0) {
    run.screen = 'gameover';
    sfx.over();
    announce('Caught for the last time. Game over.');
    return;
  }
  level.player.x = level.start.x + 0.5;
  level.player.y = level.start.y + 0.5;
  level.walkPath = null;
  level.invuln = 2.5;
  say(run, 'Caught! Back to the stair — ' + level.hearts + (level.hearts === 1 ? ' heart' : ' hearts') + ' left, +15s');
  announce('Caught by a warden. Back at the stair.');
}

function reachExit() {
  const { level } = run;
  const timeBonus = Math.max(0, Math.round(level.oil)) * 2;
  const heartBonus = level.hearts * 150;
  run.score += 500 + timeBonus + heartBonus;
  if (run.depth >= DEPTHS.length - 1) {
    run.screen = 'victory';
    sfx.clear();
    announce('You escaped all three depths.');
  } else {
    run.screen = 'depth-clear';
    sfx.gate();
    announce(DEPTHS[run.depth].name + ' cleared.');
  }
}

function updateWardens(dt) {
  const { level } = run;
  const p = level.player;
  for (const w of level.wardens) {
    if (w.stun > 0) { w.stun -= dt; continue; }
    const d = Math.hypot(p.x - w.x, p.y - w.y);
    const sees = d < 4.6 && level.invuln <= 0 && lineOfSight(level, w.x, w.y, p.x, p.y);
    if (sees && w.state !== 'chase') { w.state = 'chase'; sfx.wardenNear(); }
    if (!sees && d > 6.5) w.state = 'patrol';

    if (w.state === 'chase') {
      const path = findPath(level.maze, Math.floor(w.x), Math.floor(w.y), Math.floor(p.x), Math.floor(p.y));
      if (path && path.length > 1) followPath(level, w, path, 1, w.speed * 1.18, dt);
      else moveActor(level, w, (p.x - w.x) / (d || 1) * w.speed * dt, (p.y - w.y) / (d || 1) * w.speed * dt, 0.3);
    } else {
      if (!w.path || w.pathI >= w.path.length) {
        const goal = w.home[w.target];
        w.path = findPath(level.maze, Math.floor(w.x), Math.floor(w.y), goal.x, goal.y);
        w.pathI = 1;
        w.target = 1 - w.target;
      }
      w.pathI = followPath(level, w, w.path, w.pathI, w.speed * 0.72, dt);
    }
    if (d < 0.55 && level.invuln <= 0) { caught(); return; }
  }
}

function update(dt) {
  const pressed = input.takePressed();
  const clicks = input.takeClicks();
  if (pressed.size || clicks.length) unlockAudio();

  if (run.screen !== 'play') {
    const confirm = pressed.has('enter') || pressed.has(' ') || clicks.some((c) => c.button === 0);
    if (confirm) {
      if (run.screen === 'title') { startDepth(run, 0); }
      else if (run.screen === 'depth-clear') { startDepth(run, run.depth + 1); }
      else { const fresh = createRun(seed + ((Math.random() * 1e6) | 0)); Object.assign(run, fresh); startDepth(run, 0); }
      announce(DEPTHS[run.depth].name + '. Find three ember keys.');
    }
    return;
  }

  const { level } = run;
  const p = level.player;
  run.time += dt;
  level.depthTime += dt;
  run.messageT = Math.max(0, run.messageT - dt);
  run.flash = Math.max(0, run.flash - dt * 1.6);
  run.shake = Math.max(0, run.shake - dt * 2.4);
  run.flareT = Math.max(0, run.flareT - dt);
  level.invuln = Math.max(0, level.invuln - dt);

  if (pressed.has(' ')) fireFlare();
  if (pressed.has('c')) dropChalk();

  for (const click of clicks) {
    if (click.button === 2) { dropChalk(); continue; }
    if (click.x >= PANEL_X) continue;
    const tile = screenToTile(level, click.x, click.y);
    if (isWall(level.maze, tile.x, tile.y)) continue;
    const path = findPath(level.maze, Math.floor(p.x), Math.floor(p.y), tile.x, tile.y);
    if (path && path.length > 1) {
      level.walkPath = path;
      level.walkI = 1;
      level.waypoint = tile;
    }
  }

  const axis = input.axis();
  const hurry = input.hurrying();
  const speed = hurry ? 5.1 : 3.7;
  if (axis.x || axis.y) {
    level.walkPath = null;
    level.waypoint = null;
    moveActor(level, p, axis.x * speed * dt, axis.y * speed * dt, 0.32);
    if (axis.x) p.face = axis.x > 0 ? 1 : -1;
    p.walk += dt * (hurry ? 1.5 : 1);
  } else if (level.walkPath) {
    const before = { x: p.x, y: p.y };
    level.walkI = followPath(level, p, level.walkPath, level.walkI, speed, dt);
    if (p.x !== before.x) p.face = p.x > before.x ? 1 : -1;
    p.walk += dt;
    if (level.walkI >= level.walkPath.length) { level.walkPath = null; level.waypoint = null; }
  }

  const tileIdx = Math.floor(p.y) * level.maze.w + Math.floor(p.x);
  if (tileIdx !== p.lastTile) {
    p.lastTile = tileIdx;
    run.steps++;
    level.depthSteps++;
    if (run.steps % 2 === 0) sfx.step();
  }
  markExplored(level, lanternRadius(level, run.flareT));

  // oil burns; hurrying burns it faster
  level.oil -= dt * (hurry && (axis.x || axis.y) ? 1.7 : 1);
  if (level.oil <= 0) {
    level.oil = 0;
    run.screen = 'gameover';
    sfx.over();
    announce('The lantern died. Game over.');
    return;
  }

  for (const k of level.keys) {
    if (!k.taken && Math.floor(p.x) === k.x && Math.floor(p.y) === k.y) {
      k.taken = true;
      level.keysHeld++;
      run.score += 200;
      sfx.key();
      say(run, level.keysHeld >= 3
        ? 'Third ember key — the exit gate is unbarred!'
        : 'Ember key ' + level.keysHeld + ' of 3 — the gate still holds');
      announce('Ember key ' + level.keysHeld + ' of 3.');
    }
  }
  for (const f of level.flasks) {
    if (!f.taken && Math.floor(p.x) === f.x && Math.floor(p.y) === f.y) {
      f.taken = true;
      level.oil = Math.min(level.oilMax, level.oil + 45);
      run.score += 50;
      sfx.oil();
      say(run, 'Oil flask — the lantern brightens');
    }
  }

  updateWardens(dt);
  if (run.screen !== 'play') return;

  if (Math.floor(p.x) === level.exit.x && Math.floor(p.y) === level.exit.y) {
    if (level.keysHeld >= 3) reachExit();
    else if (!level.lockedMsgT || run.time - level.lockedMsgT > 3) {
      level.lockedMsgT = run.time;
      sfx.locked();
      say(run, 'Barred shut — ' + (3 - level.keysHeld) + ' ember key' + (3 - level.keysHeld === 1 ? '' : 's') + ' still missing');
    }
  }
}

// ---- staged screenshots: real game state, posed for the camera ----
function stageShot(name) {
  startDepth(run, name === 'deep' || name === 'cover' ? 1 : 0);
  const { level } = run;
  const path = findPath(level.maze, level.start.x, level.start.y, level.exit.x, level.exit.y);
  const along = (frac) => path[Math.min(path.length - 1, Math.floor(path.length * frac))];
  const exploreAlong = (frac, radius) => {
    const n = Math.floor(path.length * frac);
    for (let i = 0; i <= n; i += 2) {
      level.player.x = path[i][0] + 0.5;
      level.player.y = path[i][1] + 0.5;
      markExplored(level, radius);
    }
  };
  if (name === 'title') {
    exploreAlong(0.55, 3.6);
    const [tx, ty] = along(0.4);
    level.player.x = tx + 0.5; level.player.y = ty + 0.5;
    run.screen = 'title';
  } else if (name === 'cover') {
    exploreAlong(0.58, 4.6);
    const [tx, ty] = along(0.5);
    level.player.x = tx + 0.5; level.player.y = ty + 0.5;
    level.keys[0].taken = true; level.keysHeld = 1;
    run.time = 168; run.steps = 264; run.score = 750;
    level.oil = level.oilMax * 0.72;
    say(run, 'Ember key 1 of 3 — the gate still holds');
    run.messageT = 3;
  } else if (name === 'deep') {
    exploreAlong(0.8, 4.0);
    const [tx, ty] = along(0.74);
    level.player.x = tx + 0.5; level.player.y = ty + 0.5;
    level.keys[0].taken = true; level.keys[1].taken = true; level.keysHeld = 2;
    run.time = 236; run.steps = 342; run.score = 1150; run.catches = 1;
    level.hearts = 2;
    level.oil = level.oilMax * 0.46;
    run.flareT = 1.8;
    markExplored(level, lanternRadius(level, run.flareT));
    // a warden caught in the flare light, close enough to read
    const w = level.wardens[0];
    const [wx, wy] = along(0.82);
    w.x = wx + 0.5; w.y = wy + 0.5; w.stun = 3;
    say(run, 'Flare! The warden reels, blinded');
    run.messageT = 3;
  } else if (name === 'win') {
    exploreAlong(1, 4.2);
    level.player.x = level.exit.x + 0.5;
    level.player.y = level.exit.y + 0.5;
    level.keys.forEach((k) => { k.taken = true; });
    level.keysHeld = 3;
    run.depth = 2;
    run.time = 402; run.steps = 587; run.score = 2840; run.catches = 2;
    level.oil = level.oilMax * 0.38;
    run.screen = 'victory';
  }
  markExplored(level, lanternRadius(level, run.flareT));
}
if (shot) stageShot(shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) update(dt);
  ctx.setTransform(canvas.width / VIEW_W, 0, 0, canvas.height / VIEW_H, 0, 0);
  draw(ctx, run, now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
