import { AVATARS } from '../data/avatars.js';
import { SESSION_MIX } from '../core/session.js';
import { escapeHtml } from '../core/blocks.js';
import { clearHistory } from '../core/storage.js';

const QUESTION_COUNTS = [10, 20, 30, 40];
const DEFAULT_USERNAME = 'Scratch Coder';

function formatMixHint(count, availableDemoCount) {
  const mix = SESSION_MIX[count] || { classic: count, demo: 0, tierlist: 0 };
  const actualDemo = Math.min(mix.demo, Math.max(0, availableDemoCount));
  const actualClassic = mix.classic + (mix.demo - actualDemo);
  if (actualDemo > 0) {
    return `${actualClassic} Classic · ${actualDemo} Demo · ${mix.tierlist} Tierlist`;
  }
  return `${actualClassic} Classic · ${mix.tierlist} Tierlist`;
}

function formatHistoryDate(isoString) {
  if (!isoString) return 'Unknown date';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function renderHistoryMarkup(history) {
  if (!Array.isArray(history) || history.length === 0) {
    return '<p class="history-empty">No completed sessions yet. Start a quiz to track your scores!</p>';
  }

  return history
    .map((entry) => {
      const dateLabel = escapeHtml(formatHistoryDate(entry.date));
      const count = Number(entry.questionCount) || 0;
      const accuracy = Number(entry.accuracyPct ?? 0);
      const firstTry = Number(entry.firstTryCorrect ?? 0);
      const totalScored = Number(entry.totalScored ?? 0);
      const tierlists = Number(entry.tierlistsCompleted ?? 0);
      const tierText = tierlists > 0 ? ` · ${tierlists} tierlist${tierlists === 1 ? '' : 's'}` : '';

      return `
        <div class="history-item">
          <div>
            <strong>${count} Questions</strong>
            <span class="tierlist-subtitle"> · ${dateLabel}</span>
          </div>
          <div>
            <strong>${accuracy}%</strong>
            <span class="tierlist-subtitle"> (${firstTry}/${totalScored} first-try${tierText})</span>
          </div>
        </div>
      `;
    })
    .join('');
}

export function mountSetupView(container, { state, availableDemoCount = 0, onStart, onClearHistory }) {
  const profile = state?.profile || {};
  let selectedAvatar = AVATARS.includes(profile.avatar) ? profile.avatar : AVATARS[2];
  let selectedCount = 10;
  let historyList = Array.isArray(state?.history) ? [...state.history] : [];

  const demoNotice = availableDemoCount === 0
    ? '<span class="tierlist-subtitle">Interactive demos are not registered yet — classic questions will fill in automatically.</span>'
    : '';

  container.innerHTML = `
    <section class="card setup-card">
      <header class="setup-hero">
        <h1 class="setup-title">Scratch Game Coding Quiz</h1>
        <p class="setup-subtitle">Master Scratch 3.0 blocks, spot live game-dev concepts, and build mastery through review.</p>
      </header>

      <div class="setup-section">
        <label class="field-label" for="setup-username">Player Name</label>
        <input
          id="setup-username"
          class="input-field"
          type="text"
          maxlength="24"
          placeholder="Enter your name (default: ${DEFAULT_USERNAME})"
          value="${escapeHtml(profile.username || '')}"
        />
      </div>

      <div class="setup-section">
        <span class="field-label">Choose Your Avatar</span>
        <div class="avatar-grid" role="radiogroup" aria-label="Choose Your Avatar">
          ${AVATARS.map((emoji) => `
            <button
              type="button"
              class="avatar-btn${emoji === selectedAvatar ? ' is-selected' : ''}"
              data-avatar="${escapeHtml(emoji)}"
              aria-label="Avatar ${escapeHtml(emoji)}"
              aria-pressed="${emoji === selectedAvatar ? 'true' : 'false'}"
            >${emoji}</button>
          `).join('')}
        </div>
      </div>

      <div class="setup-section">
        <span class="field-label">Quiz Length</span>
        ${demoNotice}
        <div class="count-grid" role="radiogroup" aria-label="Quiz Length">
          ${QUESTION_COUNTS.map((count) => `
            <button
              type="button"
              class="count-btn${count === selectedCount ? ' is-selected' : ''}"
              data-count="${count}"
              aria-pressed="${count === selectedCount ? 'true' : 'false'}"
            >
              <span class="count-btn-num">${count}</span>
              <span class="count-btn-mix">${escapeHtml(formatMixHint(count, availableDemoCount))}</span>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="setup-actions">
        <button type="button" class="btn btn-primary btn-lg" data-start>Start Quiz</button>
      </div>

      <div class="setup-section">
        <div class="history-header">
          <span class="field-label">Recent Sessions</span>
          <button
            type="button"
            class="btn btn-ghost"
            data-clear-history
            ${historyList.length === 0 ? 'hidden' : ''}
          >Clear History</button>
        </div>
        <div class="history-list" data-history-list>
          ${renderHistoryMarkup(historyList)}
        </div>
      </div>
    </section>
  `;

  const usernameInput = container.querySelector('#setup-username');
  const avatarBtns = Array.from(container.querySelectorAll('.avatar-btn'));
  const countBtns = Array.from(container.querySelectorAll('.count-btn'));
  const startBtn = container.querySelector('[data-start]');
  const clearBtn = container.querySelector('[data-clear-history]');
  const historyContainer = container.querySelector('[data-history-list]');

  const handleAvatarClick = (event) => {
    const btn = event.currentTarget;
    selectedAvatar = btn.dataset.avatar;
    for (const item of avatarBtns) {
      const isSelected = item === btn;
      item.classList.toggle('is-selected', isSelected);
      item.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    }
  };

  const handleCountClick = (event) => {
    const btn = event.currentTarget;
    selectedCount = Number(btn.dataset.count) || 10;
    for (const item of countBtns) {
      const isSelected = item === btn;
      item.classList.toggle('is-selected', isSelected);
      item.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    }
  };

  const triggerStart = () => {
    const rawName = usernameInput ? usernameInput.value.trim() : '';
    const username = rawName.length > 0 ? rawName : DEFAULT_USERNAME;
    onStart?.({
      username,
      avatar: selectedAvatar,
      targetCount: selectedCount,
    });
  };

  const handleInputKeydown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      triggerStart();
    }
  };

  const handleClearHistory = () => {
    if (typeof onClearHistory === 'function') {
      onClearHistory();
    } else {
      clearHistory();
    }
    historyList = [];
    if (historyContainer) {
      historyContainer.innerHTML = renderHistoryMarkup(historyList);
    }
    if (clearBtn) {
      clearBtn.hidden = true;
    }
  };

  for (const btn of avatarBtns) {
    btn.addEventListener('click', handleAvatarClick);
  }
  for (const btn of countBtns) {
    btn.addEventListener('click', handleCountClick);
  }
  startBtn?.addEventListener('click', triggerStart);
  usernameInput?.addEventListener('keydown', handleInputKeydown);
  clearBtn?.addEventListener('click', handleClearHistory);

  return {
    destroy() {
      for (const btn of avatarBtns) {
        btn.removeEventListener('click', handleAvatarClick);
      }
      for (const btn of countBtns) {
        btn.removeEventListener('click', handleCountClick);
      }
      startBtn?.removeEventListener('click', triggerStart);
      usernameInput?.removeEventListener('keydown', handleInputKeydown);
      clearBtn?.removeEventListener('click', handleClearHistory);
      container.innerHTML = '';
    },
  };
}
