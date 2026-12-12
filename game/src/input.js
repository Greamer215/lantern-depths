// Keyboard and mouse input. Keys are tracked as a set; one-shot actions
// (flare, chalk, confirm) are queued for the game loop to consume.

export function createInput(canvas, toLogical) {
  const keys = new Set();
  const pressed = new Set();
  const clicks = [];

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (e) => {
    const p = toLogical(e.clientX, e.clientY);
    clicks.push({ x: p.x, y: p.y, button: e.button });
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    axis() {
      let x = 0, y = 0;
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (keys.has('w') || keys.has('arrowup')) y -= 1;
      if (keys.has('s') || keys.has('arrowdown')) y += 1;
      if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
      return { x, y };
    },
    hurrying() { return keys.has('shift'); },
    takePressed() {
      const out = new Set(pressed);
      pressed.clear();
      return out;
    },
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
  };
}
