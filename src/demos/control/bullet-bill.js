import { STAGE_H, STAGE_W } from '../../engine/stage.js';
import { clamp, drawHero, roundRectPath } from '../../engine/sprites.js';

const GROUND_Y = -130;
const HERO_X = -135;
const HERO_HALF_H = 15;
const HERO_GROUND_Y = GROUND_Y + HERO_HALF_H; // -115
const HERO_JUMP_VY = 425;
const HERO_GRAVITY = 1320;
const HERO_DEATH_DURATION = 0.65;

const BLASTER_X = 205;
const BLASTER_Y = -98;
const BILL_SPAWN_X = 180;
const BILL_Y = -104;
const BILL_SPEED = 175;
const BILL_DESPAWN_X = -228;
const SPAWN_INTERVAL = 0.95;

const JUMP_KEYS = new Set(['space', ' ', 'ArrowUp', 'w']);

/**
 * Mounts the Bill Blaster clone-spawning demo onto the shared 480x360 Scratch stage.
 */
export function mount(container, { stage, input, sfx }) {
  void container;

  let destroyed = false;
  let playerControlled = false;
  let elapsedTime = 0;
  let spawnTimer = 0;
  let recoilOffset = 0;
  let muzzleFlash = 0;

  const bullets = [];
  const particles = [];

  const hero = {
    x: HERO_X,
    y: HERO_GROUND_Y,
    vy: 0,
    scaleX: 1,
    scaleY: 1,
    onGround: true,
    dead: false,
    deadTimer: 0,
    invulnTimer: 0,
    jumpBuf: 0,
  };

  function spawnMuzzleSmoke(x, y) {
    for (let i = 0; i < 8; i += 1) {
      const spread = (Math.random() - 0.5) * 1.1;
      const speed = 40 + Math.random() * 65;
      particles.push({
        kind: 'smoke',
        x: x + (Math.random() - 0.5) * 6,
        y: y + (Math.random() - 0.5) * 10,
        vx: -Math.cos(spread) * speed,
        vy: Math.sin(spread) * speed * 0.6 + 18,
        radius: 5 + Math.random() * 4.5,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.18,
        color: i % 2 === 0 ? '#E2E8F0' : '#94A3B8',
      });
    }
  }

  function spawnPopCloud(x, y) {
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const speed = 35 + Math.random() * 65;
      particles.push({
        kind: 'smoke',
        x: x + Math.cos(angle) * 4,
        y: y + Math.sin(angle) * 4,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed + 10,
        radius: 5.5 + Math.random() * 4,
        life: 0,
        maxLife: 0.32 + Math.random() * 0.16,
        color: i % 3 === 0 ? '#F8FAFC' : '#CBD5E1',
      });
    }
  }

  function spawnHitSparks(x, y) {
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const speed = 75 + Math.random() * 95;
      particles.push({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 3 + Math.random() * 2.2,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.14,
        color: i % 2 === 0 ? '#FF2442' : '#FDE047',
      });
    }
  }

  function spawnTrailPuff(x, y) {
    particles.push({
      kind: 'smoke',
      x,
      y: y + (Math.random() - 0.5) * 4,
      vx: 28 + Math.random() * 24,
      vy: 14 + Math.random() * 20,
      radius: 3.4 + Math.random() * 2.4,
      life: 0,
      maxLife: 0.28 + Math.random() * 0.12,
      color: '#CBD5E1',
    });
  }

  function fireBulletBill(emitEffects = true) {
    bullets.push({
      x: BILL_SPAWN_X,
      y: BILL_Y,
      trailTimer: 0,
      bobPhase: Math.random() * Math.PI * 2,
    });

    if (emitEffects) {
      recoilOffset = 7;
      muzzleFlash = 0.14;
      spawnMuzzleSmoke(BILL_SPAWN_X + 2, BILL_Y);
      sfx?.emitCustom?.('💨 Launch', '#94A3B8');
    }
  }

  function triggerJump() {
    if (hero.dead || !hero.onGround) return false;
    hero.vy = HERO_JUMP_VY;
    hero.onGround = false;
    hero.jumpBuf = 0;
    hero.scaleX = 0.84;
    hero.scaleY = 1.18;
    sfx?.emitJump?.();
    return true;
  }

  function resetHero() {
    hero.x = HERO_X;
    hero.y = HERO_GROUND_Y;
    hero.vy = 0;
    hero.scaleX = 1;
    hero.scaleY = 1;
    hero.onGround = true;
    hero.dead = false;
    hero.deadTimer = 0;
    hero.invulnTimer = 0;
    hero.jumpBuf = 0;
  }

  function reset() {
    if (destroyed) return;
    playerControlled = false;
    spawnTimer = 0;
    recoilOffset = 0;
    muzzleFlash = 0;
    bullets.length = 0;
    particles.length = 0;
    resetHero();

    // Seed two active Bullet Bills so steady-state 2-3 clones appear immediately
    bullets.push({
      x: 14,
      y: BILL_Y,
      trailTimer: 0.02,
      bobPhase: 0.6,
    });
    bullets.push({
      x: BILL_SPAWN_X,
      y: BILL_Y,
      trailTimer: 0.02,
      bobPhase: 2.1,
    });
  }

  function updateHero(dt) {
    const spring = 1 - Math.exp(-15 * dt);
    hero.scaleX += (1 - hero.scaleX) * spring;
    hero.scaleY += (1 - hero.scaleY) * spring;

    if (hero.invulnTimer > 0) {
      hero.invulnTimer = Math.max(0, hero.invulnTimer - dt);
    }

    if (hero.dead) {
      hero.deadTimer = Math.max(0, hero.deadTimer - dt);
      hero.vy -= HERO_GRAVITY * 0.85 * dt;
      hero.x = clamp(hero.x - 28 * dt, HERO_X - 18, HERO_X);
      hero.y = Math.max(HERO_GROUND_Y, hero.y + hero.vy * dt);
      if (hero.y <= HERO_GROUND_Y) {
        hero.y = HERO_GROUND_Y;
        hero.vy = 0;
      }

      if (hero.deadTimer === 0) {
        hero.dead = false;
        hero.x = HERO_X;
        hero.y = HERO_GROUND_Y;
        hero.vy = 0;
        hero.onGround = true;
        hero.invulnTimer = 0.35;
      }
      return;
    }

    if (hero.jumpBuf > 0) {
      hero.jumpBuf = Math.max(0, hero.jumpBuf - dt);
    }

    if (!playerControlled) {
      // Attract mode: cleanly time jumps over incoming Bullet Bills
      let shouldJump = false;
      for (let i = 0; i < bullets.length; i += 1) {
        const dx = bullets[i].x - hero.x;
        if (dx > 18 && dx <= 70) {
          shouldJump = true;
          break;
        }
      }
      if (shouldJump && hero.onGround) {
        triggerJump();
      }
    } else if (hero.jumpBuf > 0 && hero.onGround) {
      triggerJump();
    }

    if (!hero.onGround) {
      hero.vy -= HERO_GRAVITY * dt;
      hero.y += hero.vy * dt;
      if (hero.y <= HERO_GROUND_Y) {
        hero.y = HERO_GROUND_Y;
        hero.vy = 0;
        hero.onGround = true;
        hero.scaleX = 1.18;
        hero.scaleY = 0.84;
      }
    }
  }

  function updateBullets(dt) {
    spawnTimer += dt;
    while (spawnTimer >= SPAWN_INTERVAL) {
      spawnTimer -= SPAWN_INTERVAL;
      fireBulletBill(true);
    }

    if (recoilOffset > 0) {
      recoilOffset = Math.max(0, recoilOffset - 32 * dt);
    }
    if (muzzleFlash > 0) {
      muzzleFlash = Math.max(0, muzzleFlash - dt);
    }

    for (let i = bullets.length - 1; i >= 0; i -= 1) {
      const b = bullets[i];
      b.x -= BILL_SPEED * dt;
      b.bobPhase += dt * 9;
      b.trailTimer += dt;
      if (b.trailTimer >= 0.055) {
        b.trailTimer -= 0.055;
        spawnTrailPuff(b.x + 21, b.y);
      }

      if (!hero.dead && hero.invulnTimer <= 0) {
        const dx = Math.abs(b.x - hero.x);
        const dy = Math.abs(b.y - hero.y);
        if (dx < 21 && dy < 21) {
          hero.dead = true;
          hero.deadTimer = HERO_DEATH_DURATION;
          hero.vy = 165;
          hero.onGround = false;
          hero.jumpBuf = 0;
          spawnHitSparks(hero.x, hero.y);
          sfx?.emitHit?.();
        }
      }

      if (b.x < BILL_DESPAWN_X) {
        spawnPopCloud(b.x, b.y);
        bullets.splice(i, 1);
      }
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
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'smoke') {
        p.vx *= Math.exp(-3.2 * dt);
        p.radius += dt * 7;
      } else {
        p.vy -= 220 * dt;
      }
    }
  }

  function drawSunsetFortressBackdrop(ctx, elapsed) {
    const floorCanvasY = stage.toCanvasY(GROUND_Y);

    // Warm sunset sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, floorCanvasY);
    skyGrad.addColorStop(0, '#2B1040');
    skyGrad.addColorStop(0.35, '#7C2D52');
    skyGrad.addColorStop(0.7, '#EA580C');
    skyGrad.addColorStop(1, '#FDBA74');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, STAGE_W, floorCanvasY);

    // Setting sun glow near horizon
    const sunCx = stage.toCanvasX(-35);
    const sunCy = stage.toCanvasY(-58);
    const sunGlow = ctx.createRadialGradient(sunCx, sunCy, 8, sunCx, sunCy, 118);
    sunGlow.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
    sunGlow.addColorStop(0.28, 'rgba(253, 186, 116, 0.52)');
    sunGlow.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunCx, sunCy, 118, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(sunCx, sunCy, 26, 0, Math.PI * 2);
    ctx.fill();

    // Drifting sunset clouds
    const cloudSpecs = [
      { baseX: -155, y: 118, w: 72, speed: 5 },
      { baseX: 25, y: 138, w: 90, speed: 3.8 },
      { baseX: 165, y: 98, w: 64, speed: 6 },
    ];
    for (let i = 0; i < cloudSpecs.length; i += 1) {
      const c = cloudSpecs[i];
      const cx = stage.toCanvasX(((c.baseX + elapsed * c.speed + 280) % 560) - 280);
      const cy = stage.toCanvasY(c.y);
      ctx.fillStyle = 'rgba(254, 215, 170, 0.28)';
      roundRectPath(ctx, cx - c.w * 0.5, cy - 8, c.w, 16, 8);
      ctx.fill();
      roundRectPath(ctx, cx - c.w * 0.3, cy - 15, c.w * 0.6, 14, 7);
      ctx.fill();
    }

    // Distant fortress silhouette towers along horizon
    ctx.fillStyle = '#3B163B';
    const towers = [
      { x: -240, w: 62, h: 98 },
      { x: -162, w: 46, h: 72 },
      { x: 96, w: 54, h: 86 },
      { x: 164, w: 76, h: 112 },
    ];
    for (let i = 0; i < towers.length; i += 1) {
      const t = towers[i];
      const tx = stage.toCanvasX(t.x);
      const topY = floorCanvasY - t.h;
      ctx.fillRect(tx, topY, t.w, t.h);
      // Crenellations
      const merlonW = 11;
      for (let mx = tx + 2; mx < tx + t.w - 6; mx += merlonW + 6) {
        ctx.fillRect(mx, topY - 9, merlonW, 9);
      }
    }

    // Parapet stone railing behind the bridge walkway
    const parapetTopY = stage.toCanvasY(GROUND_Y + 18);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, parapetTopY + 10, STAGE_W, floorCanvasY - (parapetTopY + 10));

    for (let bx = 6; bx < STAGE_W; bx += 42) {
      ctx.fillStyle = '#475569';
      roundRectPath(ctx, bx, parapetTopY, 22, 14, 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(251, 146, 60, 0.38)';
      ctx.fillRect(bx, parapetTopY, 22, 2);
    }
    ctx.fillStyle = 'rgba(251, 146, 60, 0.25)';
    ctx.fillRect(0, parapetTopY + 10, STAGE_W, 1.5);

    // Bridge deck & supporting stone arches (GROUND_Y = -130 -> canvas y = 310..360)
    const deckGrad = ctx.createLinearGradient(0, floorCanvasY, 0, STAGE_H);
    deckGrad.addColorStop(0, '#64748B');
    deckGrad.addColorStop(0.25, '#475569');
    deckGrad.addColorStop(1, '#1E293B');
    ctx.fillStyle = deckGrad;
    ctx.fillRect(0, floorCanvasY, STAGE_W, STAGE_H - floorCanvasY);

    // Warm sunset rim along the bridge top lip
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(0, floorCanvasY, STAGE_W, 4);
    ctx.fillStyle = 'rgba(253, 186, 116, 0.45)';
    ctx.fillRect(0, floorCanvasY, STAGE_W, 1.5);

    // Bridge stone block seams
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, floorCanvasY + 18);
    ctx.lineTo(STAGE_W, floorCanvasY + 18);
    ctx.moveTo(0, floorCanvasY + 34);
    ctx.lineTo(STAGE_W, floorCanvasY + 34);
    ctx.stroke();

    const slabW = 36;
    for (let x = 0; x <= STAGE_W; x += slabW) {
      ctx.beginPath();
      ctx.moveTo(x, floorCanvasY);
      ctx.lineTo(x, floorCanvasY + 18);
      ctx.moveTo(x + slabW * 0.5, floorCanvasY + 18);
      ctx.lineTo(x + slabW * 0.5, floorCanvasY + 34);
      ctx.moveTo(x + 10, floorCanvasY + 34);
      ctx.lineTo(x + 10, STAGE_H);
      ctx.stroke();
    }
  }

  function drawBillBlaster(ctx) {
    const cx = stage.toCanvasX(BLASTER_X + recoilOffset);
    const cy = stage.toCanvasY(BLASTER_Y);
    const groundCy = stage.toCanvasY(GROUND_Y);

    ctx.save();

    // Heavy iron pedestal base resting on GROUND_Y
    const baseGrad = ctx.createLinearGradient(cx - 22, cy + 8, cx + 22, groundCy);
    baseGrad.addColorStop(0, '#334155');
    baseGrad.addColorStop(0.5, '#1E293B');
    baseGrad.addColorStop(1, '#0F172A');
    ctx.fillStyle = baseGrad;
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, cx - 22, cy + 10, 44, groundCy - (cy + 10), 4);
    ctx.fill();
    ctx.stroke();

    // Pedestal rivets
    ctx.fillStyle = '#94A3B8';
    ctx.beginPath();
    ctx.arc(cx - 14, groundCy - 7, 2, 0, Math.PI * 2);
    ctx.arc(cx + 14, groundCy - 7, 2, 0, Math.PI * 2);
    ctx.fill();

    // Main cannon turret block
    const turretGrad = ctx.createLinearGradient(cx - 24, cy - 28, cx + 24, cy + 16);
    turretGrad.addColorStop(0, '#475569');
    turretGrad.addColorStop(0.35, '#1E293B');
    turretGrad.addColorStop(1, '#0F172A');
    ctx.fillStyle = turretGrad;
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.8;
    roundRectPath(ctx, cx - 23, cy - 27, 46, 42, 6);
    ctx.fill();
    ctx.stroke();

    // Top metallic bevel highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    roundRectPath(ctx, cx - 19, cy - 24, 38, 5, 2);
    ctx.fill();

    // Left-facing barrel muzzle aligned at BILL_Y = -104 (cy + 6)
    const muzzleCy = stage.toCanvasY(BILL_Y);
    const barrelGrad = ctx.createLinearGradient(cx - 31, muzzleCy - 13, cx - 31, muzzleCy + 13);
    barrelGrad.addColorStop(0, '#475569');
    barrelGrad.addColorStop(0.45, '#1E293B');
    barrelGrad.addColorStop(1, '#020617');
    ctx.fillStyle = barrelGrad;
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, cx - 31, muzzleCy - 12, 14, 24, 3);
    ctx.fill();
    ctx.stroke();

    // Dark cannon bore opening
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.ellipse(cx - 30, muzzleCy, 3.5, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Classic stylized emblem on cannon side
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.arc(cx + 3, cy - 7, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(cx + 0.5, cy - 7.5, 1.8, 0, Math.PI * 2);
    ctx.arc(cx + 5.5, cy - 7.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    roundRectPath(ctx, cx - 1, cy - 2.5, 8, 3, 1);
    ctx.fill();

    // Muzzle flash glow when firing
    if (muzzleFlash > 0) {
      const p = clamp(muzzleFlash / 0.14, 0, 1);
      ctx.globalAlpha = p;
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.ellipse(cx - 34, muzzleCy, 8 * p + 2, 13 * p + 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.arc(cx - 33, muzzleCy, 5 * p, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawBulletBill(ctx, bill) {
    const cx = stage.toCanvasX(bill.x);
    const cy = stage.toCanvasY(bill.y + Math.sin(bill.bobPhase) * 1.1);

    ctx.save();
    ctx.translate(cx, cy);

    // Rear metallic thruster rim
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.2;
    roundRectPath(ctx, 11, -10.5, 7, 21, 2);
    ctx.fill();
    ctx.stroke();

    // Glossy black rounded bullet body (facing left)
    const bodyGrad = ctx.createLinearGradient(-18, -12, 12, 12);
    bodyGrad.addColorStop(0, '#475569');
    bodyGrad.addColorStop(0.28, '#1E293B');
    bodyGrad.addColorStop(0.65, '#0F172A');
    bodyGrad.addColorStop(1, '#020617');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(14, -11.5);
    ctx.lineTo(-4, -11.5);
    ctx.quadraticCurveTo(-19, -11.5, -19, 0);
    ctx.quadraticCurveTo(-19, 11.5, -4, 11.5);
    ctx.lineTo(14, 11.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glossy specular highlight along top curve
    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.beginPath();
    ctx.ellipse(-4, -7, 10, 2.5, -0.05, 0, Math.PI * 2);
    ctx.fill();

    // Angry white eye + brow
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.ellipse(-7, -2, 4.4, 3.6, -0.18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(-8.4, -1.8, 1.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-12, -5.2);
    ctx.lineTo(-3, -3.6);
    ctx.stroke();

    // White gloved cartoon arm
    ctx.fillStyle = '#CBD5E1';
    roundRectPath(ctx, 2, 1, 7, 4, 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(-1, 3.5, 4.8, 3.8, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function drawParticles(ctx) {
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      const progress = clamp(p.life / p.maxLife, 0, 1);
      const alpha = 1 - progress;
      const px = stage.toCanvasX(p.x);
      const py = stage.toCanvasY(p.y);

      ctx.save();
      ctx.globalAlpha = alpha * (p.kind === 'smoke' ? 0.72 : 0.95);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(px, py, p.radius * (p.kind === 'smoke' ? 1 : 1 - progress * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawActivePill(ctx, count) {
    const text = `Active: ${count}`;
    ctx.save();
    ctx.font = '700 11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    const textW = ctx.measureText(text).width;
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

    ctx.fillStyle = '#94A3B8';
    ctx.beginPath();
    ctx.arc(pillX + 10, pillY + pillH * 0.5, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, pillX + 17, pillY + pillH * 0.5 + 0.5);
    ctx.restore();
  }

  function render() {
    const ctx = stage.ctx;
    stage.clear();

    drawSunsetFortressBackdrop(ctx, elapsedTime);

    // Subtle ground shadows under hero & Bullet Bills
    ctx.save();
    const shadowY = stage.toCanvasY(GROUND_Y) + 1;
    const heroHeight = Math.max(0, hero.y - HERO_GROUND_Y);
    const heroShadowScale = clamp(1 - heroHeight / 110, 0.35, 1);
    ctx.fillStyle = `rgba(15, 23, 42, ${(0.35 * heroShadowScale).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(stage.toCanvasX(hero.x), shadowY, 12 * heroShadowScale, 3.2 * heroShadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < bullets.length; i += 1) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.beginPath();
      ctx.ellipse(stage.toCanvasX(bullets[i].x), shadowY, 15, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Draw particles behind cannon/bullets where appropriate
    drawParticles(ctx);

    // Draw Bullet Bills
    for (let i = 0; i < bullets.length; i += 1) {
      drawBulletBill(ctx, bullets[i]);
    }

    // Draw Bill Blaster cannon on the right
    drawBillBlaster(ctx);

    // Draw Hero (with brief flash on hit or post-recovery invulnerability)
    const blinkHide =
      (hero.dead && Math.floor(hero.deadTimer * 24) % 2 === 0) ||
      (hero.invulnTimer > 0 && Math.floor(hero.invulnTimer * 20) % 2 === 0);
    if (!blinkHide) {
      drawHero(ctx, stage.toCanvasX(hero.x), stage.toCanvasY(hero.y), {
        pose: hero.onGround ? 'idle' : 'jump',
        dead: hero.dead,
        facing: 1,
        scaleX: hero.scaleX,
        scaleY: hero.scaleY,
      });
    }

    drawActivePill(ctx, bullets.length);
    sfx?.drawHud?.(ctx);
  }

  function step(dt, elapsed) {
    if (destroyed) return;
    elapsedTime = elapsed;
    updateHero(dt);
    updateBullets(dt);
    updateParticles(dt);
    render();
  }

  const unsubKeyDown = input.onKeyDown((key) => {
    if (destroyed) return;
    if (key === 'r') {
      reset();
      return;
    }
    if (JUMP_KEYS.has(key)) {
      playerControlled = true;
      hero.jumpBuf = 0.14;
      triggerJump();
    }
  });

  const unsubClick = input.onClick(() => {
    if (destroyed) return;
    playerControlled = true;
    hero.jumpBuf = 0.14;
    triggerJump();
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
      bullets.length = 0;
      particles.length = 0;
    },
  };
}
