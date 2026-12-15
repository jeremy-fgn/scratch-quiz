import { STAGE_H, STAGE_W } from '../../engine/stage.js';
import { clamp, drawHero, roundRectPath } from '../../engine/sprites.js';

const GROUND_Y = -130;
const HERO_SPAWN_X = -185;
const HERO_MIN_X = -220;
const HERO_MAX_X = 220;
const PLAYER_SPEED = 172;
const ATTRACT_SPEED = 118;
const PICKUP_COOLDOWN = 1.1;
const PEDESTAL_HEIGHT = 12;
const PICKUP_Y = GROUND_Y + 28; // -102, comfortably above stone pedestal

const CONTROL_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'a', 'd']);

const PICKUP_DEFS = [
  {
    id: 'red',
    x: -125,
    targetSize: 200,
    accent: '#EF4444',
    sparkColors: ['#EF4444', '#FCA5A5', '#FDE047', '#FFFFFF'],
  },
  {
    id: 'blue',
    x: 0,
    targetSize: 50,
    accent: '#38BDF8',
    sparkColors: ['#38BDF8', '#7DD3FC', '#BAE6FD', '#FFFFFF'],
  },
  {
    id: 'star',
    x: 125,
    targetSize: 100,
    accent: '#FACC15',
    sparkColors: ['#FACC15', '#FEF08A', '#F59E0B', '#FFFFFF'],
  },
];

function buildBackdrop(stage) {
  const offscreen = document.createElement('canvas');
  offscreen.width = STAGE_W;
  offscreen.height = STAGE_H;
  const ctx = offscreen.getContext('2d');

  const floorCy = stage.toCanvasY(GROUND_Y);

  // Sunny Overworld sky
  const skyGrad = ctx.createLinearGradient(0, 0, 0, floorCy);
  skyGrad.addColorStop(0, '#60A5FA');
  skyGrad.addColorStop(0.55, '#BAE6FD');
  skyGrad.addColorStop(1, '#F0F9FF');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Warm sun glow in upper-left sky
  const sunX = stage.toCanvasX(-180);
  const sunY = stage.toCanvasY(128);
  const sunHalo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 54);
  sunHalo.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
  sunHalo.addColorStop(0.45, 'rgba(253, 224, 71, 0.35)');
  sunHalo.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = sunHalo;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 54, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 17, 0, Math.PI * 2);
  ctx.fill();

  // Rolling Overworld hills
  const drawHill = (cx, rx, ry, fill, stroke) => {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, floorCy, rx, ry, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = stroke;
    ctx.stroke();
    ctx.restore();
  };

  drawHill(stage.toCanvasX(-130), 104, 76, '#4ADE80', '#16A34A');
  drawHill(stage.toCanvasX(135), 118, 84, '#4ADE80', '#16A34A');
  drawHill(stage.toCanvasX(5), 86, 54, '#86EFAC', '#22C55E');

  // Soil base below GROUND_Y = -130
  const floorH = STAGE_H - floorCy;
  ctx.fillStyle = '#92400E';
  ctx.fillRect(0, floorCy, STAGE_W, floorH);

  // Subtle soil pebbles
  ctx.fillStyle = 'rgba(120, 53, 15, 0.55)';
  for (let px = 14; px < STAGE_W; px += 34) {
    ctx.beginPath();
    ctx.ellipse(px, floorCy + 24 + (px % 3) * 7, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lush grassy floor strip
  ctx.fillStyle = '#16A34A';
  ctx.fillRect(0, floorCy, STAGE_W, 12);
  ctx.fillStyle = '#22C55E';
  ctx.fillRect(0, floorCy, STAGE_W, 8);
  ctx.fillStyle = '#86EFAC';
  ctx.fillRect(0, floorCy, STAGE_W, 2.5);

  // Scalloped grass edge overhangs
  ctx.fillStyle = '#16A34A';
  for (let gx = 6; gx < STAGE_W; gx += 18) {
    ctx.beginPath();
    ctx.arc(gx, floorCy + 11, 5, 0, Math.PI);
    ctx.fill();
  }

  // 3 stone pedestals at x = -125, 0, +125
  for (let i = 0; i < PICKUP_DEFS.length; i += 1) {
    const px = stage.toCanvasX(PICKUP_DEFS[i].x);
    const pw = 36;
    const ph = PEDESTAL_HEIGHT;
    const left = px - pw * 0.5;
    const top = floorCy - ph;

    // Pedestal base shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
    roundRectPath(ctx, left - 2, floorCy - 2, pw + 4, 4, 2);
    ctx.fill();

    // Stone slab
    const stoneGrad = ctx.createLinearGradient(left, top, left, floorCy);
    stoneGrad.addColorStop(0, '#CBD5E1');
    stoneGrad.addColorStop(0.4, '#94A3B8');
    stoneGrad.addColorStop(1, '#64748B');
    ctx.fillStyle = stoneGrad;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, left, top, pw, ph, 3);
    ctx.fill();
    ctx.stroke();

    // Top highlight rim
    ctx.fillStyle = 'rgba(248, 250, 252, 0.55)';
    ctx.fillRect(left + 3, top + 1.5, pw - 6, 2);
  }

  return offscreen;
}

