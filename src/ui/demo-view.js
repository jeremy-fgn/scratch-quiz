import { escapeHtml, renderRichText } from '../core/blocks.js';
import { shuffleOptions } from '../core/shuffle.js';
import { CATEGORIES } from '../data/avatars.js';
import { loadDemoModule } from '../demos/registry.js';
import { createSoundHud } from '../engine/sound-hud.js';
import { createInput } from '../engine/input.js';
import { roundRectPath } from '../engine/sprites.js';
import { createStage, STAGE_H, STAGE_W } from '../engine/stage.js';

function drawPlaceholderStage(stage, item) {
  const { ctx } = stage;
  stage.clear('#0F172A');

  // Subtle Scratch grid lines
  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 1;
  for (let gx = 40; gx < STAGE_W; gx += 40) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, STAGE_H);
    ctx.stroke();
  }
  for (let gy = 40; gy < STAGE_H; gy += 40) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(STAGE_W, gy);
    ctx.stroke();
  }

  // Center placeholder badge
  ctx.fillStyle = 'rgba(30, 41, 59, 0.92)';
  ctx.strokeStyle = '#4C97FF';
  ctx.lineWidth = 2;
  roundRectPath(ctx, 60, 110, STAGE_W - 120, 140, 14);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#93C5FD';
  ctx.font = '800 13px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.fillText('DEMO MODULE PENDING', STAGE_W * 0.5, 145);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 18px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.fillText(item.conceptName || 'Interactive Demo', STAGE_W * 0.5, 180);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.fillText(item.demoId || item.id || '', STAGE_W * 0.5, 214);
  ctx.restore();
}

