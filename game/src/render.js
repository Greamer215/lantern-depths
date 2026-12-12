// Rendering for Lantern Depths: stone corridors lit by a warm lantern,
// darkness that remembers where you have been, and a side panel whose map
// fills in as you explore. Everything is drawn with canvas paths.

import { isWall } from './maze.js';
import { lanternRadius, formatTime, DEPTHS } from './world.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const PANEL_X = 948;
const TILE = 54;

const INK = '#e8e2d4';
const DIM = '#9aa3b2';
const AMBER = '#ffb347';
const EMBER = '#ff7a33';
const TEAL = '#39d6c0';

function hash2(x, y) {
  let n = (x * 374761393 + y * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function cameraFor(level) {
  const { maze, player } = level;
  const viewTilesX = PANEL_X / TILE;
  const viewTilesY = VIEW_H / TILE;
  let camX = player.x - viewTilesX / 2;
  let camY = player.y - viewTilesY / 2;
  camX = Math.max(-0.6, Math.min(maze.w - viewTilesX + 0.6, camX));
  camY = Math.max(-0.6, Math.min(maze.h - viewTilesY + 0.6, camY));
  if (maze.w < viewTilesX) camX = (maze.w - viewTilesX) / 2;
  if (maze.h < viewTilesY) camY = (maze.h - viewTilesY) / 2;
  return { camX, camY };
}

export function screenToTile(level, sx, sy) {
  const { camX, camY } = cameraFor(level);
  return { x: Math.floor(sx / TILE + camX), y: Math.floor(sy / TILE + camY) };
}

function drawTiles(ctx, run, cam) {
  const { level } = run;
  const { maze, explored } = level;
  const x0 = Math.max(0, Math.floor(cam.camX) - 1);
  const y0 = Math.max(0, Math.floor(cam.camY) - 1);
  const x1 = Math.min(maze.w - 1, Math.ceil(cam.camX + PANEL_X / TILE) + 1);
  const y1 = Math.min(maze.h - 1, Math.ceil(cam.camY + VIEW_H / TILE) + 1);
  const radius = lanternRadius(level, run.flareT);
  const p = level.player;

  ctx.fillStyle = '#070a10';
  ctx.fillRect(0, 0, PANEL_X, VIEW_H);

  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const sx = (tx - cam.camX) * TILE;
      const sy = (ty - cam.camY) * TILE;
      const seen = explored[ty * maze.w + tx] === 1;
      const d = Math.hypot(tx + 0.5 - p.x, ty + 0.5 - p.y);
      const lit = Math.max(0, 1 - d / (radius + 1.6));
      if (!seen && lit <= 0) {
        // Unexplored: a whisper of the wall grid, nothing more.
        if (isWall(maze, tx, ty)) {
          ctx.fillStyle = 'rgba(52,76,92,0.34)';
          ctx.fillRect(sx + 3, sy + 3, TILE - 6, TILE - 6);
        }
        continue;
      }
      const base = 0.52 + 0.48 * lit; // remembered tiles stay dim
      if (isWall(maze, tx, ty)) {
        const v = hash2(tx, ty) * 14;
        ctx.fillStyle = `rgb(${(38 + v) * base + 8},${(62 + v) * base + 10},${(70 + v) * base + 12})`;
        ctx.fillRect(sx, sy, TILE, TILE);
        // Lit top face + mortar lines read as cut stone.
        ctx.fillStyle = `rgba(150,190,190,${0.20 * base})`;
        ctx.fillRect(sx + 2, sy + 2, TILE - 4, 7);
        ctx.strokeStyle = `rgba(8,12,16,${0.55 * base})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(sx + 1, sy + 1, TILE - 2, TILE - 2);
        ctx.beginPath();
        const off = hash2(tx * 3, ty) > 0.5 ? TILE / 2 : TILE / 3;
        ctx.moveTo(sx + 4, sy + off);
        ctx.lineTo(sx + TILE - 4, sy + off);
        ctx.moveTo(sx + off, sy + 10);
        ctx.lineTo(sx + off, sy + off);
        ctx.stroke();
      } else {
        const checker = (tx + ty) % 2 === 0;
        const v = hash2(tx, ty * 7) * 10;
        ctx.fillStyle = checker
          ? `rgb(${(52 + v) * base + 10},${(50 + v) * base + 9},${(44 + v) * base + 8})`
          : `rgb(${(44 + v) * base + 9},${(43 + v) * base + 8},${(38 + v) * base + 7})`;
        ctx.fillRect(sx, sy, TILE, TILE);
        ctx.strokeStyle = `rgba(10,10,12,${0.35 * base})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(sx + 0.5, sy + 0.5, TILE - 1, TILE - 1);
        if (hash2(tx * 11, ty * 5) > 0.86) { // a crack in the flagstone
          ctx.strokeStyle = `rgba(16,14,10,${0.5 * base})`;
          ctx.beginPath();
          ctx.moveTo(sx + 8, sy + TILE - 10);
          ctx.lineTo(sx + TILE / 2, sy + TILE / 2);
          ctx.lineTo(sx + TILE - 9, sy + 12);
          ctx.stroke();
        }
      }
    }
  }
}

