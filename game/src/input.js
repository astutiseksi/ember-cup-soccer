// Keyboard and mouse, read once a frame. Movement keys are held state; pass, shoot
// and sprint are edge-triggered actions the world consumes, so a held key never
// fires twice. Clicking the pitch shoots toward the click point.
const MOVE_KEYS = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  let passQueued = false;
  let shootQueued = false;
  let shootPoint = null; // {x, y} in pitch coordinates, or null
  let restartQueued = false;
  let muteQueued = false;
  let anyKeyQueued = false;

  function isMovement(code) {
    return Object.prototype.hasOwnProperty.call(MOVE_KEYS, code);
  }

  window.addEventListener('keydown', (event) => {
    if (isMovement(event.code) || event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    anyKeyQueued = true;
    if (event.code === 'Space') passQueued = true;
    if (event.code === 'KeyX' || event.code === 'Enter') shootQueued = true;
    if (event.code === 'KeyR') restartQueued = true;
    if (event.code === 'KeyM') muteQueued = true;
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => {
    held.clear();
  });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    shootPoint = {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
    };
    shootQueued = true;
    anyKeyQueued = true;
  });

  return {
    /** The held movement direction, normalised, or [0, 0]. */
    moveDirection() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const dir = MOVE_KEYS[code];
        if (!dir) continue;
        x += dir[0];
        y += dir[1];
      }
      if (x === 0 && y === 0) return [0, 0];
      const length = Math.hypot(x, y);
      return [x / length, y / length];
    },
    sprintHeld() {
      return held.has('ShiftLeft') || held.has('ShiftRight');
    },
    takePass() {
      const value = passQueued;
      passQueued = false;
      return value;
    },
    takeShoot() {
      const value = shootQueued;
      shootQueued = false;
      return value;
    },
    /** The last click point as fractions of the canvas, consumed with the shot. */
    takeShootPoint() {
      const value = shootPoint;
      shootPoint = null;
      return value;
    },
    takeRestart() {
      const value = restartQueued;
      restartQueued = false;
      return value;
    },
    takeMute() {
      const value = muteQueued;
      muteQueued = false;
      return value;
    },
    takeAnyKey() {
      const value = anyKeyQueued;
      anyKeyQueued = false;
      return value;
    },
  };
}
