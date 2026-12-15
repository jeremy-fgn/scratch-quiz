import { HALF_H, HALF_W, STAGE_H, STAGE_W } from './stage.js';

const SCROLL_PREVENTION_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  ' ',
  'Spacebar',
]);

const ARROW_KEY_ALIASES = {
  arrowleft: 'ArrowLeft',
  arrowright: 'ArrowRight',
  arrowup: 'ArrowUp',
  arrowdown: 'ArrowDown',
};

function isFormElementActive() {
  const tag = document.activeElement?.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function getNormalizedAliases(rawKey) {
  if (typeof rawKey !== 'string' || rawKey.length === 0) return [];
  if (rawKey === ' ' || rawKey === 'Spacebar' || rawKey.toLowerCase() === 'space') {
    return ['space', ' '];
  }
  const arrow = ARROW_KEY_ALIASES[rawKey.toLowerCase()];
  if (arrow) {
    return [arrow];
  }
  if (rawKey.length === 1) {
    return [rawKey.toLowerCase()];
  }
  return [rawKey];
}

function getPrimaryKey(rawKey) {
  const aliases = getNormalizedAliases(rawKey);
  return aliases[0] ?? rawKey;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Tracks keyboard and mouse input mapped to Scratch stage coordinates (-240..240, -180..180).
 */
export function createInput(canvas) {
  if (!canvas) {
    throw new Error('createInput requires a canvas element');
  }

  const keysDown = new Set();
  const keyDownCallbacks = new Set();
  const clickCallbacks = new Set();
  let destroyed = false;

  const state = {
    keysDown,
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    mouseInside: false,

    isKeyDown(key) {
      const aliases = getNormalizedAliases(key);
      for (let i = 0; i < aliases.length; i += 1) {
        if (keysDown.has(aliases[i])) return true;
      }
      return keysDown.has(key);
    },

    onKeyDown(cb) {
      if (typeof cb !== 'function') return () => {};
      keyDownCallbacks.add(cb);
      return () => {
        keyDownCallbacks.delete(cb);
      };
    },

    onClick(cb) {
      if (typeof cb !== 'function') return () => {};
      clickCallbacks.add(cb);
      return () => {
        clickCallbacks.delete(cb);
      };
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('mouseup', handleWindowMouseUp);
      canvas.removeEventListener('mousemove', handleMouseMove);
      canvas.removeEventListener('mousedown', handleMouseDown);
      canvas.removeEventListener('mouseenter', handleMouseEnter);
      canvas.removeEventListener('mouseleave', handleMouseLeave);
      canvas.removeEventListener('click', handleCanvasClick);
      keysDown.clear();
      keyDownCallbacks.clear();
      clickCallbacks.clear();
    },
  };

  function updateMouseFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const cx = ((e.clientX - rect.left) / rect.width) * STAGE_W;
    const cy = ((e.clientY - rect.top) / rect.height) * STAGE_H;
    state.mouseX = clamp(cx - HALF_W, -HALF_W, HALF_W);
    state.mouseY = clamp(HALF_H - cy, -HALF_H, HALF_H);
  }

  function handleKeyDown(e) {
    if (destroyed) return;
    const formActive = isFormElementActive();
    if (!formActive && SCROLL_PREVENTION_KEYS.has(e.key)) {
      e.preventDefault();
    }
    if (formActive) return;

    const aliases = getNormalizedAliases(e.key);
    for (let i = 0; i < aliases.length; i += 1) {
      keysDown.add(aliases[i]);
    }

    const primary = getPrimaryKey(e.key);
    for (const cb of Array.from(keyDownCallbacks)) {
      cb(primary, e);
    }
  }

  function handleKeyUp(e) {
    const aliases = getNormalizedAliases(e.key);
    for (let i = 0; i < aliases.length; i += 1) {
      keysDown.delete(aliases[i]);
    }
    keysDown.delete(e.key);
  }

  function handleWindowBlur() {
    keysDown.clear();
    state.mouseDown = false;
  }

  function handleMouseMove(e) {
    updateMouseFromEvent(e);
  }

  function handleMouseDown(e) {
    updateMouseFromEvent(e);
    state.mouseDown = true;
    state.mouseInside = true;
  }

  function handleWindowMouseUp() {
    state.mouseDown = false;
  }

  function handleMouseEnter(e) {
    state.mouseInside = true;
    updateMouseFromEvent(e);
  }

  function handleMouseLeave() {
    state.mouseInside = false;
  }

  function handleCanvasClick(e) {
    if (destroyed) return;
    updateMouseFromEvent(e);
    for (const cb of Array.from(clickCallbacks)) {
      cb(state.mouseX, state.mouseY, e);
    }
  }

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
  window.addEventListener('blur', handleWindowBlur);
  window.addEventListener('mouseup', handleWindowMouseUp);
  canvas.addEventListener('mousemove', handleMouseMove);
  canvas.addEventListener('mousedown', handleMouseDown);
  canvas.addEventListener('mouseenter', handleMouseEnter);
  canvas.addEventListener('mouseleave', handleMouseLeave);
  canvas.addEventListener('click', handleCanvasClick);

  return state;
}
