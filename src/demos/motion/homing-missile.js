import { clamp, drawKart, roundRectPath } from '../../engine/sprites.js';

const TRACK_STRAIGHT_HALF = 80;
const TRACK_RADIUS = 96;
const TRACK_HALF_WIDTH = 32;
const ARC_LENGTH = Math.PI * TRACK_RADIUS;
const TRACK_PERIMETER = TRACK_STRAIGHT_HALF * 4 + ARC_LENGTH * 2;

const KART_BOUNDS_X = 218;
const KART_BOUNDS_Y = 158;
const KART_MAX_SPEED = 175;
const KART_REVERSE_SPEED = 85;
const KART_ACCEL = 360;
const KART_TURN_RATE = 185;

const SHELL_SPEED = 112;
const HIT_RADIUS = 22;
const SPIN_DURATION = 0.55;
const RESPAWN_DELAY = 0.85;
const TRAIL_MAX_AGE = 0.55;
const TRAIL_SAMPLE_INTERVAL = 0.025;

const DRIVING_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'w',
  'a',
  's',
  'd',
]);

function normalizeScratchDeg(deg) {
  let d = ((deg + 180) % 360 + 360) % 360 - 180;
  if (d <= -180) d += 360;
  return d;
}

function sampleOvalPoint(s) {
  let dist = ((s % TRACK_PERIMETER) + TRACK_PERIMETER) % TRACK_PERIMETER;
  const straightLen = TRACK_STRAIGHT_HALF * 2;

  if (dist < straightLen) {
    return { x: -TRACK_STRAIGHT_HALF + dist, y: -TRACK_RADIUS };
  }
  dist -= straightLen;

  if (dist < ARC_LENGTH) {
    const phi = -Math.PI * 0.5 + dist / TRACK_RADIUS;
    return {
      x: TRACK_STRAIGHT_HALF + Math.cos(phi) * TRACK_RADIUS,
      y: Math.sin(phi) * TRACK_RADIUS,
    };
  }
  dist -= ARC_LENGTH;

  if (dist < straightLen) {
    return { x: TRACK_STRAIGHT_HALF - dist, y: TRACK_RADIUS };
  }
  dist -= straightLen;

  const phi = Math.PI * 0.5 + dist / TRACK_RADIUS;
  return {
    x: -TRACK_STRAIGHT_HALF + Math.cos(phi) * TRACK_RADIUS,
    y: Math.sin(phi) * TRACK_RADIUS,
  };
}

function nearestOvalS(x, y) {
  const straightLen = TRACK_STRAIGHT_HALF * 2;

  if (x > TRACK_STRAIGHT_HALF) {
    const phi = Math.atan2(y, x - TRACK_STRAIGHT_HALF);
    return straightLen + (phi + Math.PI * 0.5) * TRACK_RADIUS;
  }
  if (x < -TRACK_STRAIGHT_HALF) {
    let phi = Math.atan2(y, x + TRACK_STRAIGHT_HALF);
    if (phi < Math.PI * 0.5) phi += Math.PI * 2;
    return straightLen * 2 + ARC_LENGTH + (phi - Math.PI * 0.5) * TRACK_RADIUS;
  }
  if (y <= 0) {
    return x + TRACK_STRAIGHT_HALF;
  }
  return straightLen + ARC_LENGTH + (TRACK_STRAIGHT_HALF - x);
}

