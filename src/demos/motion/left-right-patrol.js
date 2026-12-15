import { STAGE_H, STAGE_W } from '../../engine/stage.js';
import { clamp, drawGoomba, roundRectPath } from '../../engine/sprites.js';

const GROUND_Y = -130;
const GOOMBA_Y = -114;
const PATROL_SPEED = 115;
const BOUNCE_BOUND_X = 218;
const WALK_PHASE_RATE = 7.5;

function buildBackdrop(stage) {
  const offscreen = document.createElement('canvas');
  offscreen.width = STAGE_W;
  offscreen.height = STAGE_H;
  const ctx = offscreen.getContext('2d');

  // Bright Super Mario Overworld sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, stage.toCanvasY(GROUND_Y));
  skyGrad.addColorStop(0, '#7DD3FC');
  skyGrad.addColorStop(1, '#E0F2FE');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Distant green hills (behind)
  const floorCy = stage.toCanvasY(GROUND_Y);
  const drawHill = (cx, radiusX, radiusY, fill, stroke, spotColor) => {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, floorCy, radiusX, radiusY, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = stroke;
    ctx.stroke();

    // Classic Overworld hill shading spots
    ctx.fillStyle = spotColor;
    ctx.beginPath();
    ctx.ellipse(cx - radiusX * 0.28, floorCy - radiusY * 0.42, radiusX * 0.11, radiusY * 0.14, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + radiusX * 0.22, floorCy - radiusY * 0.28, radiusX * 0.08, radiusY * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawHill(stage.toCanvasX(-150), 96, 86, '#22C55E', '#15803D', 'rgba(21, 128, 61, 0.28)');
  drawHill(stage.toCanvasX(145), 110, 96, '#22C55E', '#15803D', 'rgba(21, 128, 61, 0.28)');
  drawHill(stage.toCanvasX(10), 84, 60, '#4ADE80', '#16A34A', 'rgba(22, 163, 74, 0.24)');

  // Solid Mario brick floor below GROUND_Y = -130
  const floorH = STAGE_H - floorCy;
  ctx.fillStyle = '#B45309';
  ctx.fillRect(0, floorCy, STAGE_W, floorH);

  const brickW = 30;
  const brickH = Math.ceil(floorH / 2);
  ctx.lineWidth = 2;

  for (let row = 0; row < 2; row += 1) {
    const by = floorCy + row * brickH;
    const offset = row % 2 === 1 ? -brickW * 0.5 : 0;
    for (let bx = offset; bx < STAGE_W; bx += brickW) {
      ctx.fillStyle = row === 0 ? '#C2611A' : '#9A4311';
      ctx.fillRect(bx + 1, by + 1, brickW - 2, brickH - 2);

      // Top & left sunlit bevel
      ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
      ctx.fillRect(bx + 2, by + 2, brickW - 4, 3);
      ctx.fillRect(bx + 2, by + 2, 2.5, brickH - 4);

      // Bottom & right mortar shadow
      ctx.fillStyle = 'rgba(69, 26, 3, 0.55)';
      ctx.fillRect(bx + 1, by + brickH - 3, brickW - 2, 2);
      ctx.fillRect(bx + brickW - 3, by + 1, 2, brickH - 2);
    }
  }

  // Crisp brick floor top edge
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(0, floorCy, STAGE_W, 2.5);
  ctx.fillStyle = '#451A03';
  ctx.fillRect(0, floorCy + 2.5, STAGE_W, 1.5);

  return offscreen;
}

function drawCloud(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.9)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(-18, 4, 12, Math.PI * 0.5, Math.PI * 1.55);
  ctx.arc(-5, -5, 15, Math.PI * 1.05, Math.PI * 1.9);
  ctx.arc(13, -2, 13, Math.PI * 1.2, Math.PI * 0.35);
  ctx.arc(20, 5, 10, Math.PI * 1.6, Math.PI * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawEdgeBumpers(ctx, stage, leftFlash, rightFlash) {
  const floorCy = stage.toCanvasY(GROUND_Y);
  const topCy = stage.toCanvasY(GROUND_Y + 62);

  const drawSide = (isLeft, flash) => {
    const x = isLeft ? 0 : STAGE_W - 6;
    const glowAlpha = clamp(flash, 0, 1);

    ctx.save();
    // Subtle bumper rail at -240 / +240
    ctx.fillStyle = glowAlpha > 0.01
      ? `rgba(76, 151, 255, ${(0.28 + glowAlpha * 0.62).toFixed(3)})`
      : 'rgba(15, 23, 42, 0.16)';
    roundRectPath(ctx, x + (isLeft ? 1 : 0), topCy, 5, floorCy - topCy, 2.5);
    ctx.fill();

    // Small inward tick marks
    const tickX = isLeft ? 6 : STAGE_W - 10;
    ctx.strokeStyle = glowAlpha > 0.01
      ? `rgba(76, 151, 255, ${(0.4 + glowAlpha * 0.6).toFixed(3)})`
      : 'rgba(15, 23, 42, 0.22)';
    ctx.lineWidth = 1.5;
    for (let y = topCy + 8; y < floorCy - 6; y += 14) {
      ctx.beginPath();
      ctx.moveTo(tickX, y);
      ctx.lineTo(tickX + 4, y);
      ctx.stroke();
    }

    if (glowAlpha > 0.01) {
      const gradX = isLeft ? 0 : STAGE_W;
      const grad = ctx.createRadialGradient(
        gradX,
        stage.toCanvasY(GOOMBA_Y),
        2,
        gradX,
        stage.toCanvasY(GOOMBA_Y),
        42,
      );
      grad.addColorStop(0, `rgba(76, 151, 255, ${(glowAlpha * 0.45).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(76, 151, 255, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(isLeft ? 0 : STAGE_W - 44, topCy - 10, 44, floorCy - topCy + 16);
    }
    ctx.restore();
  };

  drawSide(true, leftFlash);
  drawSide(false, rightFlash);
}

function drawStatusPill(ctx, direction, spinBugMode) {
  const modeLabel = spinBugMode ? 'Spin' : 'Flip';
  const text = `${direction}° · Mode: ${modeLabel}`;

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

  ctx.fillStyle = spinBugMode ? '#F97316' : '#4C97FF';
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
 * Mounts the Left-Right Patrol demo onto the shared 480x360 Scratch stage.
 */
export function mount(container, { stage, input, sfx }) {
  void container;

  let destroyed = false;
  let elapsed = 0;
  let leftBumperFlash = 0;
  let rightBumperFlash = 0;

  const backdrop = buildBackdrop(stage);
  const clouds = [
    { x: -165, y: 122, scale: 0.95, speed: 8 },
    { x: 15, y: 140, scale: 0.78, speed: 5.5 },
    { x: 170, y: 112, scale: 1.08, speed: 9.5 },
  ];
  const dustPuffs = [];

  const goomba = {
    x: 0,
    y: GOOMBA_Y,
    direction: 90,
    walkTick: 0,
    spinBugMode: false,
  };

  function spawnDustPuff(edgeX, inwardSign) {
    for (let i = 0; i < 7; i += 1) {
      const spread = (i - 3) * 0.22;
      const speed = 42 + Math.random() * 48;
      dustPuffs.push({
        x: edgeX + inwardSign * 12,
        y: GROUND_Y + 4 + Math.random() * 8,
        vx: inwardSign * Math.cos(spread) * speed,
        vy: 28 + Math.random() * 42,
        radius: 3.5 + Math.random() * 3.5,
        age: 0,
        duration: 0.36 + Math.random() * 0.16,
      });
    }
  }

  function toggleMode() {
    goomba.spinBugMode = !goomba.spinBugMode;
  }

  function reset() {
    goomba.x = 0;
    goomba.y = GOOMBA_Y;
    goomba.direction = 90;
    goomba.walkTick = 0;
    goomba.spinBugMode = false;
    leftBumperFlash = 0;
    rightBumperFlash = 0;
    dustPuffs.length = 0;
    sfx?.clear?.();
  }

  const unsubKeyDown = input.onKeyDown((key) => {
    if (destroyed) return;
    if (key === 'space' || key === ' ') {
      toggleMode();
    } else if (key === 'r') {
      reset();
    }
  });

  const unsubClick = input.onClick(() => {
    if (destroyed) return;
    toggleMode();
  });

  function update(dt) {
    elapsed += dt;
    leftBumperFlash = Math.max(0, leftBumperFlash - dt * 2.6);
    rightBumperFlash = Math.max(0, rightBumperFlash - dt * 2.6);

    for (let i = 0; i < clouds.length; i += 1) {
      const c = clouds[i];
      c.x += c.speed * dt;
      if (c.x > 290) c.x = -290;
    }

    const dirSign = goomba.direction < 0 ? -1 : 1;
    goomba.x += dirSign * PATROL_SPEED * dt;
    goomba.walkTick += dt * WALK_PHASE_RATE;

    if (goomba.x >= BOUNCE_BOUND_X) {
      goomba.x = BOUNCE_BOUND_X - (goomba.x - BOUNCE_BOUND_X);
      goomba.direction = -90;
      rightBumperFlash = 1;
      spawnDustPuff(240, -1);
      sfx?.emitCustom?.('↔ Bounce', '#4C97FF');
    } else if (goomba.x <= -BOUNCE_BOUND_X) {
      goomba.x = -BOUNCE_BOUND_X + (-BOUNCE_BOUND_X - goomba.x);
      goomba.direction = 90;
      leftBumperFlash = 1;
      spawnDustPuff(-240, 1);
      sfx?.emitCustom?.('↔ Bounce', '#4C97FF');
    }

    for (let i = dustPuffs.length - 1; i >= 0; i -= 1) {
      const p = dustPuffs[i];
      p.age += dt;
      if (p.age >= p.duration) {
        dustPuffs.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-4.5 * dt);
      p.vy -= 140 * dt;
    }
  }

  function render() {
    const { ctx } = stage;
    ctx.drawImage(backdrop, 0, 0);

    for (let i = 0; i < clouds.length; i += 1) {
      const c = clouds[i];
      const bobY = Math.sin(elapsed * 0.7 + i * 2) * 1.5;
      drawCloud(ctx, stage.toCanvasX(c.x), stage.toCanvasY(c.y + bobY), c.scale);
    }

    drawEdgeBumpers(ctx, stage, leftBumperFlash, rightBumperFlash);

    // Subtle ground shadow under Goomba
    ctx.save();
    ctx.fillStyle = 'rgba(69, 26, 3, 0.26)';
    ctx.beginPath();
    ctx.ellipse(
      stage.toCanvasX(goomba.x),
      stage.toCanvasY(GROUND_Y - 1),
      15,
      3.5,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();

    // Dust puffs on bounce
    for (let i = 0; i < dustPuffs.length; i += 1) {
      const p = dustPuffs[i];
      const life = clamp(1 - p.age / p.duration, 0, 1);
      ctx.save();
      ctx.globalAlpha = life * 0.85;
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.arc(
        stage.toCanvasX(p.x),
        stage.toCanvasY(p.y),
        p.radius * (0.7 + (1 - life) * 0.6),
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.restore();
    }

    const phase = Math.floor(goomba.walkTick) % 2 === 0 ? 1 : 2;
    const goombaCx = stage.toCanvasX(goomba.x);
    const goombaCy = stage.toCanvasY(goomba.y);

    if (goomba.spinBugMode) {
      drawGoomba(ctx, goombaCx, goombaCy, {
        phase,
        direction: goomba.direction,
      });
    } else {
      drawGoomba(ctx, goombaCx, goombaCy, {
        phase,
        facing: goomba.direction < 0 ? -1 : 1,
      });
    }

    drawStatusPill(ctx, goomba.direction, goomba.spinBugMode);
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
      dustPuffs.length = 0;
    },
  };
}
