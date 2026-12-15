import { STAGE_H, STAGE_W } from '../../engine/stage.js';
import { clamp, roundRectPath } from '../../engine/sprites.js';

const CHEST_X = 25;
const CHEST_Y = -20;

const ROLL_DURATION = 0.45;
const CYCLE_STEP_INTERVAL = 0.045;
const AUTO_ROLL_INTERVAL = 2.3;

const TIERS = [
  {
    id: 'legendary',
    label: 'LEGENDARY!',
    panelText: '1–5: Legendary (5%)',
    min: 1,
    max: 5,
    color: '#FACC15',
    light: '#FEF08A',
    glow: 'rgba(250, 204, 21, 0.55)',
    bg: 'rgba(113, 63, 18, 0.88)',
    border: '#FDE047',
  },
  {
    id: 'rare',
    label: 'RARE!',
    panelText: '6–30: Rare (25%)',
    min: 6,
    max: 30,
    color: '#C084FC',
    light: '#E9D5FF',
    glow: 'rgba(192, 132, 252, 0.5)',
    bg: 'rgba(76, 29, 149, 0.88)',
    border: '#D8B4FE',
  },
  {
    id: 'common',
    label: 'COMMON',
    panelText: '31–100: Common (70%)',
    min: 31,
    max: 100,
    color: '#38BDF8',
    light: '#BAE6FD',
    glow: 'rgba(56, 189, 248, 0.45)',
    bg: 'rgba(12, 74, 110, 0.88)',
    border: '#7DD3FC',
  },
];

function getTierForRoll(roll) {
  for (let i = 0; i < TIERS.length; i += 1) {
    if (roll >= TIERS[i].min && roll <= TIERS[i].max) {
      return TIERS[i];
    }
  }
  return TIERS[2];
}

function randomRoll() {
  return Math.floor(Math.random() * 100) + 1;
}

/**
 * Mounts the Lootbox Drops probability demo onto the shared 480x360 Scratch stage.
 */