function buildTrackBackdrop(stage) {
  const offscreen = document.createElement('canvas');
  offscreen.width = stage.width;
  offscreen.height = stage.height;
  const ctx = offscreen.getContext('2d');

  // Lush grass base with subtle mowed diagonal/vertical stripes
  ctx.fillStyle = '#2E9B4B';
  ctx.fillRect(0, 0, stage.width, stage.height);

  ctx.fillStyle = '#36AD56';
  const stripeW = 24;
  for (let gx = 0; gx < stage.width; gx += stripeW * 2) {
    ctx.fillRect(gx, 0, stripeW, stage.height);
  }

  // Subtle darker infield mowing accent
  const cxLeft = stage.toCanvasX(-TRACK_STRAIGHT_HALF);
  const cxRight = stage.toCanvasX(TRACK_STRAIGHT_HALF);
  const cyCenter = stage.toCanvasY(0);

  function traceStadium(radius) {
    ctx.beginPath();
    ctx.moveTo(cxLeft, cyCenter - radius);
    ctx.lineTo(cxRight, cyCenter - radius);
    ctx.arc(cxRight, cyCenter, radius, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.lineTo(cxLeft, cyCenter + radius);
    ctx.arc(cxLeft, cyCenter, radius, Math.PI * 0.5, Math.PI * 1.5);
    ctx.closePath();
  }

  // Soft outer grass shadow under track edge
  ctx.save();
  traceStadium(TRACK_RADIUS);
  ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 16;
  ctx.strokeStyle = 'rgba(15, 45, 22, 0.25)';
  ctx.stroke();
  ctx.restore();

  // Red-and-white corner curbs on the left & right semicircular bends
  const curbColors = ['#EF4444', '#F8FAFC'];
  const segments = 14;
  for (const radius of [TRACK_RADIUS + TRACK_HALF_WIDTH + 3.5, TRACK_RADIUS - TRACK_HALF_WIDTH - 3.5]) {
    for (let i = 0; i < segments; i += 1) {
      const a0 = -Math.PI * 0.5 + (i / segments) * Math.PI;
      const a1 = -Math.PI * 0.5 + ((i + 1) / segments) * Math.PI;
      ctx.strokeStyle = curbColors[i % 2];
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(cxRight, cyCenter, radius, a0, a1);
      ctx.stroke();

      const b0 = Math.PI * 0.5 + (i / segments) * Math.PI;
      const b1 = Math.PI * 0.5 + ((i + 1) / segments) * Math.PI;
      ctx.beginPath();
      ctx.arc(cxLeft, cyCenter, radius, b0, b1);
      ctx.stroke();
    }
  }

  // Straight borders (crisp off-white shoulder strips flush with curved curbs)
  ctx.fillStyle = '#F8FAFC';
  for (const offset of [
    -(TRACK_RADIUS + TRACK_HALF_WIDTH + 7),
    -(TRACK_RADIUS - TRACK_HALF_WIDTH),
    TRACK_RADIUS - TRACK_HALF_WIDTH - 7,
    TRACK_RADIUS + TRACK_HALF_WIDTH,
  ]) {
    ctx.fillRect(cxLeft, cyCenter + offset, cxRight - cxLeft, 7);
  }

  // Dark-gray asphalt track ribbon
  ctx.save();
  traceStadium(TRACK_RADIUS);
  ctx.lineWidth = TRACK_HALF_WIDTH * 2;
  ctx.strokeStyle = '#334155';
  ctx.stroke();

  // Lighter asphalt wear band
  ctx.lineWidth = TRACK_HALF_WIDTH * 2 - 14;
  ctx.strokeStyle = '#3E4C63';
  ctx.stroke();

  // Crisp inner/outer track edge lines
  traceStadium(TRACK_RADIUS + TRACK_HALF_WIDTH - 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.stroke();

  traceStadium(TRACK_RADIUS - TRACK_HALF_WIDTH + 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.stroke();

  // Center lane dashes
  traceStadium(TRACK_RADIUS);
  ctx.lineWidth = 2.5;
  ctx.setLineDash([12, 12]);
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.8)';
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Checkered start/finish strip on the bottom straight (Scratch x = 0, y = -TRACK_RADIUS)
  const finishX = stage.toCanvasX(0) - 9;
  const finishY = stage.toCanvasY(-TRACK_RADIUS) - TRACK_HALF_WIDTH + 2;
  const cellSize = 6;
  const cols = 3;
  const rows = Math.floor((TRACK_HALF_WIDTH * 2 - 4) / cellSize);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#F8FAFC' : '#0F172A';
      ctx.fillRect(finishX + c * cellSize, finishY + r * cellSize, cellSize, cellSize);
    }
  }

  // Infield decorative shrubs/bushes (purely visual outside the asphalt)
  const bushes = [
    [-46, 16, 11],
    [-28, 26, 9],
    [42, -18, 12],
    [58, -8, 8],
  ];
  for (const [bx, by, br] of bushes) {
    const px = stage.toCanvasX(bx);
    const py = stage.toCanvasY(by);
    ctx.fillStyle = 'rgba(15, 45, 22, 0.28)';
    ctx.beginPath();
    ctx.arc(px + 2, py + 3, br, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#15803D';
    ctx.beginPath();
    ctx.arc(px, py, br, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#22C55E';
    ctx.beginPath();
    ctx.arc(px - br * 0.25, py - br * 0.25, br * 0.68, 0, Math.PI * 2);
    ctx.fill();
  }

  return offscreen;
}

function drawBlueShell(ctx, cx, cy, directionDeg, wingPhase, pulseScale = 1) {
  ctx.save();
  ctx.translate(cx, cy);

  // Ground drop shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
  ctx.beginPath();
  ctx.ellipse(2, 6, 14 * pulseScale, 10 * pulseScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rotate to match Scratch direction (local +X is forward)
  ctx.rotate(((directionDeg - 90) * Math.PI) / 180);
  ctx.scale(pulseScale, pulseScale);

  // Animated flapping white wings on left/right sides (local -Y / +Y)
  const flap = Math.sin(wingPhase);
  const wingSpread = 1 + flap * 0.24;
  const wingSweep = flap * 3.2;

  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(1, side);
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(2, 8);
    ctx.quadraticCurveTo(-5, 16 * wingSpread, -12 - wingSweep, 21 * wingSpread);
    ctx.quadraticCurveTo(-11 - wingSweep * 0.6, 13 * wingSpread, -7, 13 * wingSpread);
    ctx.quadraticCurveTo(-11, 11 * wingSpread, -8, 7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner feather detail
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-2, 10);
    ctx.lineTo(-8 - wingSweep * 0.5, 16 * wingSpread);
    ctx.stroke();
    ctx.restore();
  }

  // White shell rim
  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, 12.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cobalt blue shell dome
  const domeGrad = ctx.createRadialGradient(-3, -3, 1.5, 0, 0, 11);
  domeGrad.addColorStop(0, '#38BDF8');
  domeGrad.addColorStop(0.45, '#2563EB');
  domeGrad.addColorStop(1, '#1E3A8A');
  ctx.fillStyle = domeGrad;
  ctx.strokeStyle = '#1D4ED8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, 10.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Shell ridge lines
  ctx.strokeStyle = 'rgba(147, 197, 253, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
  ctx.stroke();

  // Metallic spikes around the perimeter + center spike
  const spikeAngles = [0, Math.PI * 0.4, Math.PI * 0.8, Math.PI * 1.2, Math.PI * 1.6];
  for (const ang of spikeAngles) {
    const bx = Math.cos(ang) * 7.2;
    const by = Math.sin(ang) * 7.2;
    const tx = Math.cos(ang) * 14.5;
    const ty = Math.sin(ang) * 14.5;
    const px = -Math.sin(ang) * 2.5;
    const py = Math.cos(ang) * 2.5;

    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(bx + px, by + py);
    ctx.lineTo(tx, ty);
    ctx.lineTo(bx - px, by - py);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Center metallic crown spike
  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(0, 0, 3.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawHeadingBadge(ctx, directionDeg, active) {
  const rounded = Math.round(normalizeScratchDeg(directionDeg));
  const label = `Heading: ${rounded}°`;

  ctx.save();
  ctx.font = '700 11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  const textW = ctx.measureText(label).width;
  const pillW = Math.ceil(32 + textW + 12);
  const pillH = 26;
  const pillX = 10;
  const pillY = 10;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.strokeStyle = active ? 'rgba(56, 189, 248, 0.55)' : 'rgba(148, 163, 184, 0.4)';
  ctx.lineWidth = 1.1;
  roundRectPath(ctx, pillX, pillY, pillW, pillH, 13);
  ctx.fill();
  ctx.stroke();

  // Mini compass circle
  const dialX = pillX + 15;
  const dialY = pillY + pillH * 0.5;
  ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(dialX, dialY, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rotating direction arrow inside compass (Scratch 0° = up)
  ctx.save();
  ctx.translate(dialX, dialY);
  ctx.rotate((directionDeg * Math.PI) / 180);
  ctx.fillStyle = active ? '#38BDF8' : '#94A3B8';
  ctx.beginPath();
  ctx.moveTo(0, -6.2);
  ctx.lineTo(4.2, 4.5);
  ctx.lineTo(0, 2.2);
  ctx.lineTo(-4.2, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Heading value text
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, pillX + 29, pillY + pillH * 0.5 + 0.5);

  ctx.restore();
}

export function mount(container, { stage, input, sfx }) {
  let destroyed = false;
  let playerControlled = false;

  const trackCanvas = buildTrackBackdrop(stage);

  const kart = {
    x: 0,
    y: -TRACK_RADIUS,
    direction: 90,
    vx: 0,
    vy: 0,
    steerVisual: 0,
    spinTimer: 0,
    spinStartDir: 90,
  };

  const shell = {
    x: 0,
    y: TRACK_RADIUS,
    direction: 180,
    active: true,
    respawnTimer: 0,
    wingPhase: 0,
    spawnPopTimer: 0,
    trailSampleTimer: 0,
  };

  const trail = [];
  const shockwaves = [];
  const sparks = [];
  let lockPhase = 0;

  function computeOppositeQuadrantSpawn() {
    const sx = kart.x >= 0 ? -160 : 160;
    const sy = kart.y >= 0 ? -96 : 96;
    return { x: sx, y: sy };
  }

  function pointShellAtKart() {
    const dx = kart.x - shell.x;
    const dy = kart.y - shell.y;
    shell.direction = (Math.atan2(dx, dy) * 180) / Math.PI;
  }

  function reset() {
    if (destroyed) return;
    playerControlled = false;

    kart.x = 0;
    kart.y = -TRACK_RADIUS;
    kart.direction = 90;
    kart.vx = Math.sin((90 * Math.PI) / 180) * 128;
    kart.vy = Math.cos((90 * Math.PI) / 180) * 128;
    kart.steerVisual = 0;
    kart.spinTimer = 0;
    kart.spinStartDir = 90;

    shell.x = -TRACK_STRAIGHT_HALF;
    shell.y = TRACK_RADIUS;
    shell.active = true;
    shell.respawnTimer = 0;
    shell.wingPhase = 0;
    shell.spawnPopTimer = 0.25;
    shell.trailSampleTimer = 0;
    pointShellAtKart();

    trail.length = 0;
    shockwaves.length = 0;
    sparks.length = 0;
    lockPhase = 0;
  }

  function isAnyDrivingKeyDown() {
    for (const k of DRIVING_KEYS) {
      if (input.isKeyDown(k)) return true;
    }
    return false;
  }

  const unsubKeyDown = input.onKeyDown((key) => {
    if (destroyed) return;
    if (key === 'r') {
      reset();
      return;
    }
    if (DRIVING_KEYS.has(key)) {
      playerControlled = true;
    }
  });

  const unsubClick = input.onClick(() => {
    if (destroyed) return;
    playerControlled = true;
  });

  function spawnImpactEffects(x, y) {
    shockwaves.push({
      x,
      y,
      radius: 8,
      maxRadius: 58,
      age: 0,
      duration: 0.48,
    });

    const count = 14;
    for (let i = 0; i < count; i += 1) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = 75 + Math.random() * 115;
      sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        age: 0,
        duration: 0.35 + Math.random() * 0.22,
        size: 2.5 + Math.random() * 2.5,
        color: i % 3 === 0 ? '#F8FAFC' : i % 2 === 0 ? '#38BDF8' : '#2563EB',
      });
    }
  }

  function updateKart(dt) {
    if (!playerControlled && isAnyDrivingKeyDown()) {
      playerControlled = true;
    }

    if (kart.spinTimer > 0) {
      kart.spinTimer = Math.max(0, kart.spinTimer - dt);
      const progress = 1 - kart.spinTimer / SPIN_DURATION;
      kart.direction = normalizeScratchDeg(kart.spinStartDir + progress * 720);
      kart.vx *= Math.exp(-5 * dt);
      kart.vy *= Math.exp(-5 * dt);
      kart.x = clamp(kart.x + kart.vx * dt, -KART_BOUNDS_X, KART_BOUNDS_X);
      kart.y = clamp(kart.y + kart.vy * dt, -KART_BOUNDS_Y, KART_BOUNDS_Y);
      kart.steerVisual *= Math.exp(-10 * dt);
      return;
    }

    let throttle = 0;
    let steerInput = 0;

    if (playerControlled) {
      const up = input.isKeyDown('ArrowUp') || input.isKeyDown('w');
      const down = input.isKeyDown('ArrowDown') || input.isKeyDown('s');
      const left = input.isKeyDown('ArrowLeft') || input.isKeyDown('a');
      const right = input.isKeyDown('ArrowRight') || input.isKeyDown('d');

      throttle = (up ? 1 : 0) - (down ? 0.72 : 0);
      steerInput = (right ? 1 : 0) - (left ? 1 : 0);
    } else {
      // Auto-play attract mode: follow counter-clockwise oval lookahead
      const currentS = nearestOvalS(kart.x, kart.y);
      const target = sampleOvalPoint(currentS + 46);
      const desiredDeg = (Math.atan2(target.x - kart.x, target.y - kart.y) * 180) / Math.PI;
      const err = normalizeScratchDeg(desiredDeg - kart.direction);
      steerInput = clamp(err / 28, -1, 1);
      throttle = 0.76;
    }

    const rad = (kart.direction * Math.PI) / 180;
    const fx = Math.sin(rad);
    const fy = Math.cos(rad);
    const rx = Math.cos(rad);
    const ry = -Math.sin(rad);

    let vFwd = kart.vx * fx + kart.vy * fy;
    let vLat = kart.vx * rx + kart.vy * ry;

    const targetMax = playerControlled ? KART_MAX_SPEED : 132;
    if (throttle !== 0) {
      vFwd += throttle * KART_ACCEL * dt;
    } else {
      vFwd *= Math.exp(-3.6 * dt);
    }
    vFwd = clamp(vFwd, -KART_REVERSE_SPEED, targetMax);

    const steerSign = vFwd >= -5 ? 1 : -1;
    const turnFactor = clamp(Math.abs(vFwd) / 60, 0.28, 1);
    kart.direction = normalizeScratchDeg(
      kart.direction + steerInput * steerSign * KART_TURN_RATE * turnFactor * dt,
    );

    const newRad = (kart.direction * Math.PI) / 180;
    const nfx = Math.sin(newRad);
    const nfy = Math.cos(newRad);
    const nrx = Math.cos(newRad);
    const nry = -Math.sin(newRad);

    vLat *= Math.exp(-10.5 * dt);

    kart.vx = nfx * vFwd + nrx * vLat;
    kart.vy = nfy * vFwd + nry * vLat;

    const nextX = kart.x + kart.vx * dt;
    const nextY = kart.y + kart.vy * dt;

    if (nextX < -KART_BOUNDS_X || nextX > KART_BOUNDS_X) {
      kart.x = clamp(nextX, -KART_BOUNDS_X, KART_BOUNDS_X);
      kart.vx *= -0.25;
    } else {
      kart.x = nextX;
    }

    if (nextY < -KART_BOUNDS_Y || nextY > KART_BOUNDS_Y) {
      kart.y = clamp(nextY, -KART_BOUNDS_Y, KART_BOUNDS_Y);
      kart.vy *= -0.25;
    } else {
      kart.y = nextY;
    }

    const steerTarget = steerInput * 0.45;
    kart.steerVisual += (steerTarget - kart.steerVisual) * (1 - Math.exp(-14 * dt));
  }

  function updateShell(dt) {
    shell.wingPhase += dt * 16;
    if (shell.spawnPopTimer > 0) {
      shell.spawnPopTimer = Math.max(0, shell.spawnPopTimer - dt);
    }

    if (!shell.active) {
      shell.respawnTimer -= dt;
      if (shell.respawnTimer <= 0) {
        const spawn = computeOppositeQuadrantSpawn();
        shell.x = spawn.x;
        shell.y = spawn.y;
        shell.active = true;
        shell.spawnPopTimer = 0.28;
        shell.trailSampleTimer = 0;
        pointShellAtKart();
        shockwaves.push({
          x: shell.x,
          y: shell.y,
          radius: 4,
          maxRadius: 28,
          age: 0,
          duration: 0.3,
        });
      }
      return;
    }

    // Exact Scratch homing pursuit: point towards Kart, then move forward along heading
    pointShellAtKart();
    const rad = (shell.direction * Math.PI) / 180;
    shell.x += Math.sin(rad) * SHELL_SPEED * dt;
    shell.y += Math.cos(rad) * SHELL_SPEED * dt;

    shell.trailSampleTimer += dt;
    if (shell.trailSampleTimer >= TRAIL_SAMPLE_INTERVAL) {
      shell.trailSampleTimer -= TRAIL_SAMPLE_INTERVAL;
      trail.push({ x: shell.x, y: shell.y, age: 0 });
    }

    const dist = Math.hypot(kart.x - shell.x, kart.y - shell.y);
    if (dist < HIT_RADIUS) {
      spawnImpactEffects(shell.x, shell.y);
      sfx?.emitHit?.();

      shell.active = false;
      shell.respawnTimer = RESPAWN_DELAY;

      kart.spinTimer = SPIN_DURATION;
      kart.spinStartDir = kart.direction;
    }
  }

  function updateParticles(dt) {
    lockPhase += dt * 2.6;

    for (let i = trail.length - 1; i >= 0; i -= 1) {
      trail[i].age += dt;
      if (trail[i].age >= TRAIL_MAX_AGE) {
        trail.splice(i, 1);
      }
    }

    for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
      const sw = shockwaves[i];
      sw.age += dt;
      if (sw.age >= sw.duration) {
        shockwaves.splice(i, 1);
      } else {
        const p = sw.age / sw.duration;
        sw.radius = 8 + (sw.maxRadius - 8) * (1 - Math.pow(1 - p, 2));
      }
    }

    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const sp = sparks[i];
      sp.age += dt;
      if (sp.age >= sp.duration) {
        sparks.splice(i, 1);
      } else {
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= Math.exp(-3.5 * dt);
        sp.vy *= Math.exp(-3.5 * dt);
      }
    }
  }

  function render() {
    const { ctx } = stage;
    ctx.drawImage(trackCanvas, 0, 0);

    const kartCx = stage.toCanvasX(kart.x);
    const kartCy = stage.toCanvasY(kart.y);
    const shellCx = stage.toCanvasX(shell.x);
    const shellCy = stage.toCanvasY(shell.y);

    // Faint dashed aim line & glowing cyan target lock ring while shell is homing
    if (shell.active) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -lockPhase * 18;
      ctx.beginPath();
      ctx.moveTo(shellCx, shellCy);
      ctx.lineTo(kartCx, kartCy);
      ctx.stroke();
      ctx.setLineDash([]);

      // Target lock reticle around Kart
      ctx.translate(kartCx, kartCy);
      ctx.rotate(lockPhase);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 4; i += 1) {
        const a0 = i * (Math.PI * 0.5) + 0.18;
        const a1 = (i + 1) * (Math.PI * 0.5) - 0.18;
        ctx.beginPath();
        ctx.arc(0, 0, 23, a0, a1);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Fading blue trajectory trail behind the shell
    if (trail.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < trail.length; i += 1) {
        const prev = trail[i - 1];
        const curr = trail[i];
        const life = clamp(1 - curr.age / TRAIL_MAX_AGE, 0, 1);
        ctx.strokeStyle = `rgba(56, 189, 248, ${(life * 0.58).toFixed(3)})`;
        ctx.lineWidth = 2 + life * 7;
        ctx.beginPath();
        ctx.moveTo(stage.toCanvasX(prev.x), stage.toCanvasY(prev.y));
        ctx.lineTo(stage.toCanvasX(curr.x), stage.toCanvasY(curr.y));
        ctx.stroke();
      }
      ctx.restore();
    }

    // Player Kart
    const isMovingFast = Math.hypot(kart.vx, kart.vy) > 155;
    drawKart(ctx, kartCx, kartCy, {
      direction: kart.direction,
      steer: kart.steerVisual,
      bodyColor: '#ef4444',
      boosting: isMovingFast && kart.spinTimer <= 0,
    });

    // Winged Blue Shell
    if (shell.active) {
      const popScale = shell.spawnPopTimer > 0
        ? 0.65 + (1 - shell.spawnPopTimer / 0.28) * 0.35
        : 1;
      drawBlueShell(ctx, shellCx, shellCy, shell.direction, shell.wingPhase, popScale);
    }

    // Expanding blue shockwaves
    for (const sw of shockwaves) {
      const p = clamp(sw.age / sw.duration, 0, 1);
      const alpha = 1 - p;
      const cx = stage.toCanvasX(sw.x);
      const cy = stage.toCanvasY(sw.y);

      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 4 - p * 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, sw.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = alpha * 0.55;
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 2 - p;
      ctx.beginPath();
      ctx.arc(cx, cy, sw.radius * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Impact sparks
    for (const sp of sparks) {
      const alpha = clamp(1 - sp.age / sp.duration, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(stage.toCanvasX(sp.x), stage.toCanvasY(sp.y), sp.size * alpha + 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Neutral compass/heading badge (top-left) & visual SFX HUD (top-right)
    drawHeadingBadge(ctx, shell.direction, shell.active);
    sfx?.drawHud?.(ctx);
  }

  reset();

  stage.startLoop((dt) => {
    if (destroyed) return;
    updateKart(dt);
    updateShell(dt);
    updateParticles(dt);
    render();
  });

  render();

  return {
    reset,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stage.stopLoop();
      unsubKeyDown();
      unsubClick();
      trail.length = 0;
      shockwaves.length = 0;
      sparks.length = 0;
    },
  };
}
