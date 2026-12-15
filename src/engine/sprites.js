export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function roundRectPath(ctx, x, y, w, h, r) {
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

function applySpriteTransform(ctx, x, y, opts = {}, useDirectionRotation = true) {
  const scale = opts.scale ?? (opts.size !== undefined ? opts.size / 100 : 1);
  let sx = (opts.scaleX ?? 1) * scale;
  const sy = (opts.scaleY ?? 1) * scale;

  if (opts.facing === -1 || opts.facing === 'left' || opts.flipX) {
    sx = -Math.abs(sx);
  } else if (opts.facing === 1 || opts.facing === 'right') {
    sx = Math.abs(sx);
  }

  ctx.translate(x, y);
  if (useDirectionRotation && opts.direction !== undefined) {
    ctx.rotate(((opts.direction - 90) * Math.PI) / 180);
  }
  ctx.scale(sx, sy);

  if (opts.ghost !== undefined) {
    ctx.globalAlpha *= clamp(1 - opts.ghost / 100, 0, 1);
  }
  if (opts.alpha !== undefined) {
    ctx.globalAlpha *= clamp(opts.alpha, 0, 1);
  }
}

/**
 * Draws the side-view caped/overalls hero (feet rest at local y = +15).
 * opts: { pose: 'idle'|'run1'|'run2'|'jump', dead, facing: 1|-1, direction, scale, ghost, capColor }
 */
export function drawHero(ctx, x, y, opts = {}) {
  const { pose = 'idle', dead = false, capColor = '#ef4444' } = opts;
  const stride = pose === 'run1' ? 4.5 : pose === 'run2' ? -4.5 : 0;

  ctx.save();
  // Support left-right flip automatically if Scratch direction < 0 and no explicit facing
  const resolvedOpts = { ...opts };
  if (resolvedOpts.facing === undefined && resolvedOpts.direction !== undefined) {
    resolvedOpts.facing = resolvedOpts.direction < 0 ? -1 : 1;
  }
  applySpriteTransform(ctx, x, y, resolvedOpts, false);

  // Boots
  ctx.fillStyle = dead ? '#ff2442' : '#78350f';
  roundRectPath(ctx, -7 + stride, 9, 7, 6, 2);
  ctx.fill();
  roundRectPath(ctx, 1 - stride, 9, 7, 6, 2);
  ctx.fill();

  // Overalls
  ctx.fillStyle = dead ? '#ff2442' : '#2563eb';
  ctx.strokeStyle = dead ? '#fff1f2' : '#93c5fd';
  ctx.lineWidth = 1.2;
  roundRectPath(ctx, -7.5, -1, 15, 11, 3.5);
  ctx.fill();
  ctx.stroke();

  // Shirt & buttons
  ctx.fillStyle = dead ? '#dc2626' : capColor;
  roundRectPath(ctx, -7.5, -4, 15, 5, 2);
  ctx.fill();
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(-3, 2, 1.4, 0, Math.PI * 2);
  ctx.arc(3, 2, 1.4, 0, Math.PI * 2);
  ctx.fill();

  // Head
  ctx.fillStyle = dead ? '#fecaca' : '#fed7aa';
  ctx.beginPath();
  ctx.arc(0, -8.5, 7, 0, Math.PI * 2);
  ctx.fill();

  // Cap
  ctx.fillStyle = dead ? '#dc2626' : capColor;
  ctx.beginPath();
  ctx.arc(0, -10.5, 7.3, Math.PI, 0);
  ctx.fill();
  roundRectPath(ctx, -2, -11.5, 10.5, 3, 1.4);
  ctx.fill();

  // Eye
  ctx.fillStyle = '#0f172a';
  if (dead) {
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#ff2442';
    ctx.beginPath();
    ctx.moveTo(1, -9.5);
    ctx.lineTo(4.5, -6.5);
    ctx.moveTo(4.5, -9.5);
    ctx.lineTo(1, -6.5);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(3, -8, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draws a walking or squashed Goomba.
 * opts: { phase: 1|2, squashed, facing, direction, scale, ghost }
 */
export function drawGoomba(ctx, x, y, opts = {}) {
  const { phase = 1, squashed = false } = opts;

  ctx.save();
  applySpriteTransform(ctx, x, y, opts, opts.direction !== undefined && opts.facing === undefined);

  if (squashed) {
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 7, 20, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-7, 4);
    ctx.lineTo(-3, 8);
    ctx.moveTo(-3, 4);
    ctx.lineTo(-7, 8);
    ctx.moveTo(3, 4);
    ctx.lineTo(7, 8);
    ctx.moveTo(7, 4);
    ctx.lineTo(3, 8);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const leftFootY = phase === 1 ? 10 : 12;
  const rightFootY = phase === 1 ? 12 : 10;

  ctx.fillStyle = '#1c1917';
  ctx.beginPath();
  ctx.ellipse(-7, leftFootY, 6.5, 4, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(7, rightFootY, 6.5, 4, 0.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fde68a';
  roundRectPath(ctx, -8.5, 2, 17, 10, 4);
  ctx.fill();

  // Red side danger accents
  ctx.fillStyle = '#ff2442';
  ctx.beginPath();
  ctx.moveTo(-15, 1);
  ctx.lineTo(-19, 3);
  ctx.lineTo(-14, 5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(15, 1);
  ctx.lineTo(19, 3);
  ctx.lineTo(14, 5);
  ctx.closePath();
  ctx.fill();

  const grad = ctx.createRadialGradient(-4, -9, 2, 0, -4, 18);
  grad.addColorStop(0, '#d97706');
  grad.addColorStop(0.6, '#9a3412');
  grad.addColorStop(1, '#5c1d0a');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-16, 4);
  ctx.quadraticCurveTo(-17, -14, 0, -16);
  ctx.quadraticCurveTo(17, -14, 16, 4);
  ctx.quadraticCurveTo(0, 7, -16, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Angry brows
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, -7);
  ctx.lineTo(-2, -3.5);
  ctx.moveTo(10, -7);
  ctx.lineTo(2, -3.5);
  ctx.stroke();

  // Eyes
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.ellipse(-5, -2, 3.2, 4.2, 0, 0, Math.PI * 2);
  ctx.ellipse(5, -2, 3.2, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(-4.2, -1.5, 1.7, 0, Math.PI * 2);
  ctx.arc(4.2, -1.5, 1.7, 0, Math.PI * 2);
  ctx.fill();

  // Fanged mouth
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-6, 3.5);
  ctx.lineTo(6, 3.5);
  ctx.stroke();
  ctx.fillStyle = '#fff1f2';
  ctx.beginPath();
  ctx.moveTo(-5.5, 3.5);
  ctx.lineTo(-4, 0.5);
  ctx.lineTo(-2.5, 3.5);
  ctx.moveTo(2.5, 3.5);
  ctx.lineTo(4, 0.5);
  ctx.lineTo(5.5, 3.5);
  ctx.fill();

  ctx.restore();
}

/**
 * Draws a spiked stone Thwomp.
 * opts: { mode: 'idle'|'alert'|'slam', scale, ghost }
 */
export function drawThwomp(ctx, x, y, opts = {}) {
  const { mode = 'idle' } = opts;
  const w = 52;
  const h = 60;
  const hw = w / 2;
  const hh = h / 2;

  ctx.save();
  applySpriteTransform(ctx, x, y, opts, false);

  // Lethal spikes around all 4 edges
  ctx.fillStyle = '#ff2442';
  ctx.strokeStyle = '#fff1f2';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i += 1) {
    const sx = -18 + i * 12;
    ctx.beginPath();
    ctx.moveTo(sx - 5, -hh);
    ctx.lineTo(sx, -hh - 9);
    ctx.lineTo(sx + 5, -hh);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(sx - 5, hh);
    ctx.lineTo(sx, hh + 9);
    ctx.lineTo(sx + 5, hh);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  for (let i = 0; i < 4; i += 1) {
    const sy = -21 + i * 14;
    ctx.beginPath();
    ctx.moveTo(-hw, sy - 5);
    ctx.lineTo(-hw - 9, sy);
    ctx.lineTo(-hw, sy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(hw, sy - 5);
    ctx.lineTo(hw + 9, sy);
    ctx.lineTo(hw, sy + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Main stone slab
  const grad = ctx.createLinearGradient(-hw, -hh, hw, hh);
  grad.addColorStop(0, '#94a3b8');
  grad.addColorStop(0.5, '#64748b');
  grad.addColorStop(1, '#334155');
  ctx.fillStyle = grad;
  ctx.strokeStyle = mode === 'slam' ? '#ff2442' : '#cbd5e1';
  ctx.lineWidth = 2;
  roundRectPath(ctx, -hw, -hh, w, h, 5);
  ctx.fill();
  ctx.stroke();

  // Inner bevel
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, -hw + 5, -hh + 5, w - 10, h - 10, 3);
  ctx.stroke();

  // Chisel cracks
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-hw + 4, -18);
  ctx.lineTo(-14, -13);
  ctx.moveTo(hw - 4, 16);
  ctx.lineTo(14, 11);
  ctx.stroke();

  // Angry brow
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(-19, -15);
  ctx.lineTo(0, -7);
  ctx.lineTo(19, -15);
  ctx.lineTo(19, -10);
  ctx.lineTo(0, -2);
  ctx.lineTo(-19, -10);
  ctx.closePath();
  ctx.fill();

  // Eyes
  const eyeGlow = mode === 'slam' ? '#ff2442' : mode === 'alert' ? '#fb7185' : '#fef08a';
  ctx.fillStyle = '#0f172a';
  roundRectPath(ctx, -16, -8, 12, 10, 2);
  ctx.fill();
  roundRectPath(ctx, 4, -8, 12, 10, 2);
  ctx.fill();

  ctx.fillStyle = eyeGlow;
  const pupilR = mode === 'alert' ? 3.5 : 3;
  ctx.beginPath();
  ctx.arc(-10, -3, pupilR, 0, Math.PI * 2);
  ctx.arc(10, -3, pupilR, 0, Math.PI * 2);
  ctx.fill();

  // Clenched mouth
  ctx.fillStyle = '#0f172a';
  roundRectPath(ctx, -15, 8, 30, 11, 3);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  for (let t = -12; t <= 8; t += 6) {
    ctx.fillRect(t, 9, 4.5, 4);
    ctx.fillRect(t + 1.5, 14, 4.5, 4);
  }

  ctx.restore();
}

/**
 * Draws a top-down racing kart facing Scratch `direction` (90 = right).
 * opts: { direction, steer, bodyColor, boosting, scale, ghost }
 */
export function drawKart(ctx, x, y, opts = {}) {
  const {
    steer = 0,
    bodyColor = '#ef4444',
    boosting = false,
  } = opts;
  const steerWheelAngle = clamp(steer, -0.6, 0.6);
  const lean = steerWheelAngle * 0.25;

  ctx.save();
  applySpriteTransform(ctx, x, y, opts, true);

  // Exhaust pipes
  ctx.fillStyle = '#94a3b8';
  roundRectPath(ctx, -20, -7, 6, 4, 1);
  ctx.fill();
  roundRectPath(ctx, -20, 3, 6, 4, 1);
  ctx.fill();

  // Rear wheels
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1;
  roundRectPath(ctx, -14, -14, 11, 6, 2);
  ctx.fill();
  ctx.stroke();
  roundRectPath(ctx, -14, 8, 11, 6, 2);
  ctx.fill();
  ctx.stroke();

  // Front steerable wheels
  for (const wy of [-11.5, 11.5]) {
    ctx.save();
    ctx.translate(10, wy);
    ctx.rotate(steerWheelAngle);
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1;
    roundRectPath(ctx, -4.5, -2.8, 9, 5.6, 1.8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Chassis body
  ctx.fillStyle = bodyColor;
  ctx.strokeStyle = '#fecaca';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-16, -9);
  ctx.lineTo(5, -8.5);
  ctx.lineTo(18, -4);
  ctx.lineTo(18, 4);
  ctx.lineTo(5, 8.5);
  ctx.lineTo(-16, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Racing stripe & nose badge
  ctx.fillStyle = '#f8fafc';
  roundRectPath(ctx, -6, -2.5, 20, 5, 2);
  ctx.fill();
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(10, 0, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Rear spoiler
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.2;
  roundRectPath(ctx, -17, -11, 4.5, 22, 1.5);
  ctx.fill();
  ctx.stroke();

  // Driver helmet
  ctx.save();
  ctx.translate(-2, lean * 9);
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#0ea5e9';
  ctx.beginPath();
  ctx.arc(2.2, 0, 4.2, -0.8, 0.8);
  ctx.fill();
  ctx.restore();

  if (boosting) {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 16, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draws a Geometry Dash style neon cube.
 * opts: { size, direction, color, accentColor, scale, scaleX, scaleY, ghost, dead }
 */
export function drawCube(ctx, x, y, opts = {}) {
  const {
    cubeSize = 30,
    color = '#4ade80',
    accentColor = '#06b6d4',
    dead = false,
  } = opts;
  const half = cubeSize * 0.5;
  const unit = cubeSize / 30;

  ctx.save();
  applySpriteTransform(ctx, x, y, opts, true);

  const grad = ctx.createLinearGradient(-half, -half, half, half);
  grad.addColorStop(0, dead ? '#ef4444' : color);
  grad.addColorStop(1, dead ? '#991b1b' : accentColor);

  ctx.fillStyle = grad;
  ctx.strokeStyle = dead ? '#fecaca' : '#ecfeff';
  ctx.lineWidth = 2.2 * unit;
  roundRectPath(ctx, -half, -half, cubeSize, cubeSize, 4 * unit);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.32)';
  ctx.lineWidth = 1.5 * unit;
  roundRectPath(ctx, -half + 4 * unit, -half + 4 * unit, cubeSize - 8 * unit, cubeSize - 8 * unit, 2 * unit);
  ctx.stroke();

  // Eyes & mouth
  ctx.fillStyle = '#0f172a';
  roundRectPath(ctx, -10 * unit, -8 * unit, 7 * unit, 7 * unit, 1.5 * unit);
  ctx.fill();
  roundRectPath(ctx, 3 * unit, -8 * unit, 7 * unit, 7 * unit, 1.5 * unit);
  ctx.fill();
  roundRectPath(ctx, -9 * unit, 3 * unit, 18 * unit, 5 * unit, 1.5 * unit);
  ctx.fill();

  ctx.fillStyle = dead ? '#fca5a5' : '#22d3ee';
  ctx.fillRect(-8.5 * unit, -6.5 * unit, 4 * unit, 4 * unit);
  ctx.fillRect(4.5 * unit, -6.5 * unit, 4 * unit, 4 * unit);
  ctx.fillStyle = dead ? '#fee2e2' : '#67e8f9';
  ctx.fillRect(-6 * unit, 4.5 * unit, 12 * unit, 2 * unit);

  ctx.restore();
}

/**
 * Draws a crisp triangular spike centered at (x, y).
 */
export function drawSpike(ctx, x, y, size = 28, color = '#ff2442') {
  const half = size * 0.5;
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = color;
  ctx.strokeStyle = '#fff1f2';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -half);
  ctx.lineTo(half, half);
  ctx.lineTo(-half, half);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner highlight facet
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.beginPath();
  ctx.moveTo(0, -half + 4);
  ctx.lineTo(0, half - 2);
  ctx.lineTo(-half + 4, half - 2);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * Draws a spinning collectible gold coin.
 * opts: { radius, spinPhase, color, rimColor, scale, ghost }
 */
export function drawCoin(ctx, x, y, opts = {}) {
  const {
    radius = 12,
    spinPhase = 0,
    color = '#facc15',
    rimColor = '#ca8a04',
  } = opts;
  const spinWidth = Math.max(0.28, Math.abs(Math.cos(spinPhase)));

  ctx.save();
  applySpriteTransform(ctx, x, y, opts, false);
  ctx.scale(spinWidth, 1);

  ctx.fillStyle = color;
  ctx.strokeStyle = rimColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner shine slot
  ctx.fillStyle = '#fef9c3';
  roundRectPath(ctx, -radius * 0.16, -radius * 0.45, radius * 0.32, radius * 0.9, 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Draws a Scratch 3.0 orange variable monitor pill at top-left canvas position (x, y).
 */
export function drawVariableMonitor(ctx, x, y, label, value) {
  const nameText = String(label ?? 'score');
  const valText = String(value ?? 0);

  ctx.save();
  ctx.font = '700 11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  const nameW = ctx.measureText(nameText).width;
  ctx.font = '800 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  const valW = Math.max(24, ctx.measureText(valText).width + 12);

  const height = 22;
  const padL = 9;
  const gap = 7;
  const padR = 4;
  const totalW = Math.ceil(padL + nameW + gap + valW + padR);

  // Outer monitor pill
  ctx.fillStyle = '#E2E8F0';
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1.2;
  roundRectPath(ctx, x, y, totalW, height, 6);
  ctx.fill();
  ctx.stroke();

  // Label text
  ctx.fillStyle = '#1E293B';
  ctx.font = '700 11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(nameText, x + padL, y + height * 0.5 + 0.5);

  // Orange Scratch variable readout box
  const boxX = x + padL + nameW + gap;
  ctx.fillStyle = '#FF8C1A';
  roundRectPath(ctx, boxX, y + 3, valW, height - 6, 4);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(valText, boxX + valW * 0.5, y + height * 0.5 + 0.5);

  ctx.restore();
}

/**
 * Draws expanding Scratch Events broadcast pulse rings and optional message badge.
 * progress ranges from 0 (just emitted) to 1 (faded out).
 */
export function drawBroadcastPulse(ctx, x, y, label, progress = 0) {
  const p = clamp(progress, 0, 1);
  if (p >= 1) return;

  const alpha = 1 - p;
  ctx.save();

  for (let i = 0; i < 2; i += 1) {
    const ringProgress = clamp(p - i * 0.16, 0, 1);
    if (ringProgress <= 0) continue;
    const r = 12 + ringProgress * 64;
    ctx.globalAlpha = (1 - ringProgress) * 0.85;
    ctx.strokeStyle = i === 0 ? '#FFBF00' : '#FDE047';
    ctx.lineWidth = 3 - ringProgress * 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (label) {
    const text = `⚡ ${label}`;
    ctx.globalAlpha = alpha;
    ctx.font = '800 11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    const tw = ctx.measureText(text).width;
    const pillW = tw + 16;
    const pillH = 21;
    const py = y - 24 - p * 18;
    const px = x - pillW * 0.5;

    ctx.fillStyle = '#FFBF00';
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 1.2;
    roundRectPath(ctx, px, py, pillW, pillH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1E293B';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, py + pillH * 0.5 + 0.5);
  }

  ctx.restore();
}
