// input.js — keyboard state plus mouse/touch driving zones.
// The race is keyboard-first; holding the left or right half of the
// canvas steers, holding the top accelerates, and a click on the item
// slot (or a double-tap anywhere) fires the item.

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'drift', ShiftRight: 'drift',
  Space: 'item',
  Enter: 'confirm',
  KeyP: 'pause',
  KeyM: 'mute',
  KeyR: 'restart',
  Escape: 'pause',
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set(); // edge-triggered, cleared each frame
  const pointer = { down: false, x: 0, y: 0, lastTapAt: 0 };

  function onKey(down) {
    return (event) => {
      const action = KEYMAP[event.code];
      if (!action) return;
      event.preventDefault();
      if (down) {
        if (!held.has(action)) pressed.add(action);
        held.add(action);
      } else {
        held.delete(action);
      }
    };
  }
  window.addEventListener('keydown', onKey(true));
  window.addEventListener('keyup', onKey(false));
  window.addEventListener('blur', () => held.clear());

  function canvasPos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
    };
  }
  canvas.addEventListener('pointerdown', (event) => {
    const pos = canvasPos(event);
    pointer.down = true;
    pointer.x = pos.x; pointer.y = pos.y;
    const now = performance.now();
    if (now - pointer.lastTapAt < 320) pressed.add('item');
    pointer.lastTapAt = now;
    pressed.add('confirm');
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!pointer.down) return;
    const pos = canvasPos(event);
    pointer.x = pos.x; pointer.y = pos.y;
  });
  const release = () => { pointer.down = false; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  return {
    // Continuous driving axes, keyboard and pointer merged.
    axes() {
      let steer = 0;
      if (held.has('left')) steer -= 1;
      if (held.has('right')) steer += 1;
      let throttle = 0;
      if (held.has('up')) throttle += 1;
      if (held.has('down')) throttle -= 1;
      if (pointer.down) {
        if (pointer.x < 0.42) steer -= 1;
        else if (pointer.x > 0.58) steer += 1;
        throttle = pointer.y > 0.82 ? -1 : 1;
      }
      return {
        steer: Math.max(-1, Math.min(1, steer)),
        throttle,
        drift: held.has('drift'),
      };
    },
    // True once per physical press; the world polls these each step.
    consume(action) {
      if (!pressed.has(action)) return false;
      pressed.delete(action);
      return true;
    },
    endFrame() { pressed.clear(); },
  };
}
