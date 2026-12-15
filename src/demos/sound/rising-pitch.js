import { STAGE_H, STAGE_W } from '../../engine/stage.js';
import { clamp, drawCoin, drawHero, roundRectPath } from '../../engine/sprites.js';

const GROUND_Y = -130;
const HERO_HALF_H = 15;
const HERO_GROUND_Y = GROUND_Y + HERO_HALF_H; // -115
const HERO_START_X = -205;
const HERO_MIN_X = -222;
const HERO_MAX_X = 205;
const HERO_SPEED = 185;
const HERO_JUMP_VY = 345;
const HERO_GRAVITY = 1380;

const COIN_COUNT = 8;
const COIN_START_X = -168;
const COIN_END_X = 168;
const COIN_BASE_Y = -85;
const COIN_PICKUP_RADIUS = 26;
const COIN_CLICK_RADIUS = 28;

const COMBO_TIMEOUT = 2.2;
const FULL_CLEAR_RESET_DELAY = 1.4;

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

function getComboPalette(combo) {
  if (combo <= 2) {
    return { primary: '#FACC15', secondary: '#FEF08A', glow: 'rgba(250, 204, 21, 0.35)' };
  }
  if (combo <= 5) {
    return { primary: '#22D3EE', secondary: '#A5F3FC', glow: 'rgba(34, 211, 238, 0.38)' };
  }
  return { primary: '#E879F9', secondary: '#FBCFE8', glow: 'rgba(232, 121, 249, 0.42)' };
}

/**
 * Mounts the Rising Pitch Combo demo onto the shared 480x360 Scratch stage.
 */