export function mount(container, { stage, input, sfx }) {
  void container;

  let destroyed = false;
  let elapsedTime = 0;

  let state = 'IDLE'; // 'IDLE' | 'ROLLING' | 'OPEN'
  let stateTimer = 0;
  let autoTimer = 0;
  let cycleTimer = 0;

  let targetRoll = 1;
  let displayNumber = 1;
  let currentRoll = null;
  let currentTier = null;

  const counts = {
    legendary: 0,
    rare: 0,
    common: 0,
  };

  const particles = [];
  const bgStars = Array.from({ length: 18 }, (_, i) => ({
    x: ((i * 73 + 29) % 440) + 20,
    y: ((i * 47 + 19) % 210) + 18,
    phase: i * 0.9,
    r: 1 + (i % 3) * 0.55,
  }));

  function spawnBurst(tier) {
    const originX = CHEST_X;
    const originY = CHEST_Y + 8;
    const count = tier.id === 'legendary' ? 38 : tier.id === 'rare' ? 28 : 20;

    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 0.1) + Math.random() * (Math.PI * 0.8);
      const speed = 95 + Math.random() * 165;
      particles.push({
        x: originX + (Math.random() - 0.5) * 34,
        y: originY + Math.random() * 8,
        vx: Math.cos(angle) * speed * (Math.random() < 0.5 ? 1 : -1) * 0.85,
        vy: Math.sin(angle) * speed + 30,
        size: 3 + Math.random() * 3.5,
        color: i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? tier.light : tier.color,
        diamond: i % 2 === 0,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.45,
      });
    }
  }

  function startRoll() {
    if (destroyed) return;
    state = 'ROLLING';
    stateTimer = 0;
    autoTimer = 0;
    cycleTimer = 0;
    targetRoll = randomRoll();
    displayNumber = randomRoll();
  }

  function reset() {
    if (destroyed) return;
    state = 'IDLE';
    stateTimer = 0;
    autoTimer = AUTO_ROLL_INTERVAL - 0.35;
    cycleTimer = 0;
    targetRoll = 1;
    displayNumber = 1;
    currentRoll = null;
    currentTier = null;
    counts.legendary = 0;
    counts.rare = 0;
    counts.common = 0;
    particles.length = 0;
  }

  function update(dt) {
    autoTimer += dt;
    stateTimer += dt;

    if (state === 'ROLLING') {
      cycleTimer += dt;
      while (cycleTimer >= CYCLE_STEP_INTERVAL) {
        cycleTimer -= CYCLE_STEP_INTERVAL;
        displayNumber = randomRoll();
      }

      if (stateTimer >= ROLL_DURATION) {
        state = 'OPEN';
        stateTimer = 0;
        currentRoll = targetRoll;
        displayNumber = targetRoll;
        currentTier = getTierForRoll(targetRoll);
        counts[currentTier.id] += 1;
        spawnBurst(currentTier);

        if (currentTier.id === 'common') {
          sfx?.emitCoin?.();
        } else {
          sfx?.emitChime?.();
        }
      }
    } else if (autoTimer >= AUTO_ROLL_INTERVAL) {
      startRoll();
    }

    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      p.vy -= 260 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  function drawBackdrop(ctx) {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, STAGE_H);
    bgGrad.addColorStop(0, '#13092E');
    bgGrad.addColorStop(0.58, '#281359');
    bgGrad.addColorStop(1, '#180B3B');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    // Twinkling backdrop stars
    for (let i = 0; i < bgStars.length; i += 1) {
      const s = bgStars[i];
      const alpha = 0.18 + 0.25 * (0.5 + 0.5 * Math.sin(elapsedTime * 2.2 + s.phase));
      ctx.fillStyle = `rgba(233, 213, 255, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft game-show spotlight beams onto chest pedestal
    const chestCx = stage.toCanvasX(CHEST_X);
    const pedCy = stage.toCanvasY(CHEST_Y - 38);

    const beamSpecs = [
      { topX: chestCx - 170, spread: 95, color: 'rgba(192, 132, 252, 0.11)' },
      { topX: chestCx + 150, spread: 95, color: 'rgba(129, 140, 248, 0.11)' },
      { topX: chestCx, spread: 68, color: 'rgba(250, 204, 21, 0.06)' },
    ];

    for (let i = 0; i < beamSpecs.length; i += 1) {
      const b = beamSpecs[i];
      const beamGrad = ctx.createLinearGradient(b.topX, 0, chestCx, pedCy);
      beamGrad.addColorStop(0, b.color);
      beamGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(b.topX - 24, 0);
      ctx.lineTo(b.topX + 24, 0);
      ctx.lineTo(chestCx + b.spread, pedCy + 10);
      ctx.lineTo(chestCx - b.spread, pedCy + 10);
      ctx.closePath();
      ctx.fill();
    }

    // Stage floor horizon
    const floorY = stage.toCanvasY(-84);
    const floorGrad = ctx.createLinearGradient(0, floorY, 0, STAGE_H);
    floorGrad.addColorStop(0, 'rgba(67, 24, 130, 0.45)');
    floorGrad.addColorStop(1, '#0E0622');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorY, STAGE_W, STAGE_H - floorY);

    ctx.strokeStyle = 'rgba(192, 132, 252, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    ctx.lineTo(STAGE_W, floorY);
    ctx.stroke();

    // Game-show pedestal under chest
    const pedX = stage.toCanvasX(CHEST_X);
    const pedY = stage.toCanvasY(CHEST_Y - 36);

    ctx.save();
    // Ambient glow on pedestal matching active rarity
    if (state === 'OPEN' && currentTier) {
      const glowGrad = ctx.createRadialGradient(pedX, pedY, 8, pedX, pedY, 96);
      glowGrad.addColorStop(0, currentTier.glow);
      glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.ellipse(pedX, pedY, 96, 32, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pedestal cylinder
    const cylGrad = ctx.createLinearGradient(pedX - 72, pedY, pedX + 72, pedY);
    cylGrad.addColorStop(0, '#31146E');
    cylGrad.addColorStop(0.5, '#5B21B6');
    cylGrad.addColorStop(1, '#260F57');
    ctx.fillStyle = cylGrad;
    roundRectPath(ctx, pedX - 72, pedY - 2, 144, 24, 10);
    ctx.fill();

    // Pedestal top rim
    ctx.fillStyle = '#6D28D9';
    ctx.strokeStyle = state === 'OPEN' && currentTier ? currentTier.border : '#A78BFA';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(pedX, pedY, 72, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Chest drop shadow
    ctx.fillStyle = 'rgba(10, 4, 28, 0.55)';
    ctx.beginPath();
    ctx.ellipse(pedX, pedY + 1, 44, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawOddsPanel(ctx) {
    const x = 12;
    const y = 38;
    const w = 166;
    const h = 114;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 10, 40, 0.82)';
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.35)';
    ctx.lineWidth = 1.4;
    roundRectPath(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#E9D5FF';
    ctx.font = '800 10px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('DROP ODDS (1–100)', x + 11, y + 15);

    ctx.strokeStyle = 'rgba(167, 139, 250, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 10, y + 26);
    ctx.lineTo(x + w - 10, y + 26);
    ctx.stroke();

    for (let i = 0; i < TIERS.length; i += 1) {
      const tier = TIERS[i];
      const ry = y + 32 + i * 26;
      const active = state === 'OPEN' && currentTier?.id === tier.id;

      if (active) {
        ctx.fillStyle = tier.bg;
        ctx.strokeStyle = tier.border;
        ctx.lineWidth = 1.2;
        roundRectPath(ctx, x + 7, ry, w - 14, 22, 6);
        ctx.fill();
        ctx.stroke();
      }

      ctx.fillStyle = tier.color;
      ctx.beginPath();
      ctx.arc(x + 17, ry + 11, active ? 4.4 : 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = active ? '#FFFFFF' : '#CBD5E1';
      ctx.font = `${active ? '800' : '600'} 10.5px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
      ctx.fillText(tier.panelText, x + 26, ry + 11.5);
    }

    ctx.restore();
  }

  function drawChest(ctx) {
    const cx = stage.toCanvasX(CHEST_X);
    const cy = stage.toCanvasY(CHEST_Y);

    let shakeX = 0;
    let shakeY = 0;
    let tilt = 0;
    let scaleX = 1;
    let scaleY = 1;
    let openProgress = 0;

    if (state === 'ROLLING') {
      const intensity = clamp(stateTimer / ROLL_DURATION, 0.25, 1);
      shakeX = Math.sin(stateTimer * 68) * 5 * intensity;
      shakeY = Math.cos(stateTimer * 54) * 2.5 * intensity;
      tilt = Math.sin(stateTimer * 52) * 0.085 * intensity;
      scaleX = 1 + Math.sin(stateTimer * 40) * 0.04;
      scaleY = 1 - Math.sin(stateTimer * 40) * 0.04;
    } else if (state === 'OPEN') {
      openProgress = clamp(stateTimer / 0.16, 0, 1);
      const bounce = stateTimer < 0.24 ? Math.sin((stateTimer / 0.24) * Math.PI) * 0.14 : 0;
      scaleX = 1 + bounce * 0.7;
      scaleY = 1 - bounce * 0.5;
    } else {
      const idleBob = Math.sin(elapsedTime * 2.4) * 1.5;
      shakeY = idleBob;
    }

    ctx.save();
    ctx.translate(cx + shakeX, cy + shakeY);
    ctx.rotate(tilt);
    ctx.scale(scaleX, scaleY);

    const boxW = 86;
    const boxH = 44;
    const boxTop = -10;

    // Inner glow cone when chest opens
    if (openProgress > 0 && currentTier) {
      const rayAlpha = 0.65 * openProgress;
      const rayGrad = ctx.createLinearGradient(0, boxTop, 0, boxTop - 92);
      rayGrad.addColorStop(0, currentTier.glow);
      rayGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.save();
      ctx.globalAlpha = rayAlpha;
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(-34, boxTop);
      ctx.lineTo(-56, boxTop - 90);
      ctx.lineTo(56, boxTop - 90);
      ctx.lineTo(34, boxTop);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Chest interior cavity (visible when lid opens)
    if (openProgress > 0) {
      ctx.fillStyle = '#2A0F05';
      roundRectPath(ctx, -boxW * 0.5 + 3, boxTop - 7 * openProgress, boxW - 6, 14, 4);
      ctx.fill();

      if (currentTier) {
        ctx.fillStyle = currentTier.color;
        ctx.globalAlpha = 0.75 * openProgress;
        ctx.beginPath();
        ctx.ellipse(0, boxTop - 1, 28, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    // Chest lid (hinges upward when open)
    const lidOffsetY = -20 * openProgress;
    const lidScaleY = 1 - 0.25 * openProgress;
    ctx.save();
    ctx.translate(0, boxTop + lidOffsetY);
    ctx.scale(1, lidScaleY);

    const lidGrad = ctx.createLinearGradient(0, -24, 0, 2);
    lidGrad.addColorStop(0, '#B45309');
    lidGrad.addColorStop(1, '#78350F');
    ctx.fillStyle = lidGrad;
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-boxW * 0.5 - 2, 0);
    ctx.quadraticCurveTo(-boxW * 0.5 - 2, -26, 0, -26);
    ctx.quadraticCurveTo(boxW * 0.5 + 2, -26, boxW * 0.5 + 2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gold lid straps
    ctx.fillStyle = '#FBBF24';
    ctx.fillRect(-26, -24, 8, 24);
    ctx.fillRect(18, -24, 8, 24);
    ctx.restore();

    // Emerging loot gem when open
    if (openProgress > 0 && currentTier) {
      const floatY = boxTop - 18 * openProgress + Math.sin(elapsedTime * 5) * 2.5;
      ctx.save();
      ctx.translate(0, floatY);
      ctx.fillStyle = currentTier.color;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(12, 0);
      ctx.lineTo(0, 14);
      ctx.lineTo(-12, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = currentTier.light;
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(6, -1);
      ctx.lineTo(0, 3);
      ctx.lineTo(-6, -1);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Chest lower wooden body
    const bodyGrad = ctx.createLinearGradient(-boxW * 0.5, boxTop, boxW * 0.5, boxTop + boxH);
    bodyGrad.addColorStop(0, '#92400E');
    bodyGrad.addColorStop(0.5, '#78350F');
    bodyGrad.addColorStop(1, '#451A03');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.2;
    roundRectPath(ctx, -boxW * 0.5, boxTop, boxW, boxH, 6);
    ctx.fill();
    ctx.stroke();

    // Horizontal wood plank line & vertical gold trim bands
    ctx.strokeStyle = 'rgba(28, 12, 3, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-boxW * 0.5 + 4, boxTop + 16);
    ctx.lineTo(boxW * 0.5 - 4, boxTop + 16);
    ctx.moveTo(-boxW * 0.5 + 4, boxTop + 30);
    ctx.lineTo(boxW * 0.5 - 4, boxTop + 30);
    ctx.stroke();

    ctx.fillStyle = '#FBBF24';
    ctx.fillRect(-26, boxTop + 1, 8, boxH - 2);
    ctx.fillRect(18, boxTop + 1, 8, boxH - 2);

    // Center gold lock plate
    ctx.fillStyle = '#FDE047';
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, -9, boxTop - 4, 18, 18, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#451A03';
    ctx.beginPath();
    ctx.arc(0, boxTop + 3, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-1.5, boxTop + 4, 3, 5);

    ctx.restore();
  }

  function drawParticles(ctx) {
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      const alpha = clamp(1 - p.life / p.maxLife, 0, 1);
      const px = stage.toCanvasX(p.x);
      const py = stage.toCanvasY(p.y);
      const size = p.size * (0.4 + 0.6 * alpha);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.diamond) {
        ctx.beginPath();
        ctx.moveTo(px, py - size * 1.3);
        ctx.lineTo(px + size, py);
        ctx.lineTo(px, py + size * 1.3);
        ctx.lineTo(px - size, py);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(px, py, size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawReadoutAndBanner(ctx) {
    const cx = stage.toCanvasX(CHEST_X);

    if (state === 'ROLLING') {
      const pulse = 1 + Math.sin(stateTimer * 42) * 0.08;
      ctx.save();
      ctx.translate(cx, 78);
      ctx.scale(pulse, pulse);

      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2.2;
      roundRectPath(ctx, -56, -30, 112, 60, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '700 10px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('1–100', 0, -15);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 28px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillText(String(displayNumber), 0, 10);
      ctx.restore();
      return;
    }

    if (state === 'OPEN' && currentTier && currentRoll !== null) {
      const pop = stateTimer < 0.14
        ? 0.72 + (stateTimer / 0.14) * 0.36
        : stateTimer < 0.22
          ? 1.08 - ((stateTimer - 0.14) / 0.08) * 0.08
          : 1;

      ctx.save();
      ctx.translate(cx, 66);
      ctx.scale(pop, pop);

      // Glowing rarity banner
      ctx.shadowColor = currentTier.color;
      ctx.shadowBlur = 16;
      ctx.fillStyle = currentTier.bg;
      ctx.strokeStyle = currentTier.border;
      ctx.lineWidth = 2.2;
      roundRectPath(ctx, -86, -20, 172, 36, 12);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = currentTier.light;
      ctx.font = '900 17px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(currentTier.label, 0, -2);

      // Exact Roll pill below banner
      const rollLabel = `Roll: ${currentRoll}`;
      ctx.font = '800 13px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      const rw = Math.max(82, ctx.measureText(rollLabel).width + 22);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = currentTier.color;
      ctx.lineWidth = 1.5;
      roundRectPath(ctx, -rw * 0.5, 22, rw, 24, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#F8FAFC';
      ctx.fillText(rollLabel, 0, 34.5);

      ctx.restore();
    }
  }

  function drawBottomTally(ctx) {
    const text = `L: ${counts.legendary} · R: ${counts.rare} · C: ${counts.common}`;
    ctx.save();
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    const textW = ctx.measureText(text).width;
    const pillW = Math.max(176, Math.ceil(textW + 28));
    const pillH = 26;
    const px = (STAGE_W - pillW) * 0.5;
    const py = STAGE_H - pillH - 12;

    ctx.fillStyle = 'rgba(15, 10, 40, 0.86)';
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.35)';
    ctx.lineWidth = 1.2;
    roundRectPath(ctx, px, py, pillW, pillH, 13);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#E2E8F0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, STAGE_W * 0.5, py + pillH * 0.5 + 0.5);
    ctx.restore();
  }

  function drawControlHint(ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(15, 10, 40, 0.72)';
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.25)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, 12, 10, 166, 21, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 10px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Click / Space: Roll · R: Reset', 95, 21);
    ctx.restore();
  }

  function render() {
    const ctx = stage.ctx;
    stage.clear();

    drawBackdrop(ctx);
    drawChest(ctx);
    drawParticles(ctx);
    drawReadoutAndBanner(ctx);
    drawOddsPanel(ctx);
    drawControlHint(ctx);
    drawBottomTally(ctx);

    sfx?.drawHud?.(ctx);
  }

  function step(dt, elapsed) {
    if (destroyed) return;
    elapsedTime = elapsed;
    update(dt);
    render();
  }

  const unsubKeyDown = input.onKeyDown((key) => {
    if (destroyed) return;
    if (key === 'r') {
      reset();
      return;
    }
    if (key === 'space' || key === ' ') {
      startRoll();
    }
  });

  const unsubClick = input.onClick(() => {
    if (destroyed) return;
    startRoll();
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
