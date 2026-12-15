export const STAGE_W = 480;
export const STAGE_H = 360;
export const HALF_W = 240;
export const HALF_H = 180;

const MAX_DT_SECONDS = 0.05;

/**
 * Mounts a 480x360 Scratch-coordinate canvas inside `container`.
 * Scratch coordinates span x: -240..240, y: -180..180 (+y up).
 */
export function createStage(container) {
  if (!container) {
    throw new Error('createStage requires a container element');
  }

  const canvas = document.createElement('canvas');
  canvas.width = STAGE_W;
  canvas.height = STAGE_H;
  canvas.setAttribute('aria-label', 'Interactive Scratch Stage');
  container.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  let rafId = null;
  let running = false;
  let destroyed = false;

  const toCanvasX = (x) => HALF_W + x;
  const toCanvasY = (y) => HALF_H - y;
  const toScratchX = (cx) => cx - HALF_W;
  const toScratchY = (cy) => HALF_H - cy;

  function clear(bgColor) {
    if (bgColor) {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    } else {
      ctx.clearRect(0, 0, STAGE_W, STAGE_H);
    }
  }

  function stopLoop() {
    running = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function startLoop(tickFn) {
    if (destroyed || typeof tickFn !== 'function') return;
    stopLoop();
    running = true;

    let startMs = null;
    let lastMs = null;

    const frame = (nowMs) => {
      if (!running || destroyed) return;

      if (startMs === null) {
        startMs = nowMs;
        lastMs = nowMs;
      }

      const rawDt = (nowMs - lastMs) / 1000;
      const dtSeconds = Math.min(MAX_DT_SECONDS, Math.max(0, rawDt));
      const elapsedSeconds = Math.max(0, (nowMs - startMs) / 1000);
      lastMs = nowMs;

      tickFn(dtSeconds, elapsedSeconds);

      if (running && !destroyed) {
        rafId = requestAnimationFrame(frame);
      }
    };

    rafId = requestAnimationFrame(frame);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    stopLoop();
    if (canvas.parentNode) {
      canvas.parentNode.removeChild(canvas);
    }
  }

  return {
    canvas,
    ctx,
    width: STAGE_W,
    height: STAGE_H,
    toCanvasX,
    toCanvasY,
    toScratchX,
    toScratchY,
    clear,
    startLoop,
    stopLoop,
    destroy,
  };
}
