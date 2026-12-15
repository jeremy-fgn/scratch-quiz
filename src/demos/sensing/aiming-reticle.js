import { STAGE_H, STAGE_W } from '../../engine/stage.js';
import { clamp, roundRectPath } from '../../engine/sprites.js';

const ARCHER_X = -185;
const ARCHER_Y = -110;
const BOW_OFFSET_X = 10;
const BOW_OFFSET_Y = 4;
const BOW_X = ARCHER_X + BOW_OFFSET_X; // -175
const BOW_Y = ARCHER_Y + BOW_OFFSET_Y; // -106

const ARROW_SPEED = 560;
const TARGET_RADIUS = 19;
const HIT_RADIUS = 20;
const RESPAWN_DELAY = 0.85;
const ATTRACT_FIRE_INTERVAL = 1.1;

const TARGET_CONFIGS = [
  { x: 80, baseY: 16, amp: 68, speed: 1.45, phase: 0.0 },
  { x: 136, baseY: 8, amp: 74, speed: 1.85, phase: 2.1 },
  { x: 188, baseY: 20, amp: 64, speed: 1.55, phase: 4.2 },
];

function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 1e-6) {
    const dx = px - ax;
    const dy = py - ay;
    return dx * dx + dy * dy;
  }
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  const cx = ax + t * abx;
  const cy = ay + t * aby;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
}

/**
 * Mounts the Zelda-style archery meadow reticle demo onto the shared 480x360 Scratch stage.
 */
