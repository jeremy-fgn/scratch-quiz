import { HALF_W, STAGE_H, STAGE_W } from '../../engine/stage.js';
import { clamp, drawBroadcastPulse, drawCube, drawSpike, roundRectPath } from '../../engine/sprites.js';

const GROUND_Y = -120;
const CUBE_SIZE = 32;
const CUBE_HALF = CUBE_SIZE * 0.5; // 16
const CUBE_GROUND_Y = GROUND_Y + CUBE_HALF; // -104
const CUBE_X = -90;

const SCROLL_SPEED = 200;
const JUMP_VY = 540;
const GRAVITY = 2250;
const JUMP_DURATION = (2 * JUMP_VY) / GRAVITY; // 0.48s -> exact 90deg arc per jump

const SPIKE_SIZE = 28;
const SPIKE_Y = GROUND_Y + SPIKE_SIZE * 0.5; // -106

const AUTO_RESTART_DELAY = 1.8;
const EQ_BAR_COLORS = ['#22D3EE', '#38BDF8', '#A78BFA', '#E879F9', '#4ADE80'];

/**
 * Mounts the Game Over Broadcast demo onto the shared 480x360 Scratch stage.
 */
export function mount(container, { stage, input, sfx }) {
  void container;

  let destroyed = false;
  let playerControlled = false;
  let elapsedTime = 0;
  let scrollDistance = 0;

  let gameState = 'PLAYING'; // 'PLAYING' | 'GAME_OVER'
  let gameOverTimer = 0;
  let pulseProgress = 0;
  let hitPoint = { x: CUBE_X, y: CUBE_GROUND_Y };
  let bannerDrop = 0;
  let nextSpikeId = 1;
  let trailTimer = 0;
  let skidTimer = 0;

  const cube = {
    x: CUBE_X,
    y: CUBE_GROUND_Y,
    vy: 0,
    direction: 90,
    scaleX: 1,
    scaleY: 1,
    onGround: true,
    visible: true,
    jumpBuf: 0,
  };

  const spikes = [];
  const trails = [];
  const sparks = [];
  const shatterPieces = [];

  function spawnInitialSpikes() {
    spikes.length = 0;
    nextSpikeId = 1;
    const positions = [130, 340, 550, 775];
    for (let i = 0; i < positions.length; i += 1) {
      spikes.push({
        id: nextSpikeId,
        x: positions[i],
        y: SPIKE_Y,
        size: SPIKE_SIZE,
      });
      nextSpikeId += 1;
    }
  }

  function reset(keepPlayerControl = false) {
    if (destroyed) return;
    playerControlled = Boolean(keepPlayerControl);
    gameState = 'PLAYING';
    gameOverTimer = 0;
    pulseProgress = 0;
    bannerDrop = 0;
    trailTimer = 0;
    skidTimer = 0;

    cube.x = CUBE_X;
    cube.y = CUBE_GROUND_Y;
    cube.vy = 0;
    cube.direction = 90;
    cube.scaleX = 1;
    cube.scaleY = 1;
    cube.onGround = true;
    cube.visible = true;
    cube.jumpBuf = 0;

    trails.length = 0;
    sparks.length = 0;
    shatterPieces.length = 0;
    spawnInitialSpikes();
    sfx?.clear?.();
  }

  function spawnShatter(x, y) {
    shatterPieces.length = 0;
    for (let i = 0; i < 18; i += 1) {
      const angle = (i / 18) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const speed = 95 + Math.random() * 195;
      shatterPieces.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed + 135,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 14,
        size: 5 + Math.random() * 6,
        color: i % 3 === 0 ? '#4ADE80' : i % 3 === 1 ? '#22D3EE' : '#ECFEFF',
        life: 0,
        maxLife: 0.75 + Math.random() * 0.35,
      });
    }
  }

  function spawnSkidSpark(x, y, vx, vy) {
    sparks.push({
      x,
      y,
      vx,
      vy,
      size: 3 + Math.random() * 2,
      life: 0,
      maxLife: 0.25 + Math.random() * 0.12,
    });
  }

  function triggerJump() {
    if (gameState !== 'PLAYING') return;
    if (!cube.onGround) {
      cube.jumpBuf = 0.08;
      return;
    }
    cube.onGround = false;
    cube.vy = JUMP_VY;
    cube.jumpBuf = 0;
    cube.scaleX = 0.82;
    cube.scaleY = 1.22;
    sfx?.emitJump?.();

    for (let i = 0; i < 5; i += 1) {
      spawnSkidSpark(
        cube.x - 10,
        GROUND_Y + 2,
        -120 - Math.random() * 90,
        35 + Math.random() * 85,
      );
    }
  }

  function triggerGameOver(spike) {
    if (gameState === 'GAME_OVER') return;
    gameState = 'GAME_OVER';
    gameOverTimer = 0;
    pulseProgress = 0;
    bannerDrop = 0;

    cube.visible = false;
    hitPoint = {
      x: (cube.x + spike.x) * 0.5,
      y: Math.min(cube.y, spike.y + 8),
    };

    spawnShatter(cube.x, cube.y);
    sfx?.emitHit?.();
  }

  function checkSpikeCollision(spike) {
    // Fair inset triangular spike check against cube AABB
    const cubeLeft = cube.x - CUBE_HALF + 3;
    const cubeRight = cube.x + CUBE_HALF - 3;
    const cubeBottom = cube.y - CUBE_HALF + 2;
    const cubeTop = cube.y + CUBE_HALF - 3;

    const halfSpike = spike.size * 0.5;
    const spikeLeft = spike.x - halfSpike + 4;
    const spikeRight = spike.x + halfSpike - 4;
    const spikeBottom = spike.y - halfSpike;
    const spikeTop = spike.y + halfSpike - 4;

    if (
      cubeRight < spikeLeft ||
      cubeLeft > spikeRight ||
      cubeTop < spikeBottom ||
      cubeBottom > spikeTop
    ) {
      return false;
    }

    // Check triangle width at cube's bottom edge
    const heightRatio = clamp((spikeTop - cubeBottom) / (spikeTop - spikeBottom), 0, 1);
    const halfWidthAtBottom = Math.max(2.5, (halfSpike - 3.5) * heightRatio);
    return Math.abs(cube.x - spike.x) <= halfWidthAtBottom + CUBE_HALF - 4;
  }

  function updateAttractJump() {
    if (!cube.onGround) return;
    for (let i = 0; i < spikes.length; i += 1) {
      const sp = spikes[i];
      // Jump cleanly over spikes 1 and 2; intentionally clip spike 3
      if (sp.id >= 3) continue;
      const distAhead = sp.x - cube.x;
      if (distAhead > 18 && distAhead <= 52) {
        triggerJump();
        break;
      }
    }
  }

  function updatePlaying(dt) {
    scrollDistance += SCROLL_SPEED * dt;

    if (!playerControlled) {
      updateAttractJump();
    } else if (input.isKeyDown('space') || input.isKeyDown('ArrowUp') || input.isKeyDown('w')) {
      if (cube.onGround) {
        triggerJump();
      }
    }

    if (cube.jumpBuf > 0 && cube.onGround) {
      triggerJump();
    } else {
      cube.jumpBuf = Math.max(0, cube.jumpBuf - dt);
    }

    if (!cube.onGround) {
      cube.vy -= GRAVITY * dt;
      cube.y += cube.vy * dt;
      cube.direction += (90 / JUMP_DURATION) * dt;

      if (cube.y <= CUBE_GROUND_Y) {
        cube.y = CUBE_GROUND_Y;
        cube.vy = 0;
        cube.onGround = true;
        cube.direction = Math.round(cube.direction / 90) * 90;
        cube.scaleX = 1.24;
        cube.scaleY = 0.78;
      }
    } else {
      cube.y = CUBE_GROUND_Y;
      cube.direction = Math.round(cube.direction / 90) * 90;
    }

    const spring = 1 - Math.exp(-18 * dt);
    cube.scaleX += (1 - cube.scaleX) * spring;
    cube.scaleY += (1 - cube.scaleY) * spring;

    // Trail squares
    trailTimer += dt;
    if (trailTimer >= 0.032) {
      trailTimer = 0;
      trails.push({
        x: cube.x - 6,
        y: cube.y,
        direction: cube.direction,
        size: CUBE_SIZE * 0.74,
        alpha: 0.55,
      });
    }

    // Ground skid sparks
    if (cube.onGround) {
      skidTimer += dt;
      if (skidTimer >= 0.045) {
        skidTimer = 0;
        spawnSkidSpark(
          cube.x - 13 + (Math.random() - 0.5) * 4,
          GROUND_Y + 2,
          -SCROLL_SPEED - 40 - Math.random() * 60,
          25 + Math.random() * 55,
        );
      }
    }

    // Advance spikes and recycle off-screen spikes
    let rightmostX = -Infinity;
    for (let i = 0; i < spikes.length; i += 1) {
      spikes[i].x -= SCROLL_SPEED * dt;
      if (spikes[i].x > rightmostX) rightmostX = spikes[i].x;
    }

    for (let i = 0; i < spikes.length; i += 1) {
      const sp = spikes[i];
      if (sp.x < -HALF_W - 36) {
        const gap = 205 + ((sp.id * 37) % 55);
        sp.x = Math.max(HALF_W + 40, rightmostX + gap);
        sp.id = nextSpikeId;
        nextSpikeId += 1;
        rightmostX = sp.x;
      }
    }

    // Collision check
    for (let i = 0; i < spikes.length; i += 1) {
      if (checkSpikeCollision(spikes[i])) {
        triggerGameOver(spikes[i]);
        break;
      }
    }
  }

  function updateGameOver(dt) {
    gameOverTimer += dt;
    pulseProgress = clamp(gameOverTimer / 0.9, 0, 1);
    bannerDrop = clamp(gameOverTimer / 0.34, 0, 1);

    for (let i = shatterPieces.length - 1; i >= 0; i -= 1) {
      const p = shatterPieces[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        shatterPieces.splice(i, 1);
        continue;
      }
      p.vy -= 720 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vRot * dt;
      if (p.y < GROUND_Y + 2) {
        p.y = GROUND_Y + 2;
        p.vy = Math.abs(p.vy) * 0.38;
        p.vx *= 0.8;
      }
    }

    if (gameOverTimer >= AUTO_RESTART_DELAY) {
      reset(false);
    }
  }

  function updateParticles(dt) {
    for (let i = trails.length - 1; i >= 0; i -= 1) {
      const t = trails[i];
      t.x -= SCROLL_SPEED * dt;
      t.size = Math.max(4, t.size - 42 * dt);
      t.alpha -= 1.8 * dt;
      if (t.alpha <= 0 || t.x < -HALF_W - 24) {
        trails.splice(i, 1);
      }
    }

    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const p = sparks[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        sparks.splice(i, 1);
        continue;
      }
      p.vy -= 420 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(GROUND_Y + 1, p.y + p.vy * dt);
    }
  }

  function drawBackdrop(ctx) {
    const floorCanvasY = stage.toCanvasY(GROUND_Y);

    // Neon indigo/violet corridor gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, floorCanvasY);
    bgGrad.addColorStop(0, '#09061B');
    bgGrad.addColorStop(0.55, '#1B1042');
    bgGrad.addColorStop(1, '#2E1065');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, STAGE_W, floorCanvasY);

    // Distant slow parallax wireframe squares
    const farOffset = (scrollDistance * 0.22) % 96;
    ctx.save();
    ctx.strokeStyle = 'rgba(139, 92, 246, 0.14)';
    ctx.lineWidth = 1.5;
    for (let x = -farOffset; x < STAGE_W + 96; x += 96) {
      ctx.strokeRect(x, 66, 64, 64);
      ctx.strokeRect(x + 14, 80, 36, 36);
    }

    // Midground parallax grid
    const gridSpacing = 40;
    const midOffset = (scrollDistance * 0.5) % gridSpacing;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.11)';
    ctx.lineWidth = 1;
    for (let x = -midOffset; x < STAGE_W; x += gridSpacing) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, floorCanvasY);
      ctx.stroke();
    }
    for (let y = 20; y < floorCanvasY; y += gridSpacing) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(STAGE_W, y);
      ctx.stroke();
    }
    ctx.restore();

    // Floor body
    const floorGrad = ctx.createLinearGradient(0, floorCanvasY, 0, STAGE_H);
    floorGrad.addColorStop(0, '#1E1B4B');
    floorGrad.addColorStop(1, '#090919');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorCanvasY, STAGE_W, STAGE_H - floorCanvasY);

    // Scrolling floor tiles (200 px/s)
    const tileW = 48;
    const floorOffset = scrollDistance % tileW;
    ctx.strokeStyle = 'rgba(129, 140, 248, 0.25)';
    ctx.lineWidth = 1.2;
    for (let x = -floorOffset; x < STAGE_W + tileW; x += tileW) {
      ctx.beginPath();
      ctx.moveTo(x, floorCanvasY + 4);
      ctx.lineTo(x - 14, STAGE_H);
      ctx.stroke();
    }

    // Glowing neon floor rail
    ctx.save();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(0, floorCanvasY);
    ctx.lineTo(STAGE_W, floorCanvasY);
    ctx.stroke();

    ctx.strokeStyle = '#67E8F9';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, floorCanvasY);
    ctx.lineTo(STAGE_W, floorCanvasY);
    ctx.stroke();
    ctx.restore();
  }

  function drawEqualizerStrip(ctx) {
    const pillX = 10;
    const pillY = 10;
    const pillW = 76;
    const pillH = 26;
    const alive = gameState === 'PLAYING';

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.strokeStyle = alive ? 'rgba(56, 189, 248, 0.4)' : 'rgba(239, 68, 68, 0.45)';
    ctx.lineWidth = 1.2;
    roundRectPath(ctx, pillX, pillY, pillW, pillH, 13);
    ctx.fill();
    ctx.stroke();

    // Music note emblem
    ctx.font = '800 13px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = alive ? '#38BDF8' : '#64748B';
    ctx.fillText('♪', pillX + 14, pillY + pillH * 0.5 + 0.5);

    // 5 equalizer bars: bounce when alive, snap flat to 0 height on Game Over
    const baseY = pillY + pillH - 6;
    const maxBarH = 14;
    for (let i = 0; i < 5; i += 1) {
      const bx = pillX + 26 + i * 8.5;
      if (alive) {
        const wave = 0.5 + 0.5 * Math.sin(elapsedTime * 11 + i * 1.35);
        const h = Math.max(3, 3 + wave * (maxBarH - 3));
        ctx.fillStyle = EQ_BAR_COLORS[i];
        roundRectPath(ctx, bx, baseY - h, 5, h, 2);
        ctx.fill();
      } else {
        // Flat baseline slot indicating zero bar height
        ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.fillRect(bx, baseY - 1, 5, 1);
      }
    }

    ctx.restore();
  }

  function drawGameOverBanner(ctx) {
    if (gameState !== 'GAME_OVER') return;
    // Ease-out drop from top
    const eased = 1 - Math.pow(1 - bannerDrop, 3);
    const bannerW = 248;
    const bannerH = 62;
    const bx = (STAGE_W - bannerW) * 0.5;
    const by = -70 + eased * 144; // settles at y = 74

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 2.4;
    roundRectPath(ctx, bx, by, bannerW, bannerH, 12);
    ctx.fill();
    ctx.stroke();

    // Inner accent stripe
    ctx.strokeStyle = 'rgba(254, 202, 202, 0.22)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, bx + 4, by + 4, bannerW - 8, bannerH - 8, 9);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#FCA5A5';
    ctx.font = '900 22px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    ctx.fillText('GAME OVER', STAGE_W * 0.5, by + 25);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 10.5px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    ctx.fillText('Click / Space / R to retry', STAGE_W * 0.5, by + 46);
    ctx.restore();
  }

  function render() {
    const ctx = stage.ctx;
    stage.clear();

    drawBackdrop(ctx);

    // Trail squares
    for (let i = 0; i < trails.length; i += 1) {
      const t = trails[i];
      ctx.save();
      ctx.globalAlpha = clamp(t.alpha, 0, 1);
      ctx.translate(stage.toCanvasX(t.x), stage.toCanvasY(t.y));
      ctx.rotate(((t.direction - 90) * Math.PI) / 180);
      ctx.fillStyle = '#22D3EE';
      ctx.strokeStyle = '#A5F3FC';
      ctx.lineWidth = 1.2;
      roundRectPath(ctx, -t.size * 0.5, -t.size * 0.5, t.size, t.size, 3);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Spikes
    for (let i = 0; i < spikes.length; i += 1) {
      const sp = spikes[i];
      drawSpike(ctx, stage.toCanvasX(sp.x), stage.toCanvasY(sp.y), sp.size, '#FF2442');
    }

    // Cube
    if (cube.visible) {
      drawCube(ctx, stage.toCanvasX(cube.x), stage.toCanvasY(cube.y), {
        cubeSize: CUBE_SIZE,
        direction: cube.direction,
        scaleX: cube.scaleX,
        scaleY: cube.scaleY,
      });
    }

    // Skid sparks
    for (let i = 0; i < sparks.length; i += 1) {
      const p = sparks[i];
      const t = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = '#4ADE80';
      ctx.beginPath();
      ctx.arc(stage.toCanvasX(p.x), stage.toCanvasY(p.y), p.size * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Game Over shatter + signal pulse + banner
    if (gameState === 'GAME_OVER') {
      for (let i = 0; i < shatterPieces.length; i += 1) {
        const p = shatterPieces[i];
        const t = clamp(p.life / p.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = 1 - t;
        ctx.translate(stage.toCanvasX(p.x), stage.toCanvasY(p.y));
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
        ctx.restore();
      }

      drawBroadcastPulse(
        ctx,
        stage.toCanvasX(hitPoint.x),
        stage.toCanvasY(hitPoint.y),
        '!',
        pulseProgress,
      );

      drawGameOverBanner(ctx);
    }

    drawEqualizerStrip(ctx);
    sfx?.drawHud?.(ctx);
  }

  function step(dt, elapsed) {
    if (destroyed) return;
    elapsedTime = elapsed;

    if (gameState === 'PLAYING') {
      updatePlaying(dt);
    } else {
      updateGameOver(dt);
    }
    updateParticles(dt);
    render();
  }

  const unsubKeyDown = input.onKeyDown((key, e) => {
    if (destroyed) return;
    if (e?.repeat) return;

    if (key === 'r') {
      reset(false);
      return;
    }

    if (key === 'space' || key === 'ArrowUp' || key === 'w') {
      if (gameState === 'GAME_OVER') {
        if (gameOverTimer >= 0.18) {
          reset(true);
        }
        return;
      }
      playerControlled = true;
      triggerJump();
    }
  });

  const unsubClick = input.onClick(() => {
    if (destroyed) return;
    if (gameState === 'GAME_OVER') {
      if (gameOverTimer >= 0.18) {
        reset(true);
      }
      return;
    }
    playerControlled = true;
    triggerJump();
  });

  reset(false);
  render();
  stage.startLoop(step);

  return {
    reset: () => reset(false),
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stage.stopLoop();
      unsubKeyDown();
      unsubClick();
      spikes.length = 0;
      trails.length = 0;
      sparks.length = 0;
      shatterPieces.length = 0;
    },
  };
}
