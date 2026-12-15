import { escapeHtml } from '../core/blocks.js';

export function mountHeaderBar(container, { profile, onQuit }) {
  const avatar = escapeHtml(profile?.avatar || '🦊');
  const username = escapeHtml(profile?.username || 'Scratch Coder');

  container.innerHTML = `
    <header class="app-header">
      <div class="avatar-pill">
        <span class="avatar-emoji" aria-hidden="true">${avatar}</span>
        <span class="player-name">${username}</span>
      </div>

      <div class="progress-wrap">
        <div class="progress-meta">
          <span class="progress-label" data-mastered-label>Mastered: 0 / 0</span>
          <span data-turns-label>Turns: 0</span>
        </div>
        <div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
          <div class="progress-fill" data-progress-fill></div>
        </div>
      </div>

      <button type="button" class="btn btn-ghost" data-quit>Quit</button>
    </header>
  `;

  const masteredEl = container.querySelector('[data-mastered-label]');
  const turnsEl = container.querySelector('[data-turns-label]');
  const fillEl = container.querySelector('[data-progress-fill]');
  const trackEl = container.querySelector('.progress-track');
  const quitBtn = container.querySelector('[data-quit]');

  const handleQuit = () => {
    onQuit?.();
  };

  quitBtn?.addEventListener('click', handleQuit);

  return {
    update({ masteredCount = 0, targetCount = 0, turnsCount = 0 } = {}) {
      const pct = targetCount > 0
        ? Math.min(100, Math.max(0, Math.round((masteredCount / targetCount) * 100)))
        : 0;

      if (masteredEl) {
        masteredEl.textContent = `Mastered: ${masteredCount} / ${targetCount}`;
      }
      if (turnsEl) {
        turnsEl.textContent = `Turns: ${turnsCount}`;
      }
      if (fillEl) {
        fillEl.style.width = `${pct}%`;
      }
      if (trackEl) {
        trackEl.setAttribute('aria-valuenow', String(pct));
      }
    },

    destroy() {
      quitBtn?.removeEventListener('click', handleQuit);
      container.innerHTML = '';
    },
  };
}
