import { STAGE_H, STAGE_W } from '../../engine/stage.js';
import { clamp, drawCube, drawVariableMonitor, roundRectPath } from '../../engine/sprites.js';

const GROUND_Y = -130;
const CUBE_SIZE = 30;
const CUBE_HALF = CUBE_SIZE * 0.5; // 15
const FOOT_OVERLAP_HALF = CUBE_HALF - 2; // 13
const MIN_X = -240 + CUBE_HALF;
const MAX_X = 240 - CUBE_HALF;

const TICK_DT = 1 / 30; // Discrete Scratch 30-Hz physics step
const JUMP_VY = 12;
const GRAVITY_STEP = 1;
const MOVE_STEP = 6; // 180 Scratch units/sec at 30 Hz

const PLATFORMS = [
  { id: 'p1', x1: -140, x2: -40, y: -55, h: 12 },
  { id: 'p2', x1: 50, x2: 155, y: -10, h: 12 },
];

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

/**
 * Mounts the Vertical Velocity & Gravity platformer demo onto the shared 480x360 Scratch stage.
 */
export function mount(container, { stage, input, sfx }) {
  void container;

  let destroyed = false;
  let playerControlled = false;
  let elapsedTime = 0;
  let accumulator = 0;
  let jumpBufferTicks = 0;

  const cube = {
    x: -170,
    y: GROUND_Y + CUBE_HALF,
    vy: 0,
    onGround: true,
    platform: null,
    facing: 1,
    scaleX: 1,
    scaleY: 1,
  };

  const attract = {
    phase: 'TO_P1', // 'TO_P1' | 'TO_P2' | 'ON_P2_HOP' | 'DROP_OFF_P2' | 'GROUND_RETURN'
    hoppedOnP2: false,
    waitTicks: 0,
  };

  const arcDots = [];

  function triggerJump() {
    cube.vy = JUMP_VY;
    cube.onGround = false;
    cube.platform = null;
    cube.scaleX = 0.82;
    cube.scaleY = 1.22;
    arcDots.push({ x: cube.x, y: cube.y, vy: cube.vy, age: 0 });
    sfx?.emitJump?.();
  }

  function reset() {
    if (destroyed) return;
    playerControlled = false;
    accumulator = 0;
    jumpBufferTicks = 0;

    cube.x = -170;
    cube.y = GROUND_Y + CUBE_HALF;
    cube.vy = 0;
    cube.onGround = true;
    cube.platform = null;
    cube.facing = 1;
    cube.scaleX = 1;
    cube.scaleY = 1;

    attract.phase = 'TO_P1';
    attract.hoppedOnP2 = false;
    attract.waitTicks = 6;

    arcDots.length = 0;
  }

  function isOverPlatform(x, plat) {
    return x + FOOT_OVERLAP_HALF > plat.x1 && x - FOOT_OVERLAP_HALF < plat.x2;
  }

  function computeAttractTick() {
    if (attract.waitTicks > 0) {
      attract.waitTicks -= 1;
      return { move: 0, jump: false };
    }

    let move = 0;
    let jump = false;

    if (attract.phase === 'TO_P1') {
      if (cube.onGround && cube.platform === PLATFORMS[0]) {
        attract.phase = 'TO_P2';
        attract.waitTicks = 4;
      } else if (cube.onGround && cube.platform === null) {
        if (cube.x < -166) {
          move = 1;
        } else if (cube.x > -156) {
          move = -1;
        } else {
          move = 1;
          jump = true;
        }
      } else {
        // Airborne heading toward platform 1
        if (cube.x < -75) move = 1;
      }
    } else if (attract.phase === 'TO_P2') {
      if (cube.onGround && cube.platform === PLATFORMS[1]) {
        attract.phase = 'ON_P2_HOP';
        attract.hoppedOnP2 = false;
        attract.waitTicks = 5;
      } else if (cube.onGround && cube.platform === PLATFORMS[0]) {
        if (cube.x < -60) {
          move = 1;
        } else if (cube.x > -50) {
          move = -1;
        } else {
          move = 1;
          jump = true;
        }
      } else if (cube.onGround && cube.platform === null) {
        attract.phase = 'TO_P1';
      } else {
        // Airborne heading toward platform 2
        if (cube.x < 85) move = 1;
      }
    } else if (attract.phase === 'ON_P2_HOP') {
      if (cube.onGround && cube.platform === PLATFORMS[1]) {
        if (!attract.hoppedOnP2) {
          if (cube.x < 105) {
            move = 1;
          } else {
            attract.hoppedOnP2 = true;
            jump = true;
          }
        } else {
          attract.phase = 'DROP_OFF_P2';
          attract.waitTicks = 5;
        }
      } else if (cube.onGround && cube.platform === null) {
        attract.phase = 'GROUND_RETURN';
      }
    } else if (attract.phase === 'DROP_OFF_P2') {
      if (cube.onGround && cube.platform === null) {
        attract.phase = 'GROUND_RETURN';
        attract.waitTicks = 4;
      } else {
        move = 1;
      }
    } else if (attract.phase === 'GROUND_RETURN') {
      if (!cube.onGround) {
        move = -1;
      } else if (cube.x > 105) {
        move = -1;
      } else if (cube.x > 80) {
        move = -1;
        jump = true;
      } else if (cube.x > -162) {
        move = -1;
      } else {
        attract.phase = 'TO_P1';
        attract.waitTicks = 6;
      }
    }

    return { move, jump };
  }

  function stepPhysicsTick() {
    let moveDir = 0;
    let wantsJump = false;

    if (playerControlled) {
      const left = input.isKeyDown('ArrowLeft') || input.isKeyDown('a');
      const right = input.isKeyDown('ArrowRight') || input.isKeyDown('d');
      if (left && !right) moveDir = -1;
      if (right && !left) moveDir = 1;
      if (jumpBufferTicks > 0) {
        wantsJump = true;
      }
    } else {
      const aiCmd = computeAttractTick();
      moveDir = aiCmd.move;
      wantsJump = aiCmd.jump;
    }

    if (jumpBufferTicks > 0) {
      jumpBufferTicks -= 1;
    }

    if (moveDir !== 0) {
      cube.facing = moveDir;
      cube.x = clamp(cube.x + moveDir * MOVE_STEP, MIN_X, MAX_X);
    }

    // Walked off platform edge?
    if (cube.onGround && cube.platform && !isOverPlatform(cube.x, cube.platform)) {
      cube.onGround = false;
      cube.platform = null;
    }

    if (wantsJump && cube.onGround) {
      triggerJump();
      jumpBufferTicks = 0;
    }

    if (!cube.onGround) {
      const prevBottom = cube.y - CUBE_HALF;

      // Scratch 30-Hz discrete gravity integration:
      // y changes by vy, vy decreases by 1 per tick (apex +78 clears -130 -> -55 cleanly).
      cube.y += cube.vy;
      cube.vy -= GRAVITY_STEP;

      const newBottom = cube.y - CUBE_HALF;

      // Check one-way platform landings when descending
      if (cube.vy <= 0) {
        for (let i = 0; i < PLATFORMS.length; i += 1) {
          const plat = PLATFORMS[i];
          if (isOverPlatform(cube.x, plat) && prevBottom >= plat.y - 0.5 && newBottom <= plat.y) {
            cube.y = plat.y + CUBE_HALF;
            cube.vy = 0;
            cube.onGround = true;
            cube.platform = plat;
            cube.scaleX = 1.2;
            cube.scaleY = 0.82;
            break;
          }
        }
      }

      // Check main ground landing
      if (!cube.onGround && cube.y - CUBE_HALF <= GROUND_Y) {
        cube.y = GROUND_Y + CUBE_HALF;
        cube.vy = 0;
        cube.onGround = true;
        cube.platform = null;
        cube.scaleX = 1.2;
        cube.scaleY = 0.82;
      }

      arcDots.push({ x: cube.x, y: cube.y, vy: cube.vy, age: 0 });
      if (arcDots.length > 44) {
        arcDots.shift();
      }
    }
  }

  function update(dt) {
    accumulator += dt;
    while (accumulator >= TICK_DT) {
      accumulator -= TICK_DT;
      stepPhysicsTick();
    }

    // Smooth squash & stretch recovery
    const recover = 1 - Math.exp(-16 * dt);
    cube.scaleX += (1 - cube.scaleX) * recover;
    cube.scaleY += (1 - cube.scaleY) * recover;

    // Fade parabolic arc dots
    for (let i = arcDots.length - 1; i >= 0; i -= 1) {
      arcDots[i].age += dt;
      if (arcDots[i].age >= 1.45) {
        arcDots.splice(i, 1);
      }
    }
  }

  function drawBackdrop(ctx) {
    // Deep indigo-to-blue synth gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, STAGE_H);
    bgGrad.addColorStop(0, '#0B102E');
    bgGrad.addColorStop(0.65, '#172554');
    bgGrad.addColorStop(1, '#1E1B4B');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    // Subtle synth-grid lines
    const groundCy = stage.toCanvasY(GROUND_Y);
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.11)';
    ctx.lineWidth = 1;

    for (let sx = -200; sx <= 200; sx += 40) {
      const cx = stage.toCanvasX(sx);
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, groundCy);
      ctx.stroke();
    }

    for (let sy = -90; sy <= 150; sy += 40) {
      const cy = stage.toCanvasY(sy);
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(STAGE_W, cy);
      ctx.stroke();
    }

    // Ground slab
    const groundGrad = ctx.createLinearGradient(0, groundCy, 0, STAGE_H);
    groundGrad.addColorStop(0, '#1E3A8A');
    groundGrad.addColorStop(1, '#090D24');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, groundCy, STAGE_W, STAGE_H - groundCy);

    // Ground top neon trim
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, groundCy);
    ctx.lineTo(STAGE_W, groundCy);
    ctx.stroke();

    // Subtle perspective tick marks along ground
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 1.2;
    for (let sx = -220; sx <= 220; sx += 40) {
      const topX = stage.toCanvasX(sx);
      const botX = stage.toCanvasX(sx * 1.18);
      ctx.beginPath();
      ctx.moveTo(topX, groundCy);
      ctx.lineTo(botX, STAGE_H);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPlatforms(ctx) {
    ctx.save();
    for (let i = 0; i < PLATFORMS.length; i += 1) {
      const p = PLATFORMS[i];
      const left = stage.toCanvasX(p.x1);
      const right = stage.toCanvasX(p.x2);
      const top = stage.toCanvasY(p.y);
      const w = right - left;

      // Soft drop glow under platform
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      roundRectPath(ctx, left - 2, top + 2, w + 4, p.h + 4, 6);
      ctx.fill();

      const grad = ctx.createLinearGradient(left, top, left, top + p.h);
      grad.addColorStop(0, '#312E81');
      grad.addColorStop(1, '#1E1B4B');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#60A5FA';
      ctx.lineWidth = 1.8;
      roundRectPath(ctx, left, top, w, p.h, 5);
      ctx.fill();
      ctx.stroke();

      // Top highlight bar
      ctx.fillStyle = '#38BDF8';
      roundRectPath(ctx, left + 2, top + 1, w - 4, 3, 1.5);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawArcDots(ctx) {
    if (arcDots.length === 0) return;
    ctx.save();
    for (let i = 0; i < arcDots.length; i += 1) {
      const dot = arcDots[i];
      const alpha = clamp(1 - dot.age / 1.45, 0, 1);
      const cx = stage.toCanvasX(dot.x);
      const cy = stage.toCanvasY(dot.y);
      const r = 2 + 2.2 * alpha;

      let color = '#FACC15';
      if (dot.vy > 1) color = '#4ADE80';
      else if (dot.vy < -1) color = '#FB7185';

      ctx.globalAlpha = alpha * 0.78;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawVelocityArrow(ctx) {
    const vyRounded = Math.round(cube.vy);
    if (vyRounded === 0) return;

    const cubeCx = stage.toCanvasX(cube.x);
    const cubeCy = stage.toCanvasY(cube.y);
    const sideOffset = cube.x > 185 ? -26 : 26;
    const ax = cubeCx + sideOffset;

    const isUp = vyRounded > 0;
    const color = isUp ? '#4ADE80' : '#FB7185';
    const len = clamp(Math.abs(vyRounded) * 4.5, 8, 72);
    const tipY = isUp ? cubeCy - len : cubeCy + len;
    const dir = isUp ? -1 : 1;

    ctx.save();
    // Small tick connecting cube side to arrow base
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.4)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cubeCx + Math.sign(sideOffset) * 16, cubeCy);
    ctx.lineTo(ax, cubeCy);
    ctx.stroke();

    // Arrow shaft
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ax, cubeCy);
    ctx.lineTo(ax, tipY - dir * 5);
    ctx.stroke();

    // Arrowhead
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ax, tipY);
    ctx.lineTo(ax - 6, tipY - dir * 9);
    ctx.lineTo(ax + 6, tipY - dir * 9);
    ctx.closePath();
    ctx.fill();

    // Numeric vy tag beside arrow tip
    const tagText = `${vyRounded > 0 ? '+' : ''}${vyRounded}`;
    ctx.font = '800 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    const tagX = cube.x > 185 ? ax - 14 : ax + 14;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(tagText, tagX, tipY);

    ctx.restore();
  }

  function drawBottomHint(ctx) {
    const text = '←/→ or A/D: Move · Space/↑/W/Click: Jump · R: Reset';
    ctx.save();
    ctx.font = '600 10px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    const tw = ctx.measureText(text).width;
    const pillW = Math.ceil(tw + 20);
    const pillH = 20;
    const px = (STAGE_W - pillW) * 0.5;
    const py = STAGE_H - pillH - 8;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.25)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, px, py, pillW, pillH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#CBD5E1';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, STAGE_W * 0.5, py + pillH * 0.5 + 0.5);
    ctx.restore();
  }

  function render() {
    const ctx = stage.ctx;
    stage.clear();

    drawBackdrop(ctx);
    drawPlatforms(ctx);
    drawArcDots(ctx);

    // Subtle ground shadow directly below cube when near a surface
    const cx = stage.toCanvasX(cube.x);
    const cy = stage.toCanvasY(cube.y);
    drawCube(ctx, cx, cy, {
      cubeSize: CUBE_SIZE,
      scaleX: cube.scaleX,
      scaleY: cube.scaleY,
      direction: cube.facing === -1 ? 82 : 98,
    });

    drawVelocityArrow(ctx);

    const vyRounded = Math.round(cube.vy);
    drawVariableMonitor(ctx, 14, 14, 'y velocity', vyRounded);
    drawBottomHint(ctx);

    sfx?.drawHud?.(ctx);
  }

  function step(dt, elapsed) {
    if (destroyed) return;
    elapsedTime = elapsed;
    void elapsedTime;
    update(dt);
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
    if (key === 'space' || key === ' ' || key === 'ArrowUp' || key === 'w') {
      jumpBufferTicks = 3;
    }
  });

  const unsubClick = input.onClick(() => {
    if (destroyed) return;
    playerControlled = true;
    jumpBufferTicks = 3;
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
      arcDots.length = 0;
    },
  };
}
