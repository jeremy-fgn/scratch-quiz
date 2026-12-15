import { CATEGORIES } from '../data/avatars.js';
import { escapeHtml, renderRichText } from '../core/blocks.js';
import { shuffleOptions } from '../core/shuffle.js';

const KEY_TO_OPTION = {
  a: 'A',
  b: 'B',
  c: 'C',
  d: 'D',
  '1': 'A',
  '2': 'B',
  '3': 'C',
  '4': 'D',
};

function isEditableTarget(target) {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export function mountClassicView(container, { entry, onAnswer, onNext }) {
  const item = entry.item;
  const category = item.category || 'motion';
  const categoryLabel = CATEGORIES[category]?.label || category;
  const { options, correctKey } = shuffleOptions(item.options, item.answer);

  let answered = false;
  let advanced = false;

  container.innerHTML = `
    <section class="card question-card">
      <div class="question-meta">
        <div class="question-badges">
          <span class="category-badge category-badge--${escapeHtml(category)}">${escapeHtml(categoryLabel)}</span>
          ${entry.everMissed ? '<span class="review-pill">Review Again</span>' : ''}
        </div>
      </div>

      <p class="question-prompt">${renderRichText(item.prompt)}</p>

      <div class="options-grid">
        ${options.map((opt) => `
          <button type="button" class="option-btn" data-option-key="${escapeHtml(opt.key)}">
            <span class="option-key">${escapeHtml(opt.key)}</span>
            <span class="option-text">${renderRichText(opt.text)}</span>
          </button>
        `).join('')}
      </div>

      <div data-feedback-slot></div>
    </section>
  `;

  const optionBtns = Array.from(container.querySelectorAll('.option-btn'));
  const feedbackSlot = container.querySelector('[data-feedback-slot]');

  const triggerNext = () => {
    if (!answered || advanced) return;
    advanced = true;
    onNext?.();
  };

  const selectOption = (selectedKey) => {
    if (answered) return;
    const selectedBtn = optionBtns.find((btn) => btn.dataset.optionKey === selectedKey);
    if (!selectedBtn) return;

    answered = true;
    const isCorrect = selectedKey === correctKey;

    for (const btn of optionBtns) {
      btn.disabled = true;
      const key = btn.dataset.optionKey;
      if (key === selectedKey) {
        btn.classList.add('is-selected');
      }
      if (key === correctKey) {
        btn.classList.add('is-correct');
      } else if (key === selectedKey && !isCorrect) {
        btn.classList.add('is-wrong');
      }
    }

    onAnswer?.(isCorrect);

    if (feedbackSlot) {
      const titleText = isCorrect
        ? 'Correct!'
        : `Not quite — Option ${correctKey} is correct.`;
      const missHint = isCorrect
        ? ''
        : ' No worries — this question will return soon for mastery!';

      feedbackSlot.innerHTML = `
        <div class="feedback-box ${isCorrect ? 'is-correct' : 'is-wrong'}">
          <p class="feedback-title">${escapeHtml(titleText)}</p>
          <p class="feedback-body">${renderRichText(item.explanation || '')}${escapeHtml(missHint)}</p>
          <div class="feedback-actions">
            <button type="button" class="btn btn-primary" data-next>Continue</button>
          </div>
        </div>
      `;

      const nextBtn = feedbackSlot.querySelector('[data-next]');
      nextBtn?.addEventListener('click', triggerNext);
    }
  };

  const handleOptionClick = (event) => {
    selectOption(event.currentTarget.dataset.optionKey);
  };

  const handleKeydown = (event) => {
    if (isEditableTarget(event.target)) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    if (!answered) {
      const mapped = KEY_TO_OPTION[event.key.toLowerCase()];
      if (mapped) {
        event.preventDefault();
        selectOption(mapped);
      }
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      triggerNext();
    }
  };

  for (const btn of optionBtns) {
    btn.addEventListener('click', handleOptionClick);
  }
  window.addEventListener('keydown', handleKeydown);

  return {
    destroy() {
      window.removeEventListener('keydown', handleKeydown);
      for (const btn of optionBtns) {
        btn.removeEventListener('click', handleOptionClick);
      }
      container.innerHTML = '';
    },
  };
}