function drawExitGate(ctx, run, cam, t) {
  const { level } = run;
  const { exit, explored, maze, keysHeld } = level;
  if (!explored[exit.y * maze.w + exit.x] && run.screen === 'play') return;
  const sx = (exit.x - cam.camX) * TILE;
  const sy = (exit.y - cam.camY) * TILE;
  const open = keysHeld >= 3;
  const glow = ctx.createRadialGradient(sx + TILE / 2, sy + TILE / 2, 2, sx + TILE / 2, sy + TILE / 2, TILE * 1.7);
  glow.addColorStop(0, open ? 'rgba(57,214,192,0.55)' : 'rgba(255,122,51,0.40)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sx - TILE * 1.2, sy - TILE * 1.2, TILE * 3.4, TILE * 3.4);
  // Stone arch with a barred, glowing door.
  ctx.fillStyle = '#5d7a7d';
  ctx.fillRect(sx + 3, sy + 2, 7, TILE - 2);
  ctx.fillRect(sx + TILE - 10, sy + 2, 7, TILE - 2);
  ctx.beginPath();
  ctx.arc(sx + TILE / 2, sy + 12, TILE / 2 - 3, Math.PI, 0);
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#6d8c8f';
  ctx.stroke();
  const pulse = 0.75 + 0.25 * Math.sin(t * 3);
  ctx.fillStyle = open ? `rgba(57,214,192,${0.85 * pulse})` : `rgba(255,150,60,${0.55 * pulse})`;
  ctx.beginPath();
  ctx.moveTo(sx + 10, sy + TILE);
  ctx.lineTo(sx + 10, sy + 14);
  ctx.arc(sx + TILE / 2, sy + 14, TILE / 2 - 10, Math.PI, 0);
  ctx.lineTo(sx + TILE - 10, sy + TILE);
  ctx.closePath();
  ctx.fill();
  if (!open) {
    ctx.strokeStyle = 'rgba(20,16,10,0.85)';
    ctx.lineWidth = 3;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(sx + TILE / 2 + i * 9, sy + 8);
      ctx.lineTo(sx + TILE / 2 + i * 9, sy + TILE);
      ctx.stroke();
    }
  }
  ctx.fillStyle = open ? TEAL : AMBER;
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(open ? 'EXIT OPEN' : 'EXIT · ' + keysHeld + '/3 KEYS', sx + TILE / 2, sy - 6);
}

