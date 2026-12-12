// World state for Lantern Depths: three depths of growing maze, ember
// keys that unlock the exit gate, oil that feeds the lantern, and wardens
// who patrol the corridors and send you back to the stair when they catch
// you. Pure state and rules; drawing lives in render.js.

import { makeRng, generateMaze, bfsDistances, deadEnds, pickFarTiles } from './maze.js';

export const DEPTHS = [
  { name: 'Depth I — The Sunken Stair', cols: 13, rows: 9, wardens: 1, oil: 150, braid: 0.18 },
  { name: 'Depth II — The Flooded Vaults', cols: 17, rows: 11, wardens: 2, oil: 175, braid: 0.15 },
  { name: 'Depth III — The Ember Heart', cols: 21, rows: 13, wardens: 3, oil: 200, braid: 0.12 },
];

export function createRun(seed) {
  return {
    seed,
    screen: 'title', // title | play | depth-clear | victory | gameover
    depth: 0,
    time: 0,          // seconds this run
    steps: 0,         // tiles entered this run
    catches: 0,
    score: 0,
    level: null,
    message: '',
    messageT: 0,
    flash: 0,         // red vignette after a catch
    flareT: 0,        // seconds of flare light left
    shake: 0,
  };
}

export function startDepth(run, depthIndex) {
  const cfg = DEPTHS[depthIndex];
  const rng = makeRng(run.seed * 7919 + depthIndex * 104729 + 13);
  const maze = generateMaze(cfg.cols, cfg.rows, rng, cfg.braid);
  const start = { x: 1, y: 1 };
  const dist = bfsDistances(maze, start.x, start.y);

  // Exit: the farthest room from the stair.
  let exit = { x: maze.w - 2, y: maze.h - 2 };
  let best = -1;
  for (let y = 1; y < maze.h; y += 2) {
    for (let x = 1; x < maze.w; x += 2) {
      const d = dist[y * maze.w + x];
      if (d > best) { best = d; exit = { x, y }; }
    }
  }

  const ends = deadEnds(maze).filter(([x, y]) => !(x === exit.x && y === exit.y));
  const keyTiles = pickFarTiles(ends, dist, maze, 3, 8);
  const used = new Set(keyTiles.map((k) => k.y * maze.w + k.x));
  const oilTiles = pickFarTiles(
    ends.filter(([x, y]) => !used.has(y * maze.w + x)), dist, maze, 4, 6);

  const wardens = [];
  const patrolTiles = pickFarTiles(ends, dist, maze, cfg.wardens * 2, 10);
  for (let i = 0; i < cfg.wardens; i++) {
    const a = patrolTiles[i * 2] || { x: maze.w - 2, y: 1 };
    const b = patrolTiles[i * 2 + 1] || { x: 1, y: maze.h - 2 };
    wardens.push({
      x: a.x + 0.5, y: a.y + 0.5,
      home: [a, b], target: 1, path: null, pathI: 0,
      state: 'patrol', stun: 0, speed: 2.05 + depthIndex * 0.25, phase: rng() * 6.28,
    });
  }

  run.depth = depthIndex;
  run.level = {
    cfg, maze, start, exit,
    player: { x: start.x + 0.5, y: start.y + 0.5, vx: 0, vy: 0, face: 1, walk: 0, lastTile: start.y * maze.w + start.x },
    keys: keyTiles.map((k) => ({ x: k.x, y: k.y, taken: false })),
    keysHeld: 0,
    flasks: oilTiles.map((k) => ({ x: k.x, y: k.y, taken: false })),
    wardens,
    oil: cfg.oil, oilMax: cfg.oil,
    hearts: 3,
    explored: new Uint8Array(maze.w * maze.h),
    chalk: new Set(),
    chalkLeft: 14,
    waypoint: null,
    walkPath: null, walkI: 0,
    depthTime: 0,
    depthSteps: 0,
    invuln: 0,
  };
  markExplored(run.level, 3.4);
  run.screen = 'play';
  say(run, cfg.name + ' — find 3 ember keys');
  return run.level;
}

export function say(run, text) {
  run.message = text;
  run.messageT = 3.6;
}

// Reveal tiles within lantern radius of the player (the map fills as you go).
export function markExplored(level, radius) {
  const { maze, player, explored } = level;
  const px = Math.floor(player.x), py = Math.floor(player.y);
  const r = Math.ceil(radius);
  for (let y = py - r; y <= py + r; y++) {
    for (let x = px - r; x <= px + r; x++) {
      if (x < 0 || y < 0 || x >= maze.w || y >= maze.h) continue;
      const dx = x + 0.5 - player.x, dy = y + 0.5 - player.y;
      if (dx * dx + dy * dy <= radius * radius) explored[y * maze.w + x] = 1;
    }
  }
}

export function lanternRadius(level, flareT) {
  const frac = Math.max(0, level.oil / level.oilMax);
  return 2.6 + 2.3 * Math.min(1, frac * 1.6) + (flareT > 0 ? 3.2 : 0);
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
