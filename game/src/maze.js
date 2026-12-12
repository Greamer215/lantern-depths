// Maze generation and grid queries for Lantern Depths.
// A maze is a tile grid: odd coordinates are rooms, even coordinates are
// walls or carved doorways. Tiles are 1 = wall, 0 = floor.

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Recursive-backtracker maze over cols x rows rooms, then braid: knock out
// a share of remaining walls so loops exist and a wrong turn is a choice,
// not a sentence.
export function generateMaze(cols, rows, rng, braid = 0.16) {
  const w = cols * 2 + 1;
  const h = rows * 2 + 1;
  const tiles = new Uint8Array(w * h).fill(1);
  const seen = new Uint8Array(cols * rows);
  const stack = [[0, 0]];
  seen[0] = 1;
  tiles[1 * w + 1] = 0;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!seen[ny * cols + nx]) options.push([nx, ny, dx, dy]);
    }
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, dx, dy] = options[(rng() * options.length) | 0];
    tiles[(cy * 2 + 1 + dy) * w + (cx * 2 + 1 + dx)] = 0; // doorway
    tiles[(ny * 2 + 1) * w + (nx * 2 + 1)] = 0;           // room
    seen[ny * cols + nx] = 1;
    stack.push([nx, ny]);
  }
  // Braid loops.
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (tiles[y * w + x] !== 1) continue;
      const horiz = tiles[y * w + x - 1] === 0 && tiles[y * w + x + 1] === 0;
      const vert = tiles[(y - 1) * w + x] === 0 && tiles[(y + 1) * w + x] === 0;
      if ((horiz || vert) && rng() < braid) tiles[y * w + x] = 0;
    }
  }
  return { tiles, w, h, cols, rows };
}

export function isWall(maze, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= maze.w || ty >= maze.h) return true;
  return maze.tiles[ty * maze.w + tx] === 1;
}

// Breadth-first distances over floor tiles from (sx, sy); -1 = unreachable.
export function bfsDistances(maze, sx, sy) {
  const dist = new Int32Array(maze.w * maze.h).fill(-1);
  const queue = [sy * maze.w + sx];
  dist[sy * maze.w + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % maze.w, cy = (cur / maze.w) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (isWall(maze, nx, ny)) continue;
      const ni = ny * maze.w + nx;
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[cur] + 1;
      queue.push(ni);
    }
  }
  return dist;
}

// Shortest tile path from A to B (inclusive), or null.
export function findPath(maze, sx, sy, gx, gy) {
  if (isWall(maze, gx, gy)) return null;
  const prev = new Int32Array(maze.w * maze.h).fill(-2);
  const queue = [sy * maze.w + sx];
  prev[sy * maze.w + sx] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur === gy * maze.w + gx) break;
    const cx = cur % maze.w, cy = (cur / maze.w) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (isWall(maze, nx, ny)) continue;
      const ni = ny * maze.w + nx;
      if (prev[ni] !== -2) continue;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  let cur = gy * maze.w + gx;
  if (prev[cur] === -2) return null;
  const path = [];
  while (cur !== -1) {
    path.push([cur % maze.w, (cur / maze.w) | 0]);
    cur = prev[cur];
  }
  return path.reverse();
}

// Floor tiles with exactly one floor neighbour: dead ends worth hiding
// keys and oil in.
export function deadEnds(maze) {
  const out = [];
  for (let y = 1; y < maze.h - 1; y += 2) {
    for (let x = 1; x < maze.w - 1; x += 2) {
      let open = 0;
      for (const [dx, dy] of DIRS) if (!isWall(maze, x + dx, y + dy)) open++;
      if (open === 1) out.push([x, y]);
    }
  }
  return out;
}

// Pick spread-out far tiles: sort candidates by distance from start,
// then greedily keep ones far from everything already picked.
export function pickFarTiles(candidates, dist, maze, count, minGap) {
  const scored = candidates
    .map(([x, y]) => ({ x, y, d: dist[y * maze.w + x] }))
    .filter((c) => c.d > 6)
    .sort((a, b) => b.d - a.d);
  const picked = [];
  for (const c of scored) {
    if (picked.length >= count) break;
    if (picked.every((p) => Math.abs(p.x - c.x) + Math.abs(p.y - c.y) >= minGap)) {
      picked.push(c);
    }
  }
  for (const c of scored) { // top up if the gap rule starved us
    if (picked.length >= count) break;
    if (!picked.includes(c)) picked.push(c);
  }
  return picked;
}