function drawKey(ctx, x, y, t, scale = 1) {
  const bob = Math.sin(t * 2.6 + x) * 2.5;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(scale, scale);
  ctx.rotate(-0.6);
  ctx.shadowColor = EMBER;
  ctx.shadowBlur = 14;
  ctx.strokeStyle = '#ffc46b';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(-6, 0, 5.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-1, 0);
  ctx.lineTo(13, 0);
  ctx.moveTo(9, 0);
  ctx.lineTo(9, 6);
  ctx.moveTo(13, 0);
  ctx.lineTo(13, 7);
  ctx.stroke();
  ctx.fillStyle = EMBER;
  ctx.beginPath();
  ctx.arc(-6, 0, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFlask(ctx, x, y, t) {
  const bob = Math.sin(t * 2.2 + y) * 2;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.shadowColor = AMBER;
  ctx.shadowBlur = 10;
  ctx.fillStyle = '#8a5a24';
  rr(ctx, -6, -4, 12, 15, 4);
  ctx.fill();
  ctx.fillStyle = AMBER;
  rr(ctx, -4.5, 1, 9, 8.5, 3);
  ctx.fill();
  ctx.fillStyle = '#d9c9a3';
  ctx.fillRect(-3, -9, 6, 6);
  ctx.restore();
}

function drawExplorer(ctx, run, cam, t) {
  const p = run.level.player;
  const sx = (p.x - cam.camX) * TILE;
  const sy = (p.y - cam.camY) * TILE;
  const bob = Math.abs(Math.sin(p.walk * 9)) * 2.2;
  ctx.save();
  ctx.translate(sx, sy - bob);
  ctx.scale(1.3, 1.3);
  if (run.level.invuln > 0 && Math.floor(t * 10) % 2 === 0) ctx.globalAlpha = 0.45;
  // cloak
  ctx.fillStyle = '#31556e';
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.quadraticCurveTo(11, -4, 9, 13);
  ctx.quadraticCurveTo(0, 16, -9, 13);
  ctx.quadraticCurveTo(-11, -4, 0, -13);
  ctx.fill();
  ctx.fillStyle = '#3f6d8c';
  ctx.beginPath();
  ctx.arc(0, -9, 7.5, 0, Math.PI * 2);
  ctx.fill();
  // face in shadow, scarf
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath();
  ctx.arc(0, -7.5, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = EMBER;
  ctx.fillRect(-5, -3.5, 10, 3.4);
  // lantern arm
  const lx = p.face * 13, ly = 3 + Math.sin(p.walk * 9) * 1.6;
  ctx.strokeStyle = '#31556e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(p.face * 5, 1);
  ctx.lineTo(lx, ly - 4);
  ctx.stroke();
  ctx.shadowColor = AMBER;
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#ffd98a';
  rr(ctx, lx - 4.5, ly - 5, 9, 11, 2.5);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#5a3d16';
  ctx.lineWidth = 1.6;
  rr(ctx, lx - 4.5, ly - 5, 9, 11, 2.5);
  ctx.stroke();
  ctx.restore();
}

function drawWarden(ctx, w, cam, t) {
  const sx = (w.x - cam.camX) * TILE;
  const sy = (w.y - cam.camY) * TILE;
  const sway = Math.sin(t * 2 + w.phase) * 1.6;
  ctx.save();
  ctx.translate(sx + sway, sy);
  const chase = w.state === 'chase' && w.stun <= 0;
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, TILE * 1.15);
  glow.addColorStop(0, chase ? 'rgba(255,60,50,0.34)' : 'rgba(120,90,200,0.26)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-TILE * 1.15, -TILE * 1.15, TILE * 2.3, TILE * 2.3);
  ctx.fillStyle = '#241d33';
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.quadraticCurveTo(12, -6, 10, 15);
  ctx.quadraticCurveTo(0, 18, -10, 15);
  ctx.quadraticCurveTo(-12, -6, 0, -16);
  ctx.fill();
  ctx.fillStyle = '#171126';
  ctx.beginPath();
  ctx.arc(0, -10, 8, 0, Math.PI * 2);
  ctx.fill();
  // burning eyes; spirals when stunned by a flare
  ctx.fillStyle = w.stun > 0 ? '#cfc4ff' : '#ff5147';
  ctx.shadowColor = ctx.fillStyle;
  ctx.shadowBlur = 8;
  for (const ex of [-3.2, 3.2]) {
    ctx.beginPath();
    ctx.arc(ex, -10, w.stun > 0 ? 2.4 : 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  if (chase) {
    ctx.fillStyle = '#ff5147';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', 0, -24);
  }
  ctx.restore();
}

function drawPlayfield(ctx, run, t) {
  const { level } = run;
  const cam = cameraFor(level);
  if (run.shake > 0) {
    cam.camX += (Math.random() - 0.5) * run.shake * 0.14;
    cam.camY += (Math.random() - 0.5) * run.shake * 0.14;
  }
  drawTiles(ctx, run, cam);

  // chalk marks
  ctx.strokeStyle = 'rgba(240,238,230,0.9)';
  ctx.lineWidth = 2.6;
  for (const idx of level.chalk) {
    const tx = idx % level.maze.w, ty = (idx / level.maze.w) | 0;
    const sx = (tx - cam.camX) * TILE + TILE / 2;
    const sy = (ty - cam.camY) * TILE + TILE / 2;
    ctx.beginPath();
    ctx.moveTo(sx - 6, sy - 6); ctx.lineTo(sx + 6, sy + 6);
    ctx.moveTo(sx + 6, sy - 6); ctx.lineTo(sx - 6, sy + 6);
    ctx.stroke();
  }
  // waypoint flag
  if (level.waypoint) {
    const sx = (level.waypoint.x - cam.camX) * TILE + TILE / 2;
    const sy = (level.waypoint.y - cam.camY) * TILE + TILE / 2;
    ctx.strokeStyle = '#e8e2d4';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sx, sy + 8); ctx.lineTo(sx, sy - 12); ctx.stroke();
    ctx.fillStyle = TEAL;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 12); ctx.lineTo(sx + 13, sy - 8); ctx.lineTo(sx, sy - 4);
    ctx.closePath(); ctx.fill();
  }

  drawExitGate(ctx, run, cam, t);
  for (const k of level.keys) {
    if (k.taken || !level.explored[k.y * level.maze.w + k.x]) continue;
    drawKey(ctx, (k.x - cam.camX) * TILE + TILE / 2, (k.y - cam.camY) * TILE + TILE / 2, t);
  }
  for (const f of level.flasks) {
    if (f.taken || !level.explored[f.y * level.maze.w + f.x]) continue;
    drawFlask(ctx, (f.x - cam.camX) * TILE + TILE / 2, (f.y - cam.camY) * TILE + TILE / 2, t);
  }
  for (const w of level.wardens) {
    const d = Math.hypot(w.x - level.player.x, w.y - level.player.y);
    if (d < lanternRadius(level, run.flareT) + 1.4) drawWarden(ctx, w, cam, t);
  }
  drawExplorer(ctx, run, cam, t);

  // Lantern light: warm pool, then darkness closing in.
  const px = (level.player.x - cam.camX) * TILE;
  const py = (level.player.y - cam.camY) * TILE;
  const radius = lanternRadius(level, run.flareT) * TILE;
  const warm = ctx.createRadialGradient(px, py, 4, px, py, radius);
  warm.addColorStop(0, 'rgba(255,180,80,0.30)');
  warm.addColorStop(0.55, 'rgba(255,150,60,0.12)');
  warm.addColorStop(1, 'rgba(255,140,50,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, PANEL_X, VIEW_H);
  const dark = ctx.createRadialGradient(px, py, radius * 0.78, px, py, radius * 1.95);
  dark.addColorStop(0, 'rgba(3,5,10,0)');
  dark.addColorStop(1, 'rgba(3,5,10,0.76)');
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, PANEL_X, VIEW_H);
  if (run.flareT > 0) {
    ctx.fillStyle = `rgba(255,220,160,${Math.min(0.15, run.flareT * 0.12)})`;
    ctx.fillRect(0, 0, PANEL_X, VIEW_H);
  }
  if (run.flash > 0) {
    const g = ctx.createRadialGradient(px, py, 60, px, py, 620);
    g.addColorStop(0, 'rgba(200,30,20,0)');
    g.addColorStop(1, `rgba(200,30,20,${0.55 * run.flash})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, PANEL_X, VIEW_H);
  }
  // compass arrow toward the exit, at the lantern's edge
  const ex = level.exit.x + 0.5 - level.player.x;
  const ey = level.exit.y + 0.5 - level.player.y;
  const ang = Math.atan2(ey, ex);
  const ax = px + Math.cos(ang) * (radius * 0.82);
  const ay = py + Math.sin(ang) * (radius * 0.82);
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(ang);
  ctx.fillStyle = level.keysHeld >= 3 ? TEAL : 'rgba(255,179,71,0.92)';
  ctx.beginPath();
  ctx.moveTo(11, 0); ctx.lineTo(-7, -6); ctx.lineTo(-3, 0); ctx.lineTo(-7, 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawMinimap(ctx, run, x, y, w, h) {
  const { level } = run;
  const { maze, explored } = level;
  ctx.fillStyle = '#0d1119';
  rr(ctx, x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = '#2c3a4a';
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, h, 8); ctx.stroke();
  const cell = Math.min((w - 16) / maze.w, (h - 16) / maze.h);
  const ox = x + (w - cell * maze.w) / 2;
  const oy = y + (h - cell * maze.h) / 2;
  for (let ty = 0; ty < maze.h; ty++) {
    for (let tx = 0; tx < maze.w; tx++) {
      if (!explored[ty * maze.w + tx]) continue;
      ctx.fillStyle = isWall(maze, tx, ty) ? '#33505a' : '#c9b489';
      ctx.fillRect(ox + tx * cell, oy + ty * cell, Math.max(1, cell - 0.4), Math.max(1, cell - 0.4));
    }
  }
  for (const idx of level.chalk) {
    const tx = idx % maze.w, ty = (idx / maze.w) | 0;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox + tx * cell + cell * 0.3, oy + ty * cell + cell * 0.3, cell * 0.4, cell * 0.4);
  }
  for (const k of level.keys) {
    if (k.taken || !explored[k.y * maze.w + k.x]) continue;
    ctx.fillStyle = EMBER;
    ctx.beginPath();
    ctx.arc(ox + (k.x + 0.5) * cell, oy + (k.y + 0.5) * cell, Math.max(2.6, cell * 0.42), 0, Math.PI * 2);
    ctx.fill();
  }
  if (level.waypoint) {
    ctx.fillStyle = TEAL;
    ctx.beginPath();
    ctx.arc(ox + (level.waypoint.x + 0.5) * cell, oy + (level.waypoint.y + 0.5) * cell, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // exit: a gold diamond once seen, else a marker on the map's edge
  const exitSeen = explored[level.exit.y * maze.w + level.exit.x];
  let exx = ox + (level.exit.x + 0.5) * cell;
  let eyy = oy + (level.exit.y + 0.5) * cell;
  if (!exitSeen) {
    exx = Math.max(x + 10, Math.min(x + w - 10, exx));
    eyy = Math.max(y + 10, Math.min(y + h - 10, eyy));
  }
  ctx.save();
  ctx.translate(exx, eyy);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = level.keysHeld >= 3 ? TEAL : '#ffd166';
  ctx.shadowColor = ctx.fillStyle;
  ctx.shadowBlur = 7;
  ctx.fillRect(-4.4, -4.4, 8.8, 8.8);
  ctx.restore();
  // player
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = AMBER;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(ox + level.player.x * cell, oy + level.player.y * cell, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  return { ox, oy, cell };
}

function statRow(ctx, x, y, label, value, color = INK) {
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText(label, x, y);
  ctx.textAlign = 'right';
  ctx.fillStyle = color;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText(value, x + 284, y + 1);
}

function drawPanel(ctx, run, t) {
  const { level } = run;
  ctx.fillStyle = '#11161f';
  ctx.fillRect(PANEL_X, 0, VIEW_W - PANEL_X, VIEW_H);
  ctx.fillStyle = '#24303f';
  ctx.fillRect(PANEL_X, 0, 2, VIEW_H);
  const x = PANEL_X + 24;

  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 25px Georgia, serif';
  ctx.fillText('LANTERN DEPTHS', x, 42);
  ctx.fillStyle = DIM;
  ctx.font = 'italic 14px Georgia, serif';
  ctx.fillText(level.cfg.name, x, 64);

  drawMinimap(ctx, run, x, 78, 284, 238);
  ctx.fillStyle = DIM;
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('MAP — fills as you explore · ◆ exit · ● key', x, 332);

  let y = 366;
  statRow(ctx, x, y, 'TIME', formatTime(run.time)); y += 34;
  statRow(ctx, x, y, 'STEPS', String(run.steps)); y += 34;
  const dist = Math.round(Math.hypot(level.exit.x + 0.5 - level.player.x, level.exit.y + 0.5 - level.player.y));
  statRow(ctx, x, y, 'EXIT', dist + ' paces', level.keysHeld >= 3 ? TEAL : AMBER); y += 34;
  statRow(ctx, x, y, 'SCORE', String(run.score)); y += 40;

  // keys
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText('EMBER KEYS', x, y);
  for (let i = 0; i < 3; i++) {
    ctx.globalAlpha = i < level.keysHeld ? 1 : 0.22;
    drawKey(ctx, x + 150 + i * 46, y - 5, t, 0.95);
  }
  ctx.globalAlpha = 1;
  y += 30;
  // hearts
  ctx.fillStyle = DIM;
  ctx.fillText('HEARTS', x, y);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < level.hearts ? '#ff5147' : '#39424f';
    ctx.font = '19px Georgia, serif';
    ctx.fillText('♥', x + 138 + i * 30, y + 2);
  }
  y += 30;
  // oil bar
  ctx.fillStyle = DIM;
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText('LANTERN OIL', x, y);
  const frac = Math.max(0, level.oil / level.oilMax);
  ctx.fillStyle = '#232c38';
  rr(ctx, x, y + 8, 284, 13, 6); ctx.fill();
  const grad = ctx.createLinearGradient(x, 0, x + 284, 0);
  grad.addColorStop(0, EMBER);
  grad.addColorStop(1, AMBER);
  ctx.fillStyle = frac < 0.22 && Math.floor(t * 4) % 2 === 0 ? '#ff5147' : grad;
  if (frac > 0.01) { rr(ctx, x, y + 8, 284 * frac, 13, 6); ctx.fill(); }
  y += 52;
  ctx.fillStyle = DIM;
  ctx.font = '12.5px system-ui, sans-serif';
  const lines = [
    'WASD / arrows — walk      Click — walk there',
    'Space — flare (stuns wardens, burns oil)',
    'C / right-click — chalk mark (' + level.chalkLeft + ' left)',
    'Shift — hurry (oil burns faster)',
  ];
  for (const line of lines) { ctx.fillText(line, x, y); y += 19; }
}

function panelCard(ctx, title, subtitle) {
  ctx.fillStyle = 'rgba(5,7,12,0.72)';
  ctx.fillRect(0, 0, PANEL_X, VIEW_H);
  const w = 560, h = 430, x = (PANEL_X - w) / 2, y = (VIEW_H - h) / 2;
  ctx.fillStyle = 'rgba(17,22,31,0.96)';
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = '#8a6a35';
  ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 14); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(title, PANEL_X / 2, y + 78);
  ctx.fillStyle = DIM;
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillText(subtitle, PANEL_X / 2, y + 108);
  return { x, y, w, h };
}

function drawTitle(ctx, run, t) {
  const c = panelCard(ctx, 'LANTERN DEPTHS', 'three depths · three ember keys · one way out');
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = '16.5px Georgia, serif';
  const lines = [
    'Your lantern is the only map you get: corridors',
    'you walk are drawn in, the rest stays dark.',
    'Gather 3 ember keys to unbar the exit gate,',
    'keep the oil alive, and do not let a warden',
    'lay a hand on you — a catch costs a heart',
    'and fifteen seconds, back at the stair.',
  ];
  let y = c.y + 152;
  for (const line of lines) { ctx.fillText(line, PANEL_X / 2, y); y += 25; }
  drawKey(ctx, PANEL_X / 2 - 90, y + 22, t, 1.25);
  drawFlask(ctx, PANEL_X / 2, y + 22, t);
  ctx.fillStyle = TEAL;
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText('◆ EXIT', PANEL_X / 2 + 84, y + 27);
  const pulse = 0.65 + 0.35 * Math.sin(t * 3.4);
  ctx.fillStyle = `rgba(255,179,71,${pulse})`;
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText('Press ENTER or click to descend', PANEL_X / 2, c.y + c.h - 34);
}

function drawEndCard(ctx, run, t) {
  const won = run.screen === 'victory';
  const clear = run.screen === 'depth-clear';
  const title = won ? 'YOU REACH THE DAWN' : clear ? 'DEPTH CLEARED' : 'THE LANTERN DIES';
  const sub = won
    ? 'all three depths, one small flame'
    : clear
      ? DEPTHS[run.depth].name + ' — the stair down is open'
      : run.level.oil <= 0 ? 'the oil ran out in the dark' : 'the wardens keep the depths';
  const c = panelCard(ctx, title, sub);
  const rows = [
    ['Time', formatTime(run.time)],
    ['Steps taken', String(run.steps)],
    ['Times caught', String(run.catches)],
    ['Depth reached', String(run.depth + 1) + ' of 3'],
    ['Score', String(run.score)],
  ];
  let y = c.y + 168;
  for (const [label, value] of rows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = DIM;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(label, c.x + 130, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.font = 'bold 20px Georgia, serif';
    ctx.fillText(value, c.x + c.w - 130, y);
    y += 38;
  }
  const pulse = 0.65 + 0.35 * Math.sin(t * 3.4);
  ctx.textAlign = 'center';
  ctx.fillStyle = `rgba(255,179,71,${pulse})`;
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText(clear ? 'Press ENTER to descend deeper' : 'Press ENTER to try again', PANEL_X / 2, c.y + c.h - 36);
}

export function draw(ctx, run, t) {
  ctx.fillStyle = '#0b0e14';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawPlayfield(ctx, run, t);
  drawPanel(ctx, run, t);
  if (run.screen === 'title') drawTitle(ctx, run, t);
  if (run.screen === 'depth-clear' || run.screen === 'victory' || run.screen === 'gameover') {
    drawEndCard(ctx, run, t);
  }
  if (run.messageT > 0 && run.screen === 'play') {
    const a = Math.min(1, run.messageT / 0.6);
    ctx.textAlign = 'center';
    ctx.font = 'bold 21px Georgia, serif';
    const w = ctx.measureText(run.message).width + 44;
    ctx.fillStyle = `rgba(10,13,20,${0.82 * a})`;
    rr(ctx, (PANEL_X - w) / 2, 22, w, 40, 10); ctx.fill();
    ctx.strokeStyle = `rgba(138,106,53,${a})`;
    ctx.lineWidth = 1.5;
    rr(ctx, (PANEL_X - w) / 2, 22, w, 40, 10); ctx.stroke();
    ctx.fillStyle = `rgba(255,205,130,${a})`;
    ctx.fillText(run.message, PANEL_X / 2, 49);
  }
}
