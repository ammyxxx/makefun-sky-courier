// Keyboard + mouse input, normalised into pitch / roll / throttle intents.
export function makeInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0.5, y: 0.5, active: false, down: false };
  const pressed = new Set();
  addEventListener('keydown', e => {
    if (!e.repeat) pressed.add(e.key.toLowerCase());
    keys.add(e.key.toLowerCase());
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(e.key.toLowerCase())) e.preventDefault();
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  const clearAll = () => { keys.clear(); pressed.clear(); mouse.down = false; mouse.active = false; };
  addEventListener('blur', clearAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearAll(); });
  canvas.addEventListener('mousemove', e => {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) / r.width;
    mouse.y = (e.clientY - r.top) / r.height;
    mouse.active = true;
  });
  canvas.addEventListener('mousedown', () => { mouse.down = true; pressed.add('click'); });
  addEventListener('mouseup', () => { mouse.down = false; });
  return {
    read() {
      let pitch = 0, roll = 0, throttleDelta = 0;
      if (keys.has('arrowup')) pitch += 1;
      if (keys.has('arrowdown')) pitch -= 1;
      if (keys.has('arrowleft') || keys.has('a')) roll -= 1;
      if (keys.has('arrowright') || keys.has('d')) roll += 1;
      if (keys.has('w')) throttleDelta += 1;
      if (keys.has('s')) throttleDelta -= 1;
      if (keys.has('shift')) throttleDelta += 1.6;
      if (keys.has(' ')) throttleDelta -= 2.2;
      if (mouse.active && !keys.size) {
        roll = clamp((mouse.x - 0.5) * 2.4, -1, 1);
        pitch = clamp((0.5 - mouse.y) * 2.0, -1, 1);
        if (Math.abs(roll) < 0.08) roll = 0;
        if (Math.abs(pitch) < 0.08) pitch = 0;
      }
      return { pitch, roll, throttleDelta, pitchHeld: pitch !== 0 };
    },
    takePressed() { const p = [...pressed]; pressed.clear(); return p; },
  };
}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
