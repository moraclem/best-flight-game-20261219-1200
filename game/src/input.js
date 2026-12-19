// Named flight actions from keyboard and mouse. The flight model only ever
// reads actions, never raw keys, so bindings stay in one place.

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, active: false };
  const pressed = new Set();

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!e.repeat && !keys.has(k)) pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener('mouseleave', () => { mouse.active = false; });
  canvas.addEventListener('mousedown', () => pressed.add('click'));

  const down = (...names) => names.some((n) => keys.has(n));

  return {
    // Continuous actions, each in [-1, 1] (throttle is a rate, not a setting).
    actions() {
      let pitch = 0, roll = 0, throttleRate = 0;
      if (down('arrowup')) pitch -= 1;    // push the nose down
      if (down('arrowdown')) pitch += 1;  // pull the nose up
      if (down('a', 'arrowleft')) roll -= 1;
      if (down('d', 'arrowright')) roll += 1;
      if (down('w', 'shift')) throttleRate += 1;
      if (down('s', 'control')) throttleRate -= 1;
      if (mouse.active) {
        // Mouse steers gently inside a deadzone so it never fights the keys.
        if (Math.abs(mouse.x) > 0.12) roll += mouse.x * 0.85;
        if (Math.abs(mouse.y) > 0.12) pitch += -mouse.y * 0.8;
      }
      const clamp = (v) => Math.max(-1, Math.min(1, v));
      return { pitch: clamp(pitch), roll: clamp(roll), throttleRate };
    },
    // One-shot presses since the last frame (menus, pause, camera, restart).
    takePresses() {
      const out = [...pressed];
      pressed.clear();
      return out;
    },
  };
}