export function mount(container, { stage, input, sfx }) {
  void container;

  let destroyed = false;
  let playerControlled = false;
  let elapsedTime = 0;

  let aimX = 80;
  let aimY = 16;
  let hits = 0;
  let bowRecoil = 0;

  let attractFireTimer = 0.45;
  let attractTargetIdx = 0;
  let lastMouseX = null;
  let lastMouseY = null;

  const targets = TARGET_CONFIGS.map((cfg) => ({
    ...cfg,
    y: cfg.baseY,
    vy: 0,
    active: true,
    respawnTimer: 0,
    spawnAnim: 1,
  }));

  const arrows = [];
  const rings = [];
  const particles = [];

  function getAimAngle() {
    const dx = aimX - BOW_X;
    const dy = aimY - BOW_Y;
    if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) {
      return 0;
    }
    return Math.atan2(dy, dx);
  }

  function spawnHitBurst(x, y) {
    rings.push({ x, y, age: 0, duration: 0.45, maxRadius: 48, lineWidth: 3.5, color: '#FACC15' });
    rings.push({ x, y, age: -0.06, duration: 0.42, maxRadius: 34, lineWidth: 2.2, color: '#FEF08A' });

    for (let i = 0; i < 14; i += 1) {
      const ang = (i / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const spd = 65 + Math.random() * 115;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.18,
        size: 2.5 + Math.random() * 2.2,
        color: i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? '#FDE047' : '#F59E0B',
      });
    }
  }

  function fireLightArrow() {
    const angle = getAimAngle();
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const spawnX = BOW_X + cosA * 18;
    const spawnY = BOW_Y + sinA * 18;

    arrows.push({
      x: spawnX,
      y: spawnY,
      vx: cosA * ARROW_SPEED,
      vy: sinA * ARROW_SPEED,
      angle,
      trail: [{ x: spawnX, y: spawnY }],
    });

    bowRecoil = 1;
    sfx?.emitLaser?.();
  }

  function reset() {
    if (destroyed) return;
    playerControlled = false;
    hits = 0;
    bowRecoil = 0;
    attractFireTimer = 0.45;
    attractTargetIdx = 0;
    arrows.length = 0;
    rings.length = 0;
    particles.length = 0;

    for (let i = 0; i < targets.length; i += 1) {
      const t = targets[i];
      t.active = true;
      t.respawnTimer = 0;
      t.spawnAnim = 1;
      t.y = t.baseY + Math.sin(elapsedTime * t.speed + t.phase) * t.amp;
      t.vy = Math.cos(elapsedTime * t.speed + t.phase) * t.amp * t.speed;
    }

    aimX = targets[0].x;
    aimY = targets[0].y;
    lastMouseX = input.mouseInside ? input.mouseX : null;
    lastMouseY = input.mouseInside ? input.mouseY : null;
  }

  function updateTargets(dt) {
    for (let i = 0; i < targets.length; i += 1) {
      const t = targets[i];
      const theta = elapsedTime * t.speed + t.phase;
      t.y = t.baseY + Math.sin(theta) * t.amp;
      t.vy = Math.cos(theta) * t.amp * t.speed;

      if (!t.active) {
        t.respawnTimer -= dt;
        if (t.respawnTimer <= 0) {
          t.active = true;
          t.respawnTimer = 0;
          t.spawnAnim = 0.12;
          rings.push({
            x: t.x,
            y: t.y,
            age: 0,
            duration: 0.32,
            maxRadius: 28,
            lineWidth: 2,
            color: '#FFFFFF',
          });
        }
      } else if (t.spawnAnim < 1) {
        t.spawnAnim = Math.min(1, t.spawnAnim + dt * 4.5);
      }
    }
  }

  function updateAim(dt) {
    if (input.mouseInside) {
      if (lastMouseX === null || lastMouseY === null) {
        lastMouseX = input.mouseX;
        lastMouseY = input.mouseY;
      } else {
        const moveDist = Math.hypot(input.mouseX - lastMouseX, input.mouseY - lastMouseY);
        if (moveDist > 1.5) {
          playerControlled = true;
        }
        lastMouseX = input.mouseX;
        lastMouseY = input.mouseY;
      }
    } else {
      lastMouseX = null;
      lastMouseY = null;
    }

    if (playerControlled) {
      aimX = input.mouseX;
      aimY = input.mouseY;
      return;
    }

    // Attract mode: smoothly glide reticle to lead active targets and fire every ~1.1s
    let target = targets[attractTargetIdx];
    if (!target || !target.active) {
      for (let offset = 1; offset <= targets.length; offset += 1) {
        const idx = (attractTargetIdx + offset) % targets.length;
        if (targets[idx].active) {
          attractTargetIdx = idx;
          target = targets[idx];
          break;
        }
      }
    }

    if (target && target.active) {
      const dist = Math.hypot(target.x - BOW_X, target.y - BOW_Y);
      const flightTime = dist / ARROW_SPEED;
      const futureTheta = (elapsedTime + flightTime) * target.speed + target.phase;
      const leadY = target.baseY + Math.sin(futureTheta) * target.amp;

      const glide = 1 - Math.exp(-7.5 * dt);
      aimX += (target.x - aimX) * glide;
      aimY += (leadY - aimY) * glide;

      attractFireTimer += dt;
      if (attractFireTimer >= ATTRACT_FIRE_INTERVAL) {
        const aimErr = Math.hypot(target.x - aimX, leadY - aimY);
        if (aimErr < 16) {
          fireLightArrow();
          attractFireTimer = 0;
          attractTargetIdx = (attractTargetIdx + 1) % targets.length;
        }
      }
    }
  }

  function updateArrows(dt) {
    if (bowRecoil > 0) {
      bowRecoil = Math.max(0, bowRecoil - dt * 5.5);
    }

    for (let i = arrows.length - 1; i >= 0; i -= 1) {
      const a = arrows[i];
      const prevX = a.x;
      const prevY = a.y;
      a.x += a.vx * dt;
      a.y += a.vy * dt;

      a.trail.push({ x: a.x, y: a.y });
      if (a.trail.length > 7) {
        a.trail.shift();
      }

      let hitAny = false;
      for (let j = 0; j < targets.length; j += 1) {
        const t = targets[j];
        if (!t.active) continue;
        const distSq = pointToSegmentDistSq(t.x, t.y, prevX, prevY, a.x, a.y);
        if (distSq <= HIT_RADIUS * HIT_RADIUS) {
          t.active = false;
          t.respawnTimer = RESPAWN_DELAY;
          hits += 1;
          spawnHitBurst(t.x, t.y);
          sfx?.emitChime?.();
          hitAny = true;
          break;
        }
      }

      if (hitAny || a.x < -270 || a.x > 270 || a.y < -210 || a.y > 210) {
        arrows.splice(i, 1);
      }
    }
  }

  function updateEffects(dt) {
    for (let i = rings.length - 1; i >= 0; i -= 1) {
      const r = rings[i];
      r.age += dt;
      if (r.age >= r.duration) {
        rings.splice(i, 1);
      }
    }

    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-2.8 * dt);
      p.vy *= Math.exp(-2.8 * dt);
    }
  }

  function drawMeadowBackdrop(ctx, elapsed) {
    const horizonCy = stage.toCanvasY(-42);

    // Sunlit blue sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonCy);
    skyGrad.addColorStop(0, '#0EA5E9');
    skyGrad.addColorStop(0.55, '#7DD3FC');
    skyGrad.addColorStop(1, '#E0F2FE');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, STAGE_W, horizonCy);

    // Warm sun glow at top-mid-right
    const sunCx = stage.toCanvasX(118);
    const sunCy = stage.toCanvasY(134);
    const sunGlow = ctx.createRadialGradient(sunCx, sunCy, 8, sunCx, sunCy, 74);
    sunGlow.addColorStop(0, 'rgba(254, 249, 195, 0.95)');
    sunGlow.addColorStop(0.4, 'rgba(254, 240, 138, 0.45)');
    sunGlow.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunCx, sunCy, 74, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FEF9C3';
    ctx.beginPath();
    ctx.arc(sunCx, sunCy, 18, 0, Math.PI * 2);
    ctx.fill();

    // Soft drifting white clouds
    const clouds = [
      { baseX: -155, y: 125, w: 68, speed: 5.5 },
      { baseX: -12, y: 145, w: 84, speed: 4.0 },
      { baseX: 160, y: 108, w: 62, speed: 6.2 },
    ];
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (let i = 0; i < clouds.length; i += 1) {
      const c = clouds[i];
      const cx = stage.toCanvasX(((c.baseX + elapsed * c.speed + 290) % 580) - 290);
      const cy = stage.toCanvasY(c.y);
      roundRectPath(ctx, cx - c.w * 0.5, cy - 7, c.w, 15, 7.5);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx - c.w * 0.16, cy - 8, 11, 0, Math.PI * 2);
      ctx.arc(cx + c.w * 0.14, cy - 6, 9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant rolling green hills along horizon
    ctx.fillStyle = '#4ADE80';
    ctx.beginPath();
    ctx.moveTo(0, horizonCy);
    ctx.quadraticCurveTo(95, horizonCy - 38, 200, horizonCy - 10);
    ctx.quadraticCurveTo(320, horizonCy - 46, 480, horizonCy - 8);
    ctx.lineTo(480, horizonCy);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#22C55E';
    ctx.beginPath();
    ctx.moveTo(0, horizonCy);
    ctx.quadraticCurveTo(140, horizonCy - 24, 275, horizonCy - 6);
    ctx.quadraticCurveTo(390, horizonCy - 26, 480, horizonCy - 4);
    ctx.lineTo(480, horizonCy);
    ctx.closePath();
    ctx.fill();

    // Lush green archery meadow floor
    const grassGrad = ctx.createLinearGradient(0, horizonCy, 0, STAGE_H);
    grassGrad.addColorStop(0, '#4ADE80');
    grassGrad.addColorStop(0.32, '#22C55E');
    grassGrad.addColorStop(1, '#15803D');
    ctx.fillStyle = grassGrad;
    ctx.fillRect(0, horizonCy, STAGE_W, STAGE_H - horizonCy);

    // Subtle sunlit grass bands & wildflowers
    ctx.fillStyle = 'rgba(134, 239, 172, 0.25)';
    ctx.fillRect(0, horizonCy + 18, STAGE_W, 14);
    ctx.fillRect(0, horizonCy + 56, STAGE_W, 20);

    const flowerCoords = [
      [-210, -78],
      [-120, -145],
      [-52, -94],
      [25, -138],
      [112, -112],
      [204, -142],
    ];
    for (let i = 0; i < flowerCoords.length; i += 1) {
      const [fx, fy] = flowerCoords[i];
      const cx = stage.toCanvasX(fx);
      const cy = stage.toCanvasY(fy);
      ctx.fillStyle = i % 2 === 0 ? '#FEF08A' : '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wooden fence across the mid-ground
    const fenceTopY = stage.toCanvasY(-32);
    const fenceBotY = stage.toCanvasY(-62);
    const rail1Y = fenceTopY + 7;
    const rail2Y = fenceTopY + 18;

    ctx.fillStyle = '#92400E';
    ctx.fillRect(0, rail1Y, STAGE_W, 4.5);
    ctx.fillRect(0, rail2Y, STAGE_W, 4.5);
    ctx.fillStyle = '#B45309';
    ctx.fillRect(0, rail1Y, STAGE_W, 1.5);
    ctx.fillRect(0, rail2Y, STAGE_W, 1.5);

    for (let px = 18; px < STAGE_W; px += 48) {
      ctx.fillStyle = '#78350F';
      roundRectPath(ctx, px - 4, fenceTopY, 8, fenceBotY - fenceTopY, 2);
      ctx.fill();
      ctx.fillStyle = '#B45309';
      roundRectPath(ctx, px - 3, fenceTopY + 1, 3, fenceBotY - fenceTopY - 2, 1);
      ctx.fill();
    }
  }

  function drawTarget(ctx, target) {
    if (!target.active) return;

    const cx = stage.toCanvasX(target.x);
    const cy = stage.toCanvasY(target.y);
    const s = target.spawnAnim;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);

    // Subtle glowing float halo
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.beginPath();
    ctx.arc(0, 0, TARGET_RADIUS + 4, 0, Math.PI * 2);
    ctx.fill();

    // Outer dark rim
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(0, 0, TARGET_RADIUS + 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Red-and-white concentric bullseye rings
    const ringsSpec = [
      { r: TARGET_RADIUS, color: '#EF4444' },
      { r: TARGET_RADIUS * 0.76, color: '#F8FAFC' },
      { r: TARGET_RADIUS * 0.52, color: '#EF4444' },
      { r: TARGET_RADIUS * 0.29, color: '#F8FAFC' },
      { r: TARGET_RADIUS * 0.13, color: '#DC2626' },
    ];
    for (let i = 0; i < ringsSpec.length; i += 1) {
      ctx.fillStyle = ringsSpec[i].color;
      ctx.beginPath();
      ctx.arc(0, 0, ringsSpec[i].r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp top-left shine dot
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.beginPath();
    ctx.ellipse(-6, -7, 4, 2.2, -0.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawArcher(ctx, aimAngle) {
    const cx = stage.toCanvasX(ARCHER_X);
    const cy = stage.toCanvasY(ARCHER_Y);
    const bowCx = stage.toCanvasX(BOW_X);
    const bowCy = stage.toCanvasY(BOW_Y);

    ctx.save();

    // Ground shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 20, 14, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(cx, cy);

    // Quiver with arrow fletchings behind back
    ctx.save();
    ctx.translate(-7, -4);
    ctx.rotate(-0.35);
    ctx.fillStyle = '#78350F';
    roundRectPath(ctx, -3, -8, 6, 15, 2);
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(-2, -12, 1.5, 4);
    ctx.fillRect(0.5, -13, 1.5, 5);
    ctx.restore();

    // Boots
    ctx.fillStyle = '#78350F';
    roundRectPath(ctx, -7, 13, 6.5, 6.5, 2);
    ctx.fill();
    roundRectPath(ctx, 1, 13, 6.5, 6.5, 2);
    ctx.fill();

    // Green tunic
    ctx.fillStyle = '#16A34A';
    ctx.strokeStyle = '#14532D';
    ctx.lineWidth = 1.4;
    roundRectPath(ctx, -8.5, -4, 17, 18, 4);
    ctx.fill();
    ctx.stroke();

    // Tunic collar & brown belt with gold buckle
    ctx.fillStyle = '#86EFAC';
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.lineTo(0, 1);
    ctx.lineTo(4, -4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#78350F';
    ctx.fillRect(-8, 6, 16, 3.2);
    ctx.fillStyle = '#FACC15';
    roundRectPath(ctx, -2.5, 5.5, 5, 4.2, 1);
    ctx.fill();

    // Head & golden hair bangs
    ctx.fillStyle = '#FED7AA';
    ctx.beginPath();
    ctx.arc(0, -10.5, 7.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(-6, -13);
    ctx.lineTo(-1, -10);
    ctx.lineTo(2, -13);
    ctx.lineTo(6.5, -10);
    ctx.lineTo(6, -16);
    ctx.lineTo(-6, -16);
    ctx.closePath();
    ctx.fill();

    // Eye looking right toward targets
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(3.5, -9.8, 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Pointed green hero cap streaming back to the left
    ctx.fillStyle = '#16A34A';
    ctx.strokeStyle = '#14532D';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-7, -14);
    ctx.quadraticCurveTo(-18, -14, -20, -8);
    ctx.quadraticCurveTo(-12, -10, -5, -12);
    ctx.arc(0, -13, 7.6, Math.PI * 0.9, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cap trim band
    ctx.fillStyle = '#A3E635';
    roundRectPath(ctx, -7, -15, 14, 2.8, 1.2);
    ctx.fill();

    ctx.restore();

    // Aimed curved bow & arrow arm rotated toward (aimX, aimY)
    ctx.save();
    ctx.translate(bowCx, bowCy);
    ctx.rotate(-aimAngle);

    const drawPull = (1 - bowRecoil) * 5;

    // Arm holding bow
    ctx.fillStyle = '#16A34A';
    roundRectPath(ctx, -2, -2.2, 13, 4.4, 2);
    ctx.fill();
    ctx.fillStyle = '#FED7AA';
    ctx.beginPath();
    ctx.arc(12, 0, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Bowstring
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.9)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(8, -14);
    ctx.lineTo(8 - drawPull, 0);
    ctx.lineTo(8, 14);
    ctx.stroke();

    // Curved golden-wood bow limbs
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(8, -14);
    ctx.quadraticCurveTo(18, 0, 8, 14);
    ctx.stroke();

    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(9, -12);
    ctx.quadraticCurveTo(17, 0, 9, 12);
    ctx.stroke();

    // Nocked glowing golden arrow tip ready on the bow
    if (bowRecoil < 0.3) {
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(8 - drawPull, 0);
      ctx.lineTo(20, 0);
      ctx.stroke();

      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(24, 0);
      ctx.lineTo(18, -3);
      ctx.lineTo(18, 3);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  function drawSightlineAndReticle(ctx, aimAngle) {
    const startX = stage.toCanvasX(BOW_X + Math.cos(aimAngle) * 20);
    const startY = stage.toCanvasY(BOW_Y + Math.sin(aimAngle) * 20);
    const retCx = stage.toCanvasX(aimX);
    const retCy = stage.toCanvasY(aimY);

    // Subtle dashed sightline from bow toward reticle
    ctx.save();
    ctx.setLineDash([5, 6]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(retCx, retCy);
    ctx.stroke();
    ctx.setLineDash([]);

    // High-contrast crosshair reticle at (aimX, aimY)
    ctx.translate(retCx, retCy);

    // Dark contrast halo
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 4; i += 1) {
      const a = i * Math.PI * 0.5;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(cosA * 7, sinA * 7);
      ctx.lineTo(cosA * 17, sinA * 17);
      ctx.stroke();
    }

    // Crisp bright inner reticle ring & ticks
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i += 1) {
      const a = i * Math.PI * 0.5;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(cosA * 7, sinA * 7);
      ctx.lineTo(cosA * 17, sinA * 17);
      ctx.stroke();
    }

    // Center dot
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(0, 0, 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawLightArrows(ctx) {
    for (let i = 0; i < arrows.length; i += 1) {
      const a = arrows[i];

      // Luminous golden light trail
      if (a.trail.length > 1) {
        ctx.save();
        ctx.lineCap = 'round';
        for (let j = 1; j < a.trail.length; j += 1) {
          const p0 = a.trail[j - 1];
          const p1 = a.trail[j];
          const alpha = (j / a.trail.length) * 0.72;
          ctx.strokeStyle = `rgba(250, 204, 21, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 1.5 + (j / a.trail.length) * 4;
          ctx.beginPath();
          ctx.moveTo(stage.toCanvasX(p0.x), stage.toCanvasY(p0.y));
          ctx.lineTo(stage.toCanvasX(p1.x), stage.toCanvasY(p1.y));
          ctx.stroke();
        }
        ctx.restore();
      }

      const cx = stage.toCanvasX(a.x);
      const cy = stage.toCanvasY(a.y);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-a.angle);

      // Soft outer glow around arrow
      ctx.fillStyle = 'rgba(254, 240, 138, 0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 18, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Shaft
      ctx.strokeStyle = '#FEF9C3';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();

      // Fletching
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-19, -3.5);
      ctx.lineTo(-10, 0);
      ctx.lineTo(-19, 3.5);
      ctx.closePath();
      ctx.fill();

      // Glowing golden arrowhead
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.lineTo(7, -4);
      ctx.lineTo(9, 0);
      ctx.lineTo(7, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }
  }

  function drawEffects(ctx) {
    for (let i = 0; i < rings.length; i += 1) {
      const r = rings[i];
      if (r.age < 0) continue;
      const p = clamp(r.age / r.duration, 0, 1);
      const alpha = 1 - p;
      const radius = 6 + p * r.maxRadius;

      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(0.8, r.lineWidth * (1 - p * 0.65));
      ctx.beginPath();
      ctx.arc(stage.toCanvasX(r.x), stage.toCanvasY(r.y), radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      const alpha = clamp(1 - p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(stage.toCanvasX(p.x), stage.toCanvasY(p.y), p.size * alpha + 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawCoordsPill(ctx) {
    const label = `X: ${Math.round(aimX)} · Y: ${Math.round(aimY)} · Hits: ${hits}`;
    ctx.save();
    ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    const textW = ctx.measureText(label).width;
    const pillW = Math.ceil(textW + 24);
    const pillH = 22;
    const pillX = 10;
    const pillY = 10;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, pillX, pillY, pillW, pillH, 11);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(pillX + 10, pillY + pillH * 0.5, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pillX + 17, pillY + pillH * 0.5 + 0.5);
    ctx.restore();
  }

  function render() {
    const ctx = stage.ctx;
    stage.clear();

    const aimAngle = getAimAngle();

    drawMeadowBackdrop(ctx, elapsedTime);

    for (let i = 0; i < targets.length; i += 1) {
      drawTarget(ctx, targets[i]);
    }

    drawSightlineAndReticle(ctx, aimAngle);
    drawArcher(ctx, aimAngle);
    drawLightArrows(ctx);
    drawEffects(ctx);

    drawCoordsPill(ctx);
    sfx?.drawHud?.(ctx);
  }

  function step(dt, elapsed) {
    if (destroyed) return;
    elapsedTime = elapsed;

    updateTargets(dt);
    updateAim(dt);
    updateArrows(dt);
    updateEffects(dt);
    render();
  }

  const unsubKeyDown = input.onKeyDown((key) => {
    if (destroyed) return;
    if (key === 'r') {
      reset();
      return;
    }
    if (key === 'space' || key === ' ') {
      fireLightArrow();
    }
  });

  const unsubClick = input.onClick((mx, my) => {
    if (destroyed) return;
    playerControlled = true;
    aimX = mx;
    aimY = my;
    lastMouseX = mx;
    lastMouseY = my;
    fireLightArrow();
  });

  reset();
  render();
  stage.startLoop(step);

  return {
    reset,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stage.stopLoop();
      unsubKeyDown();
      unsubClick();
      arrows.length = 0;
      rings.length = 0;
      particles.length = 0;
    },
  };
}
