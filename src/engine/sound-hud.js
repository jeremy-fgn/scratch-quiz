import { STAGE_W } from './stage.js';

const CAPTION_DURATION_MS = 1400;
const WAVE_BAR_COUNT = 7;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/**
 * Strictly silent visual soundwave & caption HUD for the 480x360 Scratch stage.
 * Zero Web Audio, zero <audio>, and zero microphone APIs.
 */
export function createSoundHud() {
  let destroyed = false;
  const waveBars = new Array(WAVE_BAR_COUNT).fill(0);

  let activeCaption = '';
  let captionAccent = '#4C97FF';
  let lastTriggerMs = 0;

  function triggerVisual(caption, accentColor, pattern) {
    if (destroyed) return;
    activeCaption = caption;
    captionAccent = accentColor;
    lastTriggerMs = performance.now();

    for (let i = 0; i < WAVE_BAR_COUNT; i += 1) {
      const sample = pattern && pattern[i] !== undefined
        ? pattern[i]
        : 0.4 + Math.random() * 0.6;
      waveBars[i] = clamp(sample, 0.15, 1);
    }
  }

  function emitCoin(pitchOffset = 0) {
    const roundedOffset = Math.round(Number(pitchOffset) || 0);
    const suffix = roundedOffset !== 0
      ? ` (${roundedOffset > 0 ? '+' : ''}${roundedOffset})`
      : '';
    triggerVisual(`♪ Coin${suffix}`, '#FACC15', [0.5, 0.9, 0.65, 1, 0.75, 0.95, 0.55]);
  }

  function emitJump() {
    triggerVisual('♪ Jump', '#4C97FF', [0.35, 0.55, 0.75, 0.95, 0.85, 0.6, 0.4]);
  }

  function emitHit() {
    triggerVisual('💥 Hit!', '#EF4444', [1, 0.85, 0.65, 0.9, 0.5, 0.35, 0.25]);
  }

  function emitChime() {
    triggerVisual('♫ Chime', '#22C55E', [0.45, 0.65, 0.85, 0.7, 0.95, 0.8, 0.6]);
  }

  function emitLaser() {
    triggerVisual('♪ Laser', '#38BDF8', [0.95, 0.85, 0.7, 0.55, 0.45, 0.35, 0.25]);
  }

  function emitHeartbeat(pitchOffset = 0) {
    const roundedOffset = Math.round(Number(pitchOffset) || 0);
    const suffix = roundedOffset !== 0
      ? ` (${roundedOffset > 0 ? '+' : ''}${roundedOffset})`
      : '';
    triggerVisual(`♥ Pulse${suffix}`, '#FB7185', [0.3, 0.95, 0.45, 0.85, 0.3, 0.2, 0.15]);
  }

  function emitHiss() {
    triggerVisual('〰 Sss... Fuse', '#4ADE80', [0.7, 0.85, 0.65, 0.9, 0.75, 0.8, 0.6]);
  }

  function emitAlarm() {
    triggerVisual('⚡ Alert!', '#F97316', [0.9, 0.45, 0.95, 0.45, 0.9, 0.45, 0.9]);
  }

  function emitCustom(caption, accentColor = '#4C97FF', pattern) {
    triggerVisual(String(caption || ''), accentColor, pattern);
  }

  function clear() {
    activeCaption = '';
    lastTriggerMs = 0;
    waveBars.fill(0);
  }

  /**
   * Renders a translucent soundwave & caption pill in the top-right corner of the canvas.
   */
  function drawHud(ctx) {
    if (!ctx || destroyed || !activeCaption) return;

    const now = performance.now();
    const ageMs = now - lastTriggerMs;
    if (ageMs < 0 || ageMs >= CAPTION_DURATION_MS) return;

    const fade = clamp(1 - Math.max(0, ageMs - (CAPTION_DURATION_MS - 350)) / 350, 0, 1);

    ctx.save();
    ctx.globalAlpha = fade;
    ctx.font = '700 11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    const textWidth = ctx.measureText(activeCaption).width;
    const barsWidth = WAVE_BAR_COUNT * 4 + (WAVE_BAR_COUNT - 1) * 2;
    const pillW = Math.ceil(18 + textWidth + barsWidth + 10 + 12);
    const pillH = 24;
    const pillX = STAGE_W - pillW - 10;
    const pillY = 10;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 12);
    ctx.fill();
    ctx.stroke();

    // Accent dot
    ctx.fillStyle = captionAccent;
    ctx.beginPath();
    ctx.arc(pillX + 12, pillY + pillH * 0.5, 4, 0, Math.PI * 2);
    ctx.fill();

    // Caption text
    ctx.fillStyle = '#F8FAFC';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(activeCaption, pillX + 21, pillY + pillH * 0.5 + 0.5);

    // Animated visual soundwave bars
    const decay = clamp(1 - ageMs / CAPTION_DURATION_MS, 0, 1);
    const barsStartX = pillX + 21 + textWidth + 9;
    const centerY = pillY + pillH * 0.5;
    ctx.fillStyle = captionAccent;

    for (let i = 0; i < WAVE_BAR_COUNT; i += 1) {
      const osc = 0.65 + 0.35 * Math.sin(now * 0.022 + i * 1.15);
      const h = Math.max(3, waveBars[i] * decay * osc * 14);
      const bx = barsStartX + i * 6;
      drawRoundedRect(ctx, bx, centerY - h * 0.5, 3.5, h, 1.5);
      ctx.fill();
    }

    ctx.restore();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    clear();
  }

  return {
    emitCoin,
    emitJump,
    emitHit,
    emitChime,
    emitLaser,
    emitHeartbeat,
    emitHiss,
    emitAlarm,
    emitCustom,
    clear,
    drawHud,
    destroy,
  };
}
