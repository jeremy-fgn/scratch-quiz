import { CATEGORIES, CATEGORY_IDS } from '../data/avatars.js';
import { TIERS } from '../data/tierlists.js';
import { escapeHtml } from '../core/blocks.js';

function renderCategoryBreakdown(categoryStats) {
  const entries = [];
  const seen = new Set();

  for (const cat of CATEGORY_IDS) {
    seen.add(cat);
    const data = categoryStats?.[cat];
    if (data && data.total > 0) {
      entries.push([cat, data]);
    }
  }

  for (const [cat, data] of Object.entries(categoryStats || {})) {
    if (!seen.has(cat) && data && data.total > 0) {
      entries.push([cat, data]);
    }
  }

  if (entries.length === 0) {
    return '<p class="history-empty">No scored questions in this session.</p>';
  }

  return entries
    .map(([cat, data]) => {
      const pct = Math.round((data.firstTryCorrect / data.total) * 100);
      const label = CATEGORIES[cat]?.label || cat;
      const color = CATEGORIES[cat]?.color || '#4C97FF';

      return `
        <div class="breakdown-row">
          <div>
            <span class="category-badge category-badge--${escapeHtml(cat)}">${escapeHtml(label)}</span>
          </div>
          <div class="breakdown-track">
            <div class="breakdown-fill" style="width: ${pct}%; background: ${escapeHtml(color)};"></div>
          </div>
          <span class="breakdown-score">${data.firstTryCorrect}/${data.total} (${pct}%)</span>
        </div>
      `;
    })
    .join('');
}

function renderTierlistSnapshots(completedTierlists) {
  if (!Array.isArray(completedTierlists) || completedTierlists.length === 0) {
    return '';
  }

  const cardsMarkup = completedTierlists
    .map((entry) => {
      const tierlist = entry.tierlist || {};
      const tiers = Array.isArray(tierlist.tiers) && tierlist.tiers.length > 0
        ? tierlist.tiers
        : TIERS;
      const itemMap = new Map(
        (Array.isArray(tierlist.items) ? tierlist.items : []).map((item) => [item.id, item]),
      );

      const rowsMarkup = tiers
        .map((tier) => {
          const itemIds = entry.placements?.[tier] || [];
          const tilesMarkup = itemIds
            .map((id) => itemMap.get(id))
            .filter(Boolean)
            .map((item) => `
              <img
                class="mini-tier-tile"
                src="${encodeURI(item.image)}"
                alt="${escapeHtml(item.label)}"
                title="${escapeHtml(item.label)}"
              />
            `)
            .join('');

          return `
            <div class="mini-tier-row">
              <span class="mini-tier-badge tier-label--${escapeHtml(tier)}">${escapeHtml(tier)}</span>
              <div class="mini-tier-items">${tilesMarkup}</div>
            </div>
          `;
        })
        .join('');

      return `
        <article class="tierlist-snapshot">
          <h4>${escapeHtml(tierlist.title || 'Tierlist')}</h4>
          ${rowsMarkup}
        </article>
      `;
    })
    .join('');

  return `
    <div class="setup-section">
      <h3>Your Tierlist Snapshots</h3>
      <div class="tierlist-snapshots">
        ${cardsMarkup}
      </div>
    </div>
  `;
}

export function mountSummaryView(container, { profile, summary, onPlayAgain }) {
  const avatar = escapeHtml(profile?.avatar || '🦊');
  const username = escapeHtml(profile?.username || 'Scratch Coder');

  const accuracyPct = Number(summary?.accuracyPct ?? 100);
  const masteredCount = Number(summary?.masteredCount ?? 0);
  const targetCount = Number(summary?.targetCount ?? 0);
  const turnsCount = Number(summary?.turnsCount ?? 0);
  const completedTierlists = Array.isArray(summary?.completedTierlists)
    ? summary.completedTierlists
    : [];

  container.innerHTML = `
    <section class="card summary-card">
      <header class="summary-hero">
        <div class="setup-section">
          <div class="avatar-pill">
            <span class="avatar-emoji" aria-hidden="true">${avatar}</span>
            <span class="player-name">${username}</span>
          </div>
          <h1>Session Complete!</h1>
        </div>
        <button type="button" class="btn btn-primary btn-lg" data-play-again>Play Again</button>
      </header>

      <div class="stat-grid">
        <div class="stat-card">
          <span class="stat-value">${accuracyPct}%</span>
          <span class="stat-label">First-Try Accuracy</span>
        </div>
        <div class="stat-card">
          <span class="stat-value">${masteredCount} / ${targetCount}</span>
          <span class="stat-label">Mastered</span>
        </div>
        <div class="stat-card">
          <span class="stat-value">${turnsCount}</span>
          <span class="stat-label">Total Turns</span>
        </div>
        <div class="stat-card">
          <span class="stat-value">${completedTierlists.length}</span>
          <span class="stat-label">Tierlists Completed</span>
        </div>
      </div>

      <div class="setup-section">
        <h3>Category Breakdown</h3>
        <div class="breakdown-list">
          ${renderCategoryBreakdown(summary?.categoryStats)}
        </div>
      </div>

      ${renderTierlistSnapshots(completedTierlists)}
    </section>
  `;

  const playAgainBtn = container.querySelector('[data-play-again]');
  const handlePlayAgain = () => {
    onPlayAgain?.();
  };
  playAgainBtn?.addEventListener('click', handlePlayAgain);

  return {
    destroy() {
      playAgainBtn?.removeEventListener('click', handlePlayAgain);
      container.innerHTML = '';
    },
  };
}