function drawCloud(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(-16, 4, 11, Math.PI * 0.5, Math.PI * 1.55);
  ctx.arc(-4, -4, 14, Math.PI * 1.05, Math.PI * 1.9);
  ctx.arc(12, -1, 12, Math.PI * 1.2, Math.PI * 0.35);
  ctx.arc(19, 5, 9, Math.PI * 1.6, Math.PI * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawMushroom(ctx, x, y, capColor, spotColor, scale, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha *= alpha;

  // Stem
  ctx.fillStyle = '#FEF3C7';
  ctx.strokeStyle = '#92400E';
  ctx.lineWidth = 1.4;
  roundRectPath(ctx, -6.5, 1, 13, 10.5, 4);
  ctx.fill();
  ctx.stroke();

  // Stem eyes
  ctx.fillStyle = '#1E293B';
  roundRectPath(ctx, -3.5, 3.5, 2, 4.2, 1);
  ctx.fill();
  roundRectPath(ctx, 1.5, 3.5, 2, 4.2, 1);
  ctx.fill();

  // Cap dome
  ctx.fillStyle = capColor;
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-13, 2);
  ctx.bezierCurveTo(-14, -12, 14, -12, 13, 2);
  ctx.quadraticCurveTo(0, 4, -13, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cap spots
  ctx.fillStyle = spotColor;
  ctx.beginPath();
  ctx.arc(0, -5.5, 3.6, 0, Math.PI * 2);
  ctx.arc(-7.8, -2.2, 2.5, 0, Math.PI * 2);
  ctx.arc(7.8, -2.2, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawStar(ctx, x, y, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha *= alpha;

  const outerR = 13.5;
  const innerR = 6;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI * 0.5 + (i * Math.PI) / 5;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  const grad = ctx.createRadialGradient(-2, -3, 2, 0, 0, outerR);
  grad.addColorStop(0, '#FEF9C3');
  grad.addColorStop(0.55, '#FACC15');
  grad.addColorStop(1, '#EAB308');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#92400E';
  ctx.lineWidth = 1.5;
  ctx.fill();
  ctx.stroke();

  // Eyes
  ctx.fillStyle = '#1E293B';
  roundRectPath(ctx, -3.5, -3, 2, 4.5, 1);
  ctx.fill();
  roundRectPath(ctx, 1.5, -3, 2, 4.5, 1);
  ctx.fill();

  ctx.restore();
}

function drawSizePill(ctx, size) {
  const pct = Math.round(size);
  const text = `Size: ${pct}%`;

  ctx.save();
  ctx.font = '700 11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  const textWidth = ctx.measureText(text).width;
  const pillW = Math.ceil(textWidth + 24);
  const pillH = 24;
  const pillX = 10;
  const pillY = 10;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, pillX, pillY, pillW, pillH, 12);
  ctx.fill();
  ctx.stroke();

  const dotColor = pct > 125 ? '#EF4444' : pct < 75 ? '#38BDF8' : '#FACC15';
  ctx.fillStyle = dotColor;
  ctx.beginPath();
  ctx.arc(pillX + 11, pillY + pillH * 0.5, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#F8FAFC';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, pillX + 19, pillY + pillH * 0.5 + 0.5);
  ctx.restore();
}

/**
 * Mounts the Power-Up Growth demo onto the shared 480x360 Scratch stage.
 */
export function mount(container, { stage, input, sfx }) {
  void container;

  let destroyed = false;
  let elapsed = 0;
  let playerControlled = false;

  const backdrop = buildBackdrop(stage);
  const clouds = [
    { x: -120, y: 128, scale: 0.9, speed: 6.5 },
    { x: 45, y: 144, scale: 0.72, speed: 4.5 },
    { x: 185, y: 118, scale: 1.0, speed: 7.5 },
  ];
  const sparkles = [];

  const pickups = PICKUP_DEFS.map((def, index) => ({
    ...def,
    bobOffset: index * 1.4,
    cooldown: 0,
    popTimer: 0,
  }));

  const hero = {
    x: HERO_SPAWN_X,
    y: GROUND_Y + 15,
    facing: 1,
    size: 100,
    targetSize: 100,
    pose: 'idle',
    runTick: 0,
  };

  const attract = {
    stepIndex: 0, // 0: Red, 1: Blue, 2: Star, 3: Exit right
    pauseTimer: 0,
  };

  function spawnBurstSparkles(x, y, colors) {
    for (let i = 0; i < 16; i += 1) {
      const angle = (i / 16) * Math.PI * 2 + Math.random() * 0.25;
      const speed = 65 + Math.random() * 95;
      sparkles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed + 25,
        size: 2.8 + Math.random() * 2.6,
        color: colors[i % colors.length],
        age: 0,
        duration: 0.48 + Math.random() * 0.22,
      });
    }
  }

  function triggerPickup(pickup) {
    pickup.cooldown = PICKUP_COOLDOWN;
    pickup.popTimer = 0.28;
    hero.targetSize = pickup.targetSize;

    if (pickup.id === 'star') {
      hero.size = 100;
      sfx?.emitCoin?.();
    } else if (pickup.id === 'red') {
      sfx?.emitChime?.();
    } else if (pickup.id === 'blue') {
      sfx?.emitCustom?.('♪ Shrink', '#38BDF8');
    }

    spawnBurstSparkles(pickup.x, PICKUP_Y, pickup.sparkColors);
  }

  function isPlayerMovementDown() {
    return (
      input.isKeyDown('ArrowLeft') ||
      input.isKeyDown('ArrowRight') ||
      input.isKeyDown('a') ||
      input.isKeyDown('d')
    );
  }

  function reset() {
    playerControlled = false;
    hero.x = HERO_SPAWN_X;
    hero.size = 100;
    hero.targetSize = 100;
    hero.y = GROUND_Y + 15 * (hero.size / 100);
    hero.facing = 1;
    hero.pose = 'idle';
    hero.runTick = 0;

    attract.stepIndex = 0;
    attract.pauseTimer = 0;

    for (let i = 0; i < pickups.length; i += 1) {
      pickups[i].cooldown = 0;
      pickups[i].popTimer = 0;
    }
    sparkles.length = 0;
    sfx?.clear?.();
  }

  const unsubKeyDown = input.onKeyDown((key) => {
    if (destroyed) return;
    if (CONTROL_KEYS.has(key)) {
      playerControlled = true;
    } else if (key === 'r') {
      reset();
    }
  });

  const unsubClick = input.onClick((mx, my) => {
    if (destroyed) return;
    for (let i = 0; i < pickups.length; i += 1) {
      const p = pickups[i];
      if (Math.hypot(mx - p.x, my - (PICKUP_Y - 2)) <= 30) {
        triggerPickup(p);
        break;
      }
    }
  });

  function update(dt) {
    elapsed += dt;

    if (!playerControlled && isPlayerMovementDown()) {
      playerControlled = true;
    }

    for (let i = 0; i < clouds.length; i += 1) {
      const c = clouds[i];
      c.x += c.speed * dt;
      if (c.x > 290) c.x = -290;
    }

    for (let i = 0; i < pickups.length; i += 1) {
      const p = pickups[i];
      p.cooldown = Math.max(0, p.cooldown - dt);
      p.popTimer = Math.max(0, p.popTimer - dt);
    }

    let moving = false;

    if (playerControlled) {
      const right = input.isKeyDown('ArrowRight') || input.isKeyDown('d');
      const left = input.isKeyDown('ArrowLeft') || input.isKeyDown('a');
      const dir = (right ? 1 : 0) - (left ? 1 : 0);

      if (dir !== 0) {
        moving = true;
        hero.facing = dir;
        hero.x = clamp(hero.x + dir * PLAYER_SPEED * dt, HERO_MIN_X, HERO_MAX_X);
      }

      // Check pickup collisions for player
      for (let i = 0; i < pickups.length; i += 1) {
        const p = pickups[i];
        if (p.cooldown <= 0 && Math.abs(hero.x - p.x) < 20) {
          triggerPickup(p);
        }
      }
    } else {
      // Attract Mode: Red -> Blue -> Star in sequence, then exit right & re-enter left
      if (attract.pauseTimer > 0) {
        attract.pauseTimer = Math.max(0, attract.pauseTimer - dt);
      } else {
        moving = true;
        hero.facing = 1;
        hero.x += ATTRACT_SPEED * dt;

        if (attract.stepIndex < pickups.length) {
          const targetPickup = pickups[attract.stepIndex];
          if (hero.x >= targetPickup.x) {
            hero.x = targetPickup.x;
            if (targetPickup.cooldown <= 0) {
              triggerPickup(targetPickup);
            }
            attract.stepIndex += 1;
            attract.pauseTimer = 0.72;
            moving = false;
          }
        } else if (hero.x > 268) {
          hero.x = -268;
          attract.stepIndex = 0;
        }
      }
    }

    // Smoothly ease hero size toward targetSize
    const diff = hero.targetSize - hero.size;
    if (Math.abs(diff) < 0.25) {
      hero.size = hero.targetSize;
    } else {
      hero.size += diff * (1 - Math.exp(-9.5 * dt));
    }

    // Keep feet anchored on GROUND_Y = -130 as size scales
    hero.y = GROUND_Y + 15 * (hero.size / 100);

    if (moving) {
      hero.runTick += dt * 11;
      hero.pose = Math.floor(hero.runTick) % 2 === 0 ? 'run1' : 'run2';
    } else {
      hero.pose = 'idle';
    }

    // Update burst sparkles
    for (let i = sparkles.length - 1; i >= 0; i -= 1) {
      const sp = sparkles[i];
      sp.age += dt;
      if (sp.age >= sp.duration) {
        sparkles.splice(i, 1);
        continue;
      }
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy -= 170 * dt;
      sp.vx *= Math.exp(-2.8 * dt);
    }
  }

  function render() {
    const { ctx } = stage;
    ctx.drawImage(backdrop, 0, 0);

    for (let i = 0; i < clouds.length; i += 1) {
      const c = clouds[i];
      const bob = Math.sin(elapsed * 0.65 + i * 1.9) * 1.4;
      drawCloud(ctx, stage.toCanvasX(c.x), stage.toCanvasY(c.y + bob), c.scale);
    }

    // Draw the 3 pickups bobbing above their pedestals
    for (let i = 0; i < pickups.length; i += 1) {
      const p = pickups[i];
      const bobY = Math.sin(elapsed * 3.1 + p.bobOffset) * 3.5;
      const cx = stage.toCanvasX(p.x);
      const cy = stage.toCanvasY(PICKUP_Y + bobY);
      const alpha = p.cooldown > 0 ? 0.36 : 1;
      const pop = p.popTimer > 0 ? 1 + (p.popTimer / 0.28) * 0.22 : 1;

      // Subtle glow ring under active pickup
      if (p.cooldown <= 0) {
        ctx.save();
        ctx.globalAlpha = 0.22 + 0.08 * Math.sin(elapsed * 4 + p.bobOffset);
        ctx.fillStyle = p.accent;
        ctx.beginPath();
        ctx.arc(cx, cy, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        // Cooldown recharge indicator arc on pedestal
        const progress = 1 - p.cooldown / PICKUP_COOLDOWN;
        ctx.save();
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        ctx.arc(
          cx,
          stage.toCanvasY(GROUND_Y + PEDESTAL_HEIGHT + 4),
          7,
          -Math.PI * 0.5,
          -Math.PI * 0.5 + progress * Math.PI * 2,
        );
        ctx.stroke();
        ctx.restore();
      }

      if (p.id === 'red') {
        drawMushroom(ctx, cx, cy, '#EF4444', '#FFFFFF', 1.05 * pop, alpha);
      } else if (p.id === 'blue') {
        drawMushroom(ctx, cx, cy, '#0EA5E9', '#E0F2FE', 0.84 * pop, alpha);
      } else {
        drawStar(ctx, cx, cy, alpha);
      }
    }

    // Ground shadow under hero scaled proportionally
    const heroScale = hero.size / 100;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
    ctx.beginPath();
    ctx.ellipse(
      stage.toCanvasX(hero.x),
      stage.toCanvasY(GROUND_Y - 1),
      11 * heroScale,
      3 * clamp(heroScale, 0.7, 1.4),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();

    // Hero sprite
    drawHero(ctx, stage.toCanvasX(hero.x), stage.toCanvasY(hero.y), {
      pose: hero.pose,
      facing: hero.facing,
      scale: heroScale,
    });

    // Sparkle bursts
    for (let i = 0; i < sparkles.length; i += 1) {
      const sp = sparkles[i];
      const life = clamp(1 - sp.age / sp.duration, 0, 1);
      const sx = stage.toCanvasX(sp.x);
      const sy = stage.toCanvasY(sp.y);
      const r = sp.size * (0.4 + life * 0.8);

      ctx.save();
      ctx.globalAlpha = life;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r * 1.4);
      ctx.lineTo(sx + r * 0.45, sy - r * 0.45);
      ctx.lineTo(sx + r * 1.4, sy);
      ctx.lineTo(sx + r * 0.45, sy + r * 0.45);
      ctx.lineTo(sx, sy + r * 1.4);
      ctx.lineTo(sx - r * 0.45, sy + r * 0.45);
      ctx.lineTo(sx - r * 1.4, sy);
      ctx.lineTo(sx - r * 0.45, sy - r * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawSizePill(ctx, hero.size);
    sfx?.drawHud?.(ctx);
  }

  reset();

  stage.startLoop((dt) => {
    if (destroyed) return;
    update(dt);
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
      sparkles.length = 0;
    },
  };
}
