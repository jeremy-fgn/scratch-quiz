import { STAGE_H, STAGE_W } from '../../engine/stage.js';
import { clamp, drawHero, drawThwomp, roundRectPath } from '../../engine/sprites.js';

const GROUND_Y = -130;
const HERO_HALF_H = 15;
const HERO_GROUND_Y = GROUND_Y + HERO_HALF_H; // -115
const HERO_SPAWN_X = -165;
const HERO_SPEED = 175;
const HERO_JUMP_VY = 395;
const HERO_GRAVITY = 1320;
const HERO_MIN_X = -222;
const HERO_MAX_X = 222;
const HERO_DEATH_DURATION = 0.85;

const THWOMP_X = 0;
const THWOMP_HOVER_Y = 96;
const THWOMP_FLOOR_Y = GROUND_Y + 39; // -91 (30px half-height + 9px bottom spikes)
const THWOMP_HOVER_DURATION = 1.0;
const THWOMP_SHAKE_DURATION = 0.55;
const THWOMP_SHAKE_AMP = 3.5;
const THWOMP_SLAM_STEPS = 10;
const THWOMP_SLAM_STEP_DT = 0.024; // 10 rapid steps = 0.24s descent
const THWOMP_GROUND_WAIT_DURATION = 0.85;
const THWOMP_RISE_SPEED = 138;

const CONTROL_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'a',
  'd',
  'w',
  'space',
  ' ',
]);

const PHASE_COLORS = ['#38BDF8', '#FBBF24', '#FF2442', '#34D399'];

/**
 * Mounts the Castle Thwomp Slam demo onto the shared 480x360 Scratch stage.
 */