export function mountDemoView(container, { entry, onAnswer, onNext }) {
  const item = entry.item;
  const cat = item.category || 'motion';
  const catLabel = CATEGORIES[cat]?.label || cat;
  const shuffled = shuffleOptions(item.options, item.answer);

  let answered = false;
  let advanced = false;
  let destroyed = false;
  let demoModule = null;
  let demoInstance = null;

  const section = document.createElement('section');
  section.className = 'card question-card demo-layout';

  const reviewBadgeHtml = entry.everMissed
    ? '<span class="review-pill">↻ Review Again</span>'
    : '';

  const optionsHtml = shuffled.options
    .map(
      (opt) => `
        <button type="button" class="option-btn" data-key="${escapeHtml(opt.key)}">
          <span class="option-key">${escapeHtml(opt.key)}</span>
          <span class="option-text">${renderRichText(opt.text)}</span>
        </button>
      `,
    )
    .join('');

  section.innerHTML = `
    <div class="question-meta">
      <div class="question-badges">
        <span class="category-badge category-badge--${escapeHtml(cat)}">${escapeHtml(catLabel)}</span>
        ${reviewBadgeHtml}
      </div>
    </div>
    <p class="question-prompt">${renderRichText(item.prompt || 'What game coding concept is being demonstrated here?')}</p>
    <div class="stage-shell">
      <div class="stage-canvas-frame"></div>
      <div class="demo-toolbar">
        <div class="demo-toolbar-actions">
          <button type="button" class="btn btn-secondary" data-action="reset">↻ Reset Demo</button>
        </div>
        <div class="controls-hint">${escapeHtml(item.controlsHint || '')}</div>
      </div>
    </div>
    <div class="options-grid" role="group" aria-label="Answer choices">
      ${optionsHtml}
    </div>
    <div class="feedback-box" hidden>
      <p class="feedback-title"></p>
      <p class="feedback-body"></p>
      <div class="feedback-actions">
        <button type="button" class="btn btn-primary" data-action="next">Continue →</button>
      </div>
    </div>
  `;

  container.innerHTML = '';
  container.appendChild(section);

  const canvasFrame = section.querySelector('.stage-canvas-frame');
  const controlsEl = section.querySelector('.controls-hint');
  const resetBtn = section.querySelector('[data-action="reset"]');
  const optionBtns = Array.from(section.querySelectorAll('.option-btn'));
  const feedbackBox = section.querySelector('.feedback-box');
  const feedbackTitle = section.querySelector('.feedback-title');
  const feedbackBody = section.querySelector('.feedback-body');
  const nextBtn = section.querySelector('[data-action="next"]');

  const stage = createStage(canvasFrame);
  const input = createInput(stage.canvas);
  const sfx = createSoundHud();

  function mountLoadedDemo() {
    if (destroyed) return;
    if (!demoModule || typeof demoModule.mount !== 'function') {
      drawPlaceholderStage(stage, item);
      return;
    }
    demoInstance = demoModule.mount(canvasFrame, {
      stage,
      input,
      sfx,
      controlsEl,
    });
  }

  loadDemoModule(item.demoId || item.id)
    .then((mod) => {
      if (destroyed) return;
      demoModule = mod;
      mountLoadedDemo();
    })
    .catch(() => {
      if (!destroyed) {
        drawPlaceholderStage(stage, item);
      }
    });

  function handleReset() {
    if (destroyed) return;
    sfx.clear();
    if (demoInstance && typeof demoInstance.reset === 'function') {
      demoInstance.reset();
    } else if (demoModule && typeof demoModule.mount === 'function') {
      try {
        demoInstance?.destroy?.();
      } catch {}
      demoInstance = null;
      stage.stopLoop();
      stage.clear();
      mountLoadedDemo();
    } else {
      drawPlaceholderStage(stage, item);
    }
    resetBtn.blur();
  }

  function handleOptionClick(e) {
    if (answered || destroyed) return;
    const btn = e.currentTarget;
    const chosenKey = btn.dataset.key;
    const isCorrect = chosenKey === shuffled.correctKey;

    answered = true;
    btn.classList.add('is-selected', isCorrect ? 'is-correct' : 'is-wrong');

    for (const optBtn of optionBtns) {
      optBtn.disabled = true;
      if (!isCorrect && optBtn.dataset.key === shuffled.correctKey) {
        optBtn.classList.add('is-correct');
      }
    }

    const conceptSuffix = item.conceptName ? ` — ${item.conceptName}` : '';
    feedbackBox.hidden = false;
    feedbackBox.classList.remove('is-correct', 'is-wrong');
    feedbackBox.classList.add(isCorrect ? 'is-correct' : 'is-wrong');
    feedbackTitle.textContent = isCorrect
      ? `✓ Correct!${conceptSuffix}`
      : `✗ Not quite${conceptSuffix}`;
    feedbackBody.innerHTML = renderRichText(item.explanation || '');

    onAnswer?.(isCorrect);
  }

  function triggerNext() {
    if (!answered || advanced || destroyed) return;
    advanced = true;
    onNext?.();
  }

  function handleNextClick() {
    triggerNext();
  }

  function handleKeyDown(e) {
    if (destroyed || !answered) return;
    if (e.key === 'Enter' && e.target?.tagName !== 'BUTTON') {
      e.preventDefault();
      triggerNext();
    }
  }

  resetBtn.addEventListener('click', handleReset);
  nextBtn.addEventListener('click', handleNextClick);
  for (const btn of optionBtns) {
    btn.addEventListener('click', handleOptionClick);
  }
  window.addEventListener('keydown', handleKeyDown);

  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;

      window.removeEventListener('keydown', handleKeyDown);
      resetBtn.removeEventListener('click', handleReset);
      nextBtn.removeEventListener('click', handleNextClick);
      for (const btn of optionBtns) {
        btn.removeEventListener('click', handleOptionClick);
      }

      try {
        demoInstance?.destroy?.();
      } finally {
        demoInstance = null;
        try {
          input.destroy();
        } finally {
          try {
            sfx.destroy();
          } finally {
            stage.destroy();
            container.innerHTML = '';
          }
        }
      }
    },
  };
}