export function mount(container, { stage, input, sfx }) {
  void container;

  let destroyed = false;
  let playerControlled = false;
  let elapsedTime = 0;

  let combo = 0;
  let pitchOffset = 0;
  let timeSincePickup = 0;

  const coins = [];
  const waveRings = [];
  const floatingNotes = [];
  const sparkles = [];

  const hero = {
    x: HERO_START_X,
    y: HERO_GROUND_Y,
    vx: 0,
    vy: 0,
    facing: 1,
    scaleX: 1,
    scaleY: 1,
    onGround: true,
    coyote: 0,
    jumpBuf: 0,
    runTick: 0,
  };

  function buildCoins(withPop = true) {
    coins.length = 0;
    const step = (COIN_END_X - COIN_START_X) / (COIN_COUNT - 1);
    for (let i = 0; i < COIN_COUNT; i += 1) {
      const x = COIN_START_X + i * step;
      const y = COIN_BASE_Y + Math.sin(i * 0.9) * 9;
      coins.push({
        index: i,
        x,
        baseY: y,
        y,
        collected: false,
        spinPhase: i * 0.55,
        popScale: withPop ? 0.15 : 1,
      });
    }
  }

  function reset() {
    if (destroyed) return;
    playerControlled = false;
    combo = 0;
    pitchOffset = 0;
    timeSincePickup = 0;

    hero.x = HERO_START_X;
    hero.y = HERO_GROUND_Y;
    hero.vx = 0;
    hero.vy = 0;
    hero.facing = 1;
    hero.scaleX = 1;
    hero.scaleY = 1;
    hero.onGround = true;
    hero.coyote = 0;
    hero.jumpBuf = 0;
    hero.runTick = 0;

    waveRings.length = 0;
    floatingNotes.length = 0;
    sparkles.length = 0;
    buildCoins(false);
    sfx?.clear?.();
  }

  function spawnCoinFeedback(coin, curCombo, curPitch) {
    const palette = getComboPalette(curCombo);
    const freqFactor = 1 + (curCombo - 1) * 0.12;
    const ringCount = curCombo >= 6 ? 3 : 2;

    for (let i = 0; i < ringCount; i += 1) {
      waveRings.push({
        x: coin.x,
        y: coin.y,
        delay: i * (0.075 / freqFactor),
        life: 0,
        maxLife: Math.max(0.36, 0.58 - curCombo * 0.024),
        maxRadius: 34 + curCombo * 4.2 - i * 5,
        color: i === 0 ? palette.primary : palette.secondary,
        lineWidth: 2.8 - i * 0.5,
      });
    }

    const noteCount = curCombo >= 5 ? 3 : 2;
    for (let i = 0; i < noteCount; i += 1) {
      const symbol = (curCombo + i) % 2 === 0 ? '♫' : '♪';
      floatingNotes.push({
        x: coin.x + (i - (noteCount - 1) * 0.5) * 14,
        y: coin.y + 8,
        vx: (i - (noteCount - 1) * 0.5) * 26 + (Math.random() - 0.5) * 12,
        vy: 56 + curCombo * 12 + i * 10,
        swayPhase: Math.random() * Math.PI * 2,
        swayFreq: 5 + curCombo * 0.9,
        symbol,
        color: i === 0 ? palette.primary : palette.secondary,
        label: i === 0 ? `+${curPitch}` : '',
        life: 0,
        maxLife: 0.72 + curCombo * 0.04,
      });
    }

    for (let i = 0; i < 7; i += 1) {
      const angle = (i / 7) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 65 + Math.random() * 65 + curCombo * 8;
      sparkles.push({
        x: coin.x,
        y: coin.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2.5 + Math.random() * 1.8,
        color: i % 2 === 0 ? palette.primary : '#FEF9C3',
        life: 0,
        maxLife: 0.34 + Math.random() * 0.14,
      });
    }
  }

  function collectCoin(coin) {
    if (!coin || coin.collected) return;
    coin.collected = true;
    combo = Math.min(COIN_COUNT, combo + 1);
    pitchOffset = combo * 10;
    timeSincePickup = 0;

    sfx?.emitCoin?.(pitchOffset);
    spawnCoinFeedback(coin, combo, pitchOffset);
  }

  function countCollected() {
    let count = 0;
    for (let i = 0; i < coins.length; i += 1) {
      if (coins[i].collected) count += 1;
    }
    return count;
  }

  function findNextAttractCoin() {
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < coins.length; i += 1) {
      const c = coins[i];
      if (c.collected) continue;
      const dist = Math.abs(c.x - hero.x);
      if (dist < bestDist) {
        bestDist = dist;
        best = c;
      }
    }
    return best;
  }

  function computeAttractControls() {
    const target = findNextAttractCoin();
    if (!target) {
      return { move: 0, jump: false };
    }

    const dx = target.x - hero.x;
    const move = Math.abs(dx) > 4 ? Math.sign(dx) : 0;
    const jump = hero.onGround && Math.abs(dx) <= 34;
    return { move, jump };
  }

  function isAnyControlKeyHeld() {
    for (const key of CONTROL_KEYS) {
      if (input.isKeyDown(key)) return true;
    }
    return false;
  }

  function updateHero(dt) {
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
      const ai = computeAttractControls();
      move = ai.move;
      wantsJump = ai.jump;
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
      hero.scaleX = 0.84;
      hero.scaleY = 1.2;
    }

    hero.vy -= HERO_GRAVITY * dt;
    hero.x = clamp(hero.x + hero.vx * dt, HERO_MIN_X, HERO_MAX_X);
    hero.y += hero.vy * dt;

    if (hero.y <= HERO_GROUND_Y) {
      if (!hero.onGround && hero.vy < -110) {
        hero.scaleX = 1.2;
        hero.scaleY = 0.8;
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

  function updateCoinsAndCombo(dt) {
    for (let i = 0; i < coins.length; i += 1) {
      const c = coins[i];
      if (c.collected) continue;
      c.spinPhase += dt * 4.5;
      c.y = c.baseY + Math.sin(elapsedTime * 3.2 + i * 0.7) * 3;
      if (c.popScale < 1) {
        c.popScale = Math.min(1, c.popScale + dt * 4.8);
      }

      const dx = hero.x - c.x;
      const dy = hero.y - c.y;
      if (dx * dx + dy * dy <= COIN_PICKUP_RADIUS * COIN_PICKUP_RADIUS) {
        collectCoin(c);
      }
    }

    if (combo > 0) {
      timeSincePickup += dt;
      const allCollected = countCollected() >= COIN_COUNT;
      const resetLimit = allCollected ? FULL_CLEAR_RESET_DELAY : COMBO_TIMEOUT;
      if (timeSincePickup >= resetLimit) {
        combo = 0;
        pitchOffset = 0;
        timeSincePickup = 0;
        buildCoins(true);
      }
    }
  }

  function updateEffects(dt) {
    for (let i = waveRings.length - 1; i >= 0; i -= 1) {
      const r = waveRings[i];
      if (r.delay > 0) {
        r.delay -= dt;
        continue;
      }
      r.life += dt;
      if (r.life >= r.maxLife) {
        waveRings.splice(i, 1);
      }
    }

    for (let i = floatingNotes.length - 1; i >= 0; i -= 1) {
      const n = floatingNotes[i];
      n.life += dt;
      if (n.life >= n.maxLife) {
        floatingNotes.splice(i, 1);
        continue;
      }
      n.swayPhase += dt * n.swayFreq;
      n.x += (n.vx + Math.sin(n.swayPhase) * 28) * dt;
      n.y += n.vy * dt;
      n.vy *= Math.pow(0.65, dt);
    }

    for (let i = sparkles.length - 1; i >= 0; i -= 1) {
      const p = sparkles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        sparkles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.18, dt);
      p.vy *= Math.pow(0.18, dt);
    }
  }

  function drawCloud(ctx, cx, cy, scale) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.beginPath();
    ctx.arc(-18, 4, 13, 0, Math.PI * 2);
    ctx.arc(-2, -3, 17, 0, Math.PI * 2);
    ctx.arc(16, 3, 13, 0, Math.PI * 2);
    ctx.arc(2, 7, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBackdrop(ctx) {
    const floorCanvasY = stage.toCanvasY(GROUND_Y);

    // Bright cheerful arcade blue-sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, floorCanvasY);
    skyGrad.addColorStop(0, '#0284C7');
    skyGrad.addColorStop(0.5, '#38BDF8');
    skyGrad.addColorStop(1, '#BAE6FD');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, STAGE_W, floorCanvasY);

    // Cheerful sun glow
    const sunGrad = ctx.createRadialGradient(378, 62, 6, 378, 62, 54);
    sunGrad.addColorStop(0, '#FEF9C3');
    sunGrad.addColorStop(0.42, 'rgba(253, 224, 71, 0.72)');
    sunGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(378, 62, 54, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(378, 62, 18, 0, Math.PI * 2);
    ctx.fill();

    // Gently drifting fluffy clouds
    const c1 = ((elapsedTime * 11) % (STAGE_W + 120)) - 60;
    const c2 = ((elapsedTime * 7 + 210) % (STAGE_W + 120)) - 60;
    const c3 = ((elapsedTime * 9 + 370) % (STAGE_W + 120)) - 60;
    drawCloud(ctx, c1, 74, 0.95);
    drawCloud(ctx, c2, 108, 0.75);
    drawCloud(ctx, c3, 58, 0.68);

    // Soft pastel rolling hills
    ctx.fillStyle = '#7DD3FC';
    ctx.beginPath();
    ctx.moveTo(0, floorCanvasY);
    ctx.quadraticCurveTo(95, floorCanvasY - 64, 200, floorCanvasY);
    ctx.quadraticCurveTo(320, floorCanvasY - 76, STAGE_W, floorCanvasY - 12);
    ctx.lineTo(STAGE_W, floorCanvasY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#34D399';
    ctx.beginPath();
    ctx.moveTo(0, floorCanvasY);
    ctx.quadraticCurveTo(75, floorCanvasY - 38, 165, floorCanvasY);
    ctx.quadraticCurveTo(275, floorCanvasY - 46, 390, floorCanvasY);
    ctx.quadraticCurveTo(440, floorCanvasY - 26, STAGE_W, floorCanvasY);
    ctx.closePath();
    ctx.fill();

    // Subtle arcade platformer ground
    const dirtGrad = ctx.createLinearGradient(0, floorCanvasY, 0, STAGE_H);
    dirtGrad.addColorStop(0, '#B45309');
    dirtGrad.addColorStop(1, '#78350F');
    ctx.fillStyle = dirtGrad;
    ctx.fillRect(0, floorCanvasY, STAGE_W, STAGE_H - floorCanvasY);

    // Checkered dirt blocks
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    const tile = 24;
    for (let ty = floorCanvasY + 10; ty < STAGE_H; ty += tile) {
      const row = Math.floor((ty - floorCanvasY) / tile);
      for (let tx = 0; tx < STAGE_W; tx += tile) {
        if ((Math.floor(tx / tile) + row) % 2 === 0) {
          ctx.fillRect(tx + 1, ty + 1, tile - 2, tile - 2);
        }
      }
    }

    // Lush green grass cap
    ctx.fillStyle = '#22C55E';
    ctx.fillRect(0, floorCanvasY, STAGE_W, 10);
    ctx.fillStyle = '#86EFAC';
    ctx.fillRect(0, floorCanvasY, STAGE_W, 3);
    ctx.fillStyle = '#15803D';
    ctx.fillRect(0, floorCanvasY + 9, STAGE_W, 2);
  }

  function drawHeroShadow(ctx) {
    const floorY = stage.toCanvasY(GROUND_Y);
    const heightAbove = Math.max(0, hero.y - HERO_GROUND_Y);
    const factor = clamp(1 - heightAbove / 90, 0.38, 1);
    ctx.save();
    ctx.fillStyle = `rgba(15, 23, 42, ${(0.24 * factor).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(stage.toCanvasX(hero.x), floorY + 2, 12 * factor, 3.2 * factor, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawEffects(ctx) {
    // Expanding concentric soundwave rings
    for (let i = 0; i < waveRings.length; i += 1) {
      const r = waveRings[i];
      if (r.delay > 0) continue;
      const t = clamp(r.life / r.maxLife, 0, 1);
      const radius = 10 + t * r.maxRadius;
      const alpha = (1 - t) * 0.9;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1, r.lineWidth * (1 - t * 0.5));
      ctx.beginPath();
      ctx.arc(stage.toCanvasX(r.x), stage.toCanvasY(r.y), radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Sparkles
    for (let i = 0; i < sparkles.length; i += 1) {
      const p = sparkles[i];
      const t = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(stage.toCanvasX(p.x), stage.toCanvasY(p.y), p.radius * (1 - t * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating musical notes & pitch offset
    for (let i = 0; i < floatingNotes.length; i += 1) {
      const n = floatingNotes[i];
      const t = clamp(n.life / n.maxLife, 0, 1);
      const alpha = clamp(1 - Math.pow(t, 1.8), 0, 1);
      const cx = stage.toCanvasX(n.x);
      const cy = stage.toCanvasY(n.y);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = '800 18px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
      ctx.fillStyle = '#0F172A';
      ctx.fillText(n.symbol, cx + 1, cy + 1);
      ctx.fillStyle = n.color;
      ctx.fillText(n.symbol, cx, cy);

      if (n.label) {
        ctx.font = '800 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        ctx.fillStyle = '#0F172A';
        ctx.fillText(n.label, cx + 1, cy - 15);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(n.label, cx, cy - 16);
      }
      ctx.restore();
    }
  }

  function drawComboPill(ctx) {
    const label = `Combo: x${combo} (+${pitchOffset})`;
    const palette = getComboPalette(combo);

    ctx.save();
    ctx.font = '800 12px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    const textW = ctx.measureText(label).width;
    const pillX = 10;
    const pillY = 10;
    const pillW = Math.ceil(textW + 30);
    const pillH = 26;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.strokeStyle = combo > 0 ? palette.primary : 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1.4;
    roundRectPath(ctx, pillX, pillY, pillW, pillH, 13);
    ctx.fill();
    ctx.stroke();

    // Status dot
    ctx.fillStyle = combo > 0 ? palette.primary : '#64748B';
    ctx.beginPath();
    ctx.arc(pillX + 13, pillY + pillH * 0.5, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pillX + 22, pillY + pillH * 0.5 + 0.5);

    // Subtle combo decay bar along bottom of pill
    if (combo > 0) {
      const allCollected = countCollected() >= COIN_COUNT;
      const limit = allCollected ? FULL_CLEAR_RESET_DELAY : COMBO_TIMEOUT;
      const remaining = clamp(1 - timeSincePickup / limit, 0, 1);
      ctx.fillStyle = palette.primary;
      ctx.globalAlpha = 0.85;
      roundRectPath(ctx, pillX + 10, pillY + pillH - 3.5, (pillW - 20) * remaining, 2, 1);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawPitchGauge(ctx) {
    const gaugeX = 435;
    const gaugeY = 54;
    const gaugeW = 35;
    const gaugeH = 236;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1.2;
    roundRectPath(ctx, gaugeX, gaugeY, gaugeW, gaugeH, 10);
    ctx.fill();
    ctx.stroke();

    // Header note icon + top label
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '800 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('+80', gaugeX + gaugeW * 0.5, gaugeY + 14);

    const slotTop = gaugeY + 26;
    const slotBottom = gaugeY + gaugeH - 28;
    const totalSlotsH = slotBottom - slotTop;
    const gap = 4;
    const segH = (totalSlotsH - gap * (COIN_COUNT - 1)) / COIN_COUNT;
    const segW = gaugeW - 12;
    const segX = gaugeX + 6;

    for (let i = 0; i < COIN_COUNT; i += 1) {
      const stepNum = i + 1; // 1 = bottom (+10), 8 = top (+80)
      const segY = slotBottom - stepNum * segH - i * gap;
      const lit = combo >= stepNum;
      const segPalette = getComboPalette(stepNum);

      if (lit) {
        ctx.fillStyle = segPalette.glow;
        roundRectPath(ctx, segX - 2, segY - 1, segW + 4, segH + 2, 4);
        ctx.fill();

        ctx.fillStyle = segPalette.primary;
        ctx.strokeStyle = segPalette.secondary;
        ctx.lineWidth = 1;
        roundRectPath(ctx, segX, segY, segW, segH, 3);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(51, 65, 85, 0.72)';
        roundRectPath(ctx, segX, segY, segW, segH, 3);
        ctx.fill();
      }
    }

    // Bottom readout (+0 to +80)
    const activePalette = getComboPalette(Math.max(1, combo));
    ctx.fillStyle = combo > 0 ? activePalette.primary : '#94A3B8';
    ctx.font = '800 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.fillText(`+${pitchOffset}`, gaugeX + gaugeW * 0.5, gaugeY + gaugeH - 13);
    ctx.restore();
  }

  function render() {
    const ctx = stage.ctx;
    stage.clear();

    drawBackdrop(ctx);
    drawHeroShadow(ctx);

    // Draw uncollected coins
    for (let i = 0; i < coins.length; i += 1) {
      const c = coins[i];
      if (c.collected) continue;
      drawCoin(ctx, stage.toCanvasX(c.x), stage.toCanvasY(c.y), {
        radius: 12,
        spinPhase: c.spinPhase,
        scale: c.popScale,
      });
    }

    // Draw Hero
    const heroPose = !hero.onGround
      ? 'jump'
      : Math.abs(hero.vx) > 5
        ? (Math.floor(hero.runTick) % 2 === 0 ? 'run1' : 'run2')
        : 'idle';

    drawHero(ctx, stage.toCanvasX(hero.x), stage.toCanvasY(hero.y), {
      pose: heroPose,
      facing: hero.facing,
      scaleX: hero.scaleX,
      scaleY: hero.scaleY,
    });

    drawEffects(ctx);
    drawPitchGauge(ctx);
    drawComboPill(ctx);
    sfx?.drawHud?.(ctx);
  }

  function step(dt, elapsed) {
    if (destroyed) return;
    elapsedTime = elapsed;

    updateHero(dt);
    updateCoinsAndCombo(dt);
    updateEffects(dt);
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

  const unsubClick = input.onClick((mx, my) => {
    if (destroyed) return;
    playerControlled = true;

    let clickedCoin = null;
    let bestDist = Infinity;
    for (let i = 0; i < coins.length; i += 1) {
      const c = coins[i];
      if (c.collected) continue;
      const dist = Math.hypot(mx - c.x, my - c.y);
      if (dist <= COIN_CLICK_RADIUS && dist < bestDist) {
        bestDist = dist;
        clickedCoin = c;
      }
    }

    if (clickedCoin) {
      collectCoin(clickedCoin);
    }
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
      coins.length = 0;
      waveRings.length = 0;
      floatingNotes.length = 0;
      sparkles.length = 0;
    },
  };
}