export function mount(container, { stage, input, sfx }) {
  void container;

  let destroyed = false;
  let playerControlled = false;
  let shakeMag = 0;
  let shakeTime = 0;
  let shakeDuration = 0.28;
  let elapsedTime = 0;

  const particles = [];

  const hero = {
    x: HERO_SPAWN_X,
    y: HERO_GROUND_Y,
    vx: 0,
    vy: 0,
    facing: 1,
    scaleX: 1,
    scaleY: 1,
    onGround: true,
    dead: false,
    deadTimer: 0,
    coyote: 0,
    jumpBuf: 0,
    runTick: 0,
  };

  const thwomp = {
    x: THWOMP_X,
    y: THWOMP_HOVER_Y,
    scaleX: 1,
    scaleY: 1,
    state: 'HOVER', // 'HOVER' | 'SHAKE' | 'SLAM' | 'GROUND_WAIT' | 'RISE'
    timer: 0,
    bobPhase: 0,
    slamStep: 0,
    slamStepTimer: 0,
    mode: 'idle',
  };

  const ai = {
    targetSide: 1, // +1 = heading right (+165), -1 = heading left (-165)
    hopCooldown: 0.6,
  };

  function triggerShake(magnitude, duration) {
    shakeMag = Math.max(shakeMag, magnitude);
    shakeTime = duration;
    shakeDuration = duration;
  }

  function spawnDustWave(x, y) {
    for (let i = 0; i < 12; i += 1) {
      const dir = i < 6 ? -1 : 1;
      const idx = i % 6;
      particles.push({
        kind: 'dust',
        x: x + dir * (10 + idx * 5),
        y: y + 3,
        vx: dir * (70 + Math.random() * 115),
        vy: 22 + Math.random() * 58,
        radius: 4.5 + Math.random() * 3.5,
        life: 0,
        maxLife: 0.36 + Math.random() * 0.16,
      });
    }
  }

  function spawnImpactSparks(x, y) {
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
      const speed = 110 + Math.random() * 95;
      particles.push({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 3.5 + Math.random() * 2,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.12,
      });
    }
  }

  function respawnHero() {
    hero.x = HERO_SPAWN_X;
    hero.y = HERO_GROUND_Y;
    hero.vx = 0;
    hero.vy = 0;
    hero.facing = 1;
    hero.scaleX = 1;
    hero.scaleY = 1;
    hero.onGround = true;
    hero.dead = false;
    hero.deadTimer = 0;
    hero.coyote = 0;
    hero.jumpBuf = 0;
    hero.runTick = 0;
  }

  function reset() {
    if (destroyed) return;
    playerControlled = false;
    shakeMag = 0;
    shakeTime = 0;
    particles.length = 0;

    respawnHero();

    thwomp.x = THWOMP_X;
    thwomp.y = THWOMP_HOVER_Y;
    thwomp.scaleX = 1;
    thwomp.scaleY = 1;
    thwomp.state = 'HOVER';
    thwomp.timer = 0;
    thwomp.bobPhase = 0;
    thwomp.slamStep = 0;
    thwomp.slamStepTimer = 0;
    thwomp.mode = 'idle';

    ai.targetSide = 1;
    ai.hopCooldown = 0.6;
  }

  function killHero() {
    if (hero.dead) return;
    hero.dead = true;
    hero.deadTimer = HERO_DEATH_DURATION;
    hero.onGround = false;
    const knockDir = hero.x < thwomp.x ? -1 : 1;
    hero.vx = knockDir * 135;
    hero.vy = 215;
    hero.scaleX = 1.3;
    hero.scaleY = 0.65;
    triggerShake(4, 0.24);
    spawnImpactSparks(hero.x, hero.y);
    sfx?.emitHit?.();
  }

  function isCrossingSafe() {
    if (thwomp.state === 'HOVER') {
      return THWOMP_HOVER_DURATION - thwomp.timer > 0.28;
    }
    if (thwomp.state === 'RISE') {
      return thwomp.y > -48;
    }
    return false;
  }

  function computeAttractControls(dt) {
    ai.hopCooldown = Math.max(0, ai.hopCooldown - dt);

    const patrolX = ai.targetSide * 165;
    const dangerHalfW = 76;
    const heroInDangerZone = Math.abs(hero.x - THWOMP_X) < dangerHalfW;
    const safeToCross = isCrossingSafe();

    let desiredX = patrolX;
    let jump = false;

    if (!safeToCross && !heroInDangerZone) {
      // Wait respectfully outside the slam zone facing the Thwomp
      const waitSide = hero.x < THWOMP_X ? -1 : 1;
      desiredX = THWOMP_X + waitSide * 86;
    }

    const dx = desiredX - hero.x;
    let move = 0;
    if (Math.abs(dx) > 6) {
      move = Math.sign(dx);
    } else if (!safeToCross && !heroInDangerZone) {
      hero.facing = hero.x < THWOMP_X ? 1 : -1;
    } else if (Math.abs(hero.x - patrolX) <= 10) {
      ai.targetSide *= -1;
    }

    // Playful hop when reaching turnarounds or dashing beneath high Thwomp
    if (hero.onGround && ai.hopCooldown <= 0) {
      const atTurnaround = Math.abs(hero.x - patrolX) < 18;
      const safeMidDash = safeToCross && Math.abs(hero.x - THWOMP_X) > 34 && Math.abs(hero.x - THWOMP_X) < 70;
      if (atTurnaround || (safeMidDash && thwomp.state === 'HOVER')) {
        jump = true;
        ai.hopCooldown = 1.25;
      }
    }

    return { move, jump };
  }

  function isAnyControlKeyHeld() {
    for (const key of CONTROL_KEYS) {
      if (input.isKeyDown(key)) return true;
    }
    return false;
  }

  function updateHero(dt) {
    if (hero.dead) {
      hero.deadTimer -= dt;
      hero.vy -= HERO_GRAVITY * dt;
      hero.x = clamp(hero.x + hero.vx * dt, HERO_MIN_X, HERO_MAX_X);
      hero.y += hero.vy * dt;
      if (hero.y <= HERO_GROUND_Y) {
        hero.y = HERO_GROUND_Y;
        hero.vy = 0;
        hero.vx *= Math.pow(0.08, dt);
      }
      const spring = 1 - Math.exp(-14 * dt);
      hero.scaleX += (1 - hero.scaleX) * spring;
      hero.scaleY += (1 - hero.scaleY) * spring;

      if (hero.deadTimer <= 0) {
        respawnHero();
      }
      return;
    }

    if (!playerControlled && isAnyControlKeyHeld()) {
      playerControlled = true;
    }

    let move = 0;
    let wantsJump = false;

    if (playerControlled) {
      const right = input.isKeyDown('ArrowRight') || input.isKeyDown('d');
      const left = input.isKeyDown('ArrowLeft') || input.isKeyDown('a');
      move = (right ? 1 : 0) - (left ? 1 : 0);
      wantsJump = input.isKeyDown('space') || input.isKeyDown('ArrowUp') || input.isKeyDown('w');
    } else {
      const aiInput = computeAttractControls(dt);
      move = aiInput.move;
      wantsJump = aiInput.jump;
    }

    if (wantsJump) {
      hero.jumpBuf = 0.08;
    } else {
      hero.jumpBuf = Math.max(0, hero.jumpBuf - dt);
    }

    if (hero.onGround) {
      hero.coyote = 0.07;
    } else {
      hero.coyote = Math.max(0, hero.coyote - dt);
    }

    hero.vx = move * HERO_SPEED;
    if (move !== 0) {
      hero.facing = move > 0 ? 1 : -1;
    }

    if (hero.jumpBuf > 0 && hero.coyote > 0) {
      hero.vy = HERO_JUMP_VY;
      hero.onGround = false;
      hero.coyote = 0;
      hero.jumpBuf = 0;
      hero.scaleX = 0.82;
      hero.scaleY = 1.22;
      sfx?.emitJump?.();
    }

    hero.vy -= HERO_GRAVITY * dt;
    hero.x = clamp(hero.x + hero.vx * dt, HERO_MIN_X, HERO_MAX_X);
    hero.y += hero.vy * dt;

    if (hero.y <= HERO_GROUND_Y) {
      if (!hero.onGround && hero.vy < -110) {
        hero.scaleX = 1.22;
        hero.scaleY = 0.78;
      }
      hero.y = HERO_GROUND_Y;
      hero.vy = 0;
      hero.onGround = true;
    } else {
      hero.onGround = false;
    }

    const spring = 1 - Math.exp(-16 * dt);
    hero.scaleX += (1 - hero.scaleX) * spring;
    hero.scaleY += (1 - hero.scaleY) * spring;

    if (move !== 0 && hero.onGround) {
      hero.runTick += dt * 12;
    }
  }

  function updateThwomp(dt) {
    if (thwomp.state === 'HOVER') {
      thwomp.mode = 'idle';
      thwomp.timer += dt;
      thwomp.bobPhase += dt * 3.4;
      thwomp.x = THWOMP_X;
      thwomp.y = THWOMP_HOVER_Y + Math.sin(thwomp.bobPhase) * 3.5;

      if (thwomp.timer >= THWOMP_HOVER_DURATION) {
        thwomp.state = 'SHAKE';
        thwomp.timer = 0;
        thwomp.y = THWOMP_HOVER_Y;
        thwomp.mode = 'alert';
        sfx?.emitAlarm?.();
      }
    } else if (thwomp.state === 'SHAKE') {
      thwomp.mode = 'alert';
      thwomp.timer += dt;
      thwomp.x = THWOMP_X + Math.sin(thwomp.timer * 115) * THWOMP_SHAKE_AMP;
      thwomp.y = THWOMP_HOVER_Y;
      thwomp.scaleX = 0.92;
      thwomp.scaleY = 1.1;

      if (thwomp.timer >= THWOMP_SHAKE_DURATION) {
        thwomp.state = 'SLAM';
        thwomp.timer = 0;
        thwomp.slamStep = 0;
        thwomp.slamStepTimer = 0;
        thwomp.x = THWOMP_X;
        thwomp.mode = 'slam';
      }
    } else if (thwomp.state === 'SLAM') {
      thwomp.mode = 'slam';
      thwomp.slamStepTimer += dt;
      thwomp.scaleX = 0.92;
      thwomp.scaleY = 1.1;

      while (thwomp.slamStepTimer >= THWOMP_SLAM_STEP_DT && thwomp.state === 'SLAM') {
        thwomp.slamStepTimer -= THWOMP_SLAM_STEP_DT;
        thwomp.slamStep += 1;
        const progress = clamp(thwomp.slamStep / THWOMP_SLAM_STEPS, 0, 1);
        const eased = Math.pow(progress, 1.35);
        thwomp.y = THWOMP_HOVER_Y - (THWOMP_HOVER_Y - THWOMP_FLOOR_Y) * eased;

        if (thwomp.slamStep >= THWOMP_SLAM_STEPS) {
          thwomp.y = THWOMP_FLOOR_Y;
          thwomp.state = 'GROUND_WAIT';
          thwomp.timer = 0;
          thwomp.scaleX = 1.3;
          thwomp.scaleY = 0.74;
          triggerShake(5, 0.28);
          spawnDustWave(thwomp.x, GROUND_Y);
          sfx?.emitHit?.();
        }
      }
    } else if (thwomp.state === 'GROUND_WAIT') {
      thwomp.mode = 'slam';
      thwomp.timer += dt;
      thwomp.x = THWOMP_X;
      thwomp.y = THWOMP_FLOOR_Y;

      if (thwomp.timer >= THWOMP_GROUND_WAIT_DURATION) {
        thwomp.state = 'RISE';
        thwomp.timer = 0;
        thwomp.mode = 'idle';
      }
    } else if (thwomp.state === 'RISE') {
      thwomp.mode = 'idle';
      thwomp.y += THWOMP_RISE_SPEED * dt;
      thwomp.x = THWOMP_X + Math.sin(thwomp.y * 0.5) * 0.7;

      if (thwomp.y >= THWOMP_HOVER_Y) {
        thwomp.x = THWOMP_X;
        thwomp.y = THWOMP_HOVER_Y;
        thwomp.state = 'HOVER';
        thwomp.timer = 0;
        thwomp.bobPhase = 0;
      }
    }

    const spring = 1 - Math.exp(-15 * dt);
    thwomp.scaleX += (1 - thwomp.scaleX) * spring;
    thwomp.scaleY += (1 - thwomp.scaleY) * spring;

    if (
      !hero.dead &&
      (thwomp.state === 'SLAM' || thwomp.state === 'GROUND_WAIT') &&
      Math.abs(hero.x - thwomp.x) < 38 &&
      Math.abs(hero.y - thwomp.y) < 46
    ) {
      killHero();
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'dust') {
        p.vy -= 210 * dt;
        p.x += p.vx * dt;
        p.y = Math.max(GROUND_Y + 2, p.y + p.vy * dt);
        p.radius += 14 * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.pow(0.2, dt);
        p.vy *= Math.pow(0.2, dt);
      }
    }
  }

  function drawCastleBackdrop(ctx, elapsed) {
    const floorCanvasY = stage.toCanvasY(GROUND_Y);

    // Warm dark-slate castle wall gradient
    const wallGrad = ctx.createLinearGradient(0, 0, 0, floorCanvasY);
    wallGrad.addColorStop(0, '#12151f');
    wallGrad.addColorStop(0.55, '#1b1f2d');
    wallGrad.addColorStop(1, '#26232d');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, STAGE_W, floorCanvasY);

    // Brick wall courses
    const brickH = 22;
    const brickW = 48;
    const rows = Math.ceil(floorCanvasY / brickH);
    for (let r = 0; r < rows; r += 1) {
      const by = r * brickH;
      const offset = (r % 2) * (brickW * 0.5);
      for (let bx = -offset; bx < STAGE_W; bx += brickW) {
        const hash = ((r * 7 + Math.floor((bx + 48) / brickW) * 13) % 5);
        ctx.fillStyle = hash === 0 ? 'rgba(255,255,255,0.035)' : hash === 2 ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.015)';
        ctx.fillRect(bx + 1, by + 1, brickW - 2, brickH - 2);
      }
    }

    // Mortar lines
    ctx.strokeStyle = 'rgba(8, 10, 16, 0.6)';
    ctx.lineWidth = 1.2;
    for (let r = 0; r <= rows; r += 1) {
      const y = r * brickH;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(STAGE_W, y);
      ctx.stroke();
    }
    for (let r = 0; r < rows; r += 1) {
      const y0 = r * brickH;
      const y1 = Math.min(floorCanvasY, y0 + brickH);
      const offset = (r % 2) * (brickW * 0.5);
      for (let x = -offset; x < STAGE_W; x += brickW) {
        ctx.beginPath();
        ctx.moveTo(x, y0);
        ctx.lineTo(x, y1);
        ctx.stroke();
      }
    }

    // Three recessed dungeon stone arches
    const archCenters = [88, 240, 392];
    for (let i = 0; i < archCenters.length; i += 1) {
      const ax = archCenters[i];
      const archW = i === 1 ? 104 : 78;
      const archHalf = archW * 0.5;
      const archTopY = i === 1 ? 74 : 94;
      const archSpringY = archTopY + archHalf;

      // Stone arch rim
      ctx.fillStyle = '#2d3345';
      ctx.beginPath();
      ctx.arc(ax, archSpringY, archHalf + 7, Math.PI, 0);
      ctx.lineTo(ax + archHalf + 7, floorCanvasY);
      ctx.lineTo(ax - archHalf - 7, floorCanvasY);
      ctx.closePath();
      ctx.fill();

      // Deep recessed alcove
      const recessGrad = ctx.createLinearGradient(0, archTopY, 0, floorCanvasY);
      recessGrad.addColorStop(0, '#0a0d14');
      recessGrad.addColorStop(1, '#141824');
      ctx.fillStyle = recessGrad;
      ctx.beginPath();
      ctx.arc(ax, archSpringY, archHalf, Math.PI, 0);
      ctx.lineTo(ax + archHalf, floorCanvasY);
      ctx.lineTo(ax - archHalf, floorCanvasY);
      ctx.closePath();
      ctx.fill();

      // Iron grate bars inside upper arch
      ctx.save();
      ctx.beginPath();
      ctx.arc(ax, archSpringY, archHalf - 2, Math.PI, 0);
      ctx.lineTo(ax + archHalf - 2, floorCanvasY);
      ctx.lineTo(ax - archHalf + 2, floorCanvasY);
      ctx.closePath();
      ctx.clip();

      ctx.strokeStyle = 'rgba(71, 85, 105, 0.35)';
      ctx.lineWidth = 2;
      for (let gx = ax - archHalf + 14; gx < ax + archHalf - 6; gx += 14) {
        ctx.beginPath();
        ctx.moveTo(gx, archTopY);
        ctx.lineTo(gx, floorCanvasY);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(ax - archHalf, archSpringY + 26);
      ctx.lineTo(ax + archHalf, archSpringY + 26);
      ctx.stroke();
      ctx.restore();

      // Arch keystone outline
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ax, archSpringY, archHalf + 7, Math.PI, 0);
      ctx.stroke();
    }

    // Upper ceiling lintel & Thwomp anchor mount
    ctx.fillStyle = '#252b3b';
    ctx.fillRect(0, 0, STAGE_W, 18);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.moveTo(0, 18);
    ctx.lineTo(STAGE_W, 18);
    ctx.stroke();

    // Flickering wall torches on pillars between arches
    const torchXs = [164, 316];
    const torchY = 128;
    for (let i = 0; i < torchXs.length; i += 1) {
      const tx = torchXs[i];
      const flicker =
        Math.sin(elapsed * 13 + i * 2.1) * 0.5 +
        Math.sin(elapsed * 23 + i * 4.3) * 0.35 +
        Math.cos(elapsed * 9 + i) * 0.15;
      const glowR = 54 + flicker * 7;

      // Warm radial glow on brick wall
      const glow = ctx.createRadialGradient(tx, torchY - 8, 4, tx, torchY - 8, glowR);
      glow.addColorStop(0, 'rgba(251, 146, 60, 0.32)');
      glow.addColorStop(0.45, 'rgba(245, 158, 11, 0.12)');
      glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(tx, torchY - 8, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Iron wall bracket + wooden torch handle
      ctx.fillStyle = '#334155';
      roundRectPath(ctx, tx - 5, torchY + 5, 10, 6, 2);
      ctx.fill();
      ctx.fillStyle = '#78350f';
      roundRectPath(ctx, tx - 2.5, torchY - 4, 5, 18, 1.5);
      ctx.fill();

      // Animated flame layers
      const sway = flicker * 2.2;
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(tx - 6, torchY - 4);
      ctx.quadraticCurveTo(tx - 7, torchY - 15, tx + sway, torchY - 22 - flicker * 2.5);
      ctx.quadraticCurveTo(tx + 7, torchY - 15, tx + 6, torchY - 4);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(tx - 3.5, torchY - 4);
      ctx.quadraticCurveTo(tx - 4, torchY - 12, tx + sway * 0.7, torchY - 17 - flicker * 1.5);
      ctx.quadraticCurveTo(tx + 4, torchY - 12, tx + 3.5, torchY - 4);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(tx + sway * 0.3, torchY - 7, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Solid stone brick floor (GROUND_Y = -130 -> canvas y = 310..360)
    const floorGrad = ctx.createLinearGradient(0, floorCanvasY, 0, STAGE_H);
    floorGrad.addColorStop(0, '#475569');
    floorGrad.addColorStop(0.28, '#334155');
    floorGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorCanvasY, STAGE_W, STAGE_H - floorCanvasY);

    // Top stone slab lip
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, floorCanvasY, STAGE_W, 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(0, floorCanvasY, STAGE_W, 1.5);

    // Floor stone block seams
    const slabW = 40;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, floorCanvasY + 18);
    ctx.lineTo(STAGE_W, floorCanvasY + 18);
    ctx.moveTo(0, floorCanvasY + 35);
    ctx.lineTo(STAGE_W, floorCanvasY + 35);
    ctx.stroke();

    for (let x = 0; x <= STAGE_W; x += slabW) {
      ctx.beginPath();
      ctx.moveTo(x, floorCanvasY);
      ctx.lineTo(x, floorCanvasY + 18);
      ctx.moveTo(x + slabW * 0.5, floorCanvasY + 18);
      ctx.lineTo(x + slabW * 0.5, floorCanvasY + 35);
      ctx.moveTo(x + 8, floorCanvasY + 35);
      ctx.lineTo(x + 8, STAGE_H);
      ctx.stroke();
    }
  }

  function drawFloorShadows(ctx) {
    const floorY = stage.toCanvasY(GROUND_Y);

    // Dynamic shadow beneath Thwomp
    const thwompProximity = clamp(
      (THWOMP_HOVER_Y - thwomp.y) / (THWOMP_HOVER_Y - THWOMP_FLOOR_Y),
      0,
      1
    );
    const thwompRx = 22 + thwompProximity * 18;
    const thwompRy = 4 + thwompProximity * 2.5;
    const thwompAlpha = 0.24 + thwompProximity * 0.52;

    ctx.save();
    ctx.fillStyle = `rgba(2, 6, 23, ${thwompAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(stage.toCanvasX(thwomp.x), floorY + 2, thwompRx, thwompRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle shadow beneath Hero
    const heroHeight = Math.max(0, hero.y - HERO_GROUND_Y);
    const heroScale = clamp(1 - heroHeight / 90, 0.35, 1);
    ctx.fillStyle = `rgba(2, 6, 23, ${(0.36 * heroScale).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(stage.toCanvasX(hero.x), floorY + 2, 11 * heroScale, 3 * heroScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawParticles(ctx) {
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      const t = clamp(p.life / p.maxLife, 0, 1);
      const alpha = 1 - t;
      const cx = stage.toCanvasX(p.x);
      const cy = stage.toCanvasY(p.y);

      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.kind === 'dust') {
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(cx, cy, p.radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.translate(cx, cy);
        ctx.fillStyle = '#ff2442';
        ctx.beginPath();
        ctx.moveTo(p.radius * 1.4, 0);
        ctx.lineTo(0, p.radius * 0.65);
        ctx.lineTo(-p.radius * 1.4, 0);
        ctx.lineTo(0, -p.radius * 0.65);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fff1f2';
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 0.38, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function getActivePhaseIndex() {
    switch (thwomp.state) {
      case 'HOVER':
        return 0;
      case 'SHAKE':
        return 1;
      case 'SLAM':
      case 'GROUND_WAIT':
        return 2;
      case 'RISE':
      default:
        return 3;
    }
  }

  function drawPhaseDots(ctx) {
    const activeIdx = getActivePhaseIndex();
    const pillX = 10;
    const pillY = 10;
    const pillW = 68;
    const pillH = 22;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, pillX, pillY, pillW, pillH, 11);
    ctx.fill();
    ctx.stroke();

    for (let i = 0; i < 4; i += 1) {
      const cx = pillX + 13 + i * 14;
      const cy = pillY + pillH * 0.5;
      const active = i === activeIdx;

      if (active) {
        ctx.fillStyle = PHASE_COLORS[i];
        ctx.globalAlpha = 0.25;
        ctx.beginPath();
        ctx.arc(cx, cy, 6.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, 4.1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.34)';
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function render() {
    const ctx = stage.ctx;
    stage.clear();

    ctx.save();
    if (shakeTime > 0) {
      const decay = clamp(shakeTime / shakeDuration, 0, 1);
      const curMag = shakeMag * decay;
      const sx = (Math.random() * 2 - 1) * curMag;
      const sy = (Math.random() * 2 - 1) * curMag;
      ctx.translate(sx, sy);
    }

    drawCastleBackdrop(ctx, elapsedTime);
    drawFloorShadows(ctx);

    drawThwomp(ctx, stage.toCanvasX(thwomp.x), stage.toCanvasY(thwomp.y), {
      mode: thwomp.mode,
      scaleX: thwomp.scaleX,
      scaleY: thwomp.scaleY,
    });

    const heroPose = !hero.onGround
      ? 'jump'
      : Math.abs(hero.vx) > 5
        ? (Math.floor(hero.runTick) % 2 === 0 ? 'run1' : 'run2')
        : 'idle';

    const heroBlinkHidden = hero.dead && hero.deadTimer < 0.45 && Math.floor(hero.deadTimer * 20) % 2 === 0;
    if (!heroBlinkHidden) {
      drawHero(ctx, stage.toCanvasX(hero.x), stage.toCanvasY(hero.y), {
        pose: heroPose,
        dead: hero.dead,
        facing: hero.facing,
        scaleX: hero.scaleX,
        scaleY: hero.scaleY,
      });
    }

    drawParticles(ctx);
    ctx.restore();

    // Neutral phase dots (top-left) and visual SFX HUD (top-right)
    drawPhaseDots(ctx);
    sfx?.drawHud?.(ctx);
  }

  function step(dt, elapsed) {
    if (destroyed) return;
    elapsedTime = elapsed;

    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dt);
      if (shakeTime === 0) shakeMag = 0;
    }

    updateHero(dt);
    updateThwomp(dt);
    updateParticles(dt);
    render();
  }

  const unsubKeyDown = input.onKeyDown((key) => {
    if (destroyed) return;
    if (key === 'r') {
      reset();
      return;
    }
    if (CONTROL_KEYS.has(key)) {
      playerControlled = true;
    }
  });

  const unsubClick = input.onClick(() => {
    if (destroyed) return;
    playerControlled = true;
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
      particles.length = 0;
    },
  };
}
