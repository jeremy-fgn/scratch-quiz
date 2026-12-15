import { TIERS } from '../data/tierlists.js';
import { escapeHtml } from '../core/blocks.js';

export function mountTierlistView(container, { tierlist, onSubmit }) {
  const tiers = Array.isArray(tierlist?.tiers) && tierlist.tiers.length > 0
    ? tierlist.tiers
    : TIERS;
  const items = Array.isArray(tierlist?.items) ? tierlist.items : [];

  let selectedTileId = null;
  let draggedTileId = null;

  container.innerHTML = `
    <section class="card tierlist-card">
      <header class="tierlist-header">
        <div>
          <h2>${escapeHtml(tierlist?.title || 'Tierlist')}</h2>
          <p class="tierlist-subtitle">Drag images into S–D tiers (or click an item, then click a tier)</p>
        </div>
        ${tierlist?.franchise ? `<span class="category-badge">${escapeHtml(tierlist.franchise)}</span>` : ''}
      </header>

      <div class="tierlist-board">
        ${tiers.map((tier) => `
          <div class="tier-row">
            <div class="tier-label tier-label--${escapeHtml(tier)}">${escapeHtml(tier)}</div>
            <div class="tier-dropzone" data-zone="${escapeHtml(tier)}"></div>
          </div>
        `).join('')}
      </div>

      <div class="tier-pool" data-zone="pool">
        ${items.map((item) => `
          <div
            class="tier-tile"
            draggable="true"
            data-item-id="${escapeHtml(item.id)}"
            title="${escapeHtml(item.label)}"
          >
            <img src="${encodeURI(item.image)}" alt="${escapeHtml(item.label)}" draggable="false" />
            <span class="tier-tile-label">${escapeHtml(item.label)}</span>
          </div>
        `).join('')}
      </div>

      <footer class="tierlist-footer">
        <span class="tierlist-subtitle" data-tierlist-status></span>
        <button type="button" class="btn btn-primary btn-lg" data-submit-tierlist disabled></button>
      </footer>
    </section>
  `;

  const poolEl = container.querySelector('.tier-pool');
  const dropzones = Array.from(container.querySelectorAll('.tier-dropzone'));
  const allZones = [poolEl, ...dropzones].filter(Boolean);
  const tiles = Array.from(container.querySelectorAll('.tier-tile'));
  const submitBtn = container.querySelector('[data-submit-tierlist]');
  const statusEl = container.querySelector('[data-tierlist-status]');

  const getTileById = (id) => tiles.find((tile) => tile.dataset.itemId === id) || null;

  const clearSelection = () => {
    selectedTileId = null;
    for (const tile of tiles) {
      tile.classList.remove('is-selected');
    }
  };

  const updateSubmitState = () => {
    const remaining = poolEl ? poolEl.querySelectorAll('.tier-tile').length : 0;
    if (submitBtn) {
      if (remaining > 0) {
        submitBtn.disabled = true;
        submitBtn.textContent = `Place ${remaining} more item(s)`;
      } else {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Lock In Tierlist';
      }
    }
    if (statusEl) {
      const placed = items.length - remaining;
      statusEl.textContent = `${placed} / ${items.length} ranked`;
    }
  };

  const moveTileToZone = (itemId, zoneEl) => {
    const tile = getTileById(itemId);
    if (!tile || !zoneEl) return;
    zoneEl.appendChild(tile);
    clearSelection();
    updateSubmitState();
  };

  const handleTileClick = (event) => {
    event.stopPropagation();
    const tile = event.currentTarget;
    const itemId = tile.dataset.itemId;
    if (selectedTileId === itemId) {
      clearSelection();
      return;
    }
    clearSelection();
    selectedTileId = itemId;
    tile.classList.add('is-selected');
  };

  const handleTileDragStart = (event) => {
    const tile = event.currentTarget;
    draggedTileId = tile.dataset.itemId || null;
    if (event.dataTransfer && draggedTileId) {
      event.dataTransfer.setData('text/plain', draggedTileId);
      event.dataTransfer.effectAllowed = 'move';
    }
  };

  const handleTileDragEnd = () => {
    draggedTileId = null;
    for (const zone of allZones) {
      zone.classList.remove('is-drag-over');
    }
  };

  const handleZoneClick = (event) => {
    if (!selectedTileId) return;
    moveTileToZone(selectedTileId, event.currentTarget);
  };

  const handleZoneDragOver = (event) => {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
    event.currentTarget.classList.add('is-drag-over');
  };

  const handleZoneDragLeave = (event) => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    event.currentTarget.classList.remove('is-drag-over');
  };

  const handleZoneDrop = (event) => {
    event.preventDefault();
    const zone = event.currentTarget;
    zone.classList.remove('is-drag-over');
    const transferId = event.dataTransfer ? event.dataTransfer.getData('text/plain') : '';
    const itemId = transferId || draggedTileId;
    draggedTileId = null;
    if (itemId) {
      moveTileToZone(itemId, zone);
    }
  };

  const handleSubmit = () => {
    const remaining = poolEl ? poolEl.querySelectorAll('.tier-tile').length : 0;
    if (remaining > 0) return;

    const placements = {};
    for (const tier of tiers) {
      const zone = dropzones.find((el) => el.dataset.zone === tier);
      placements[tier] = zone
        ? Array.from(zone.querySelectorAll('.tier-tile')).map((tile) => tile.dataset.itemId)
        : [];
    }
    onSubmit?.(placements);
  };

  for (const tile of tiles) {
    tile.addEventListener('click', handleTileClick);
    tile.addEventListener('dragstart', handleTileDragStart);
    tile.addEventListener('dragend', handleTileDragEnd);
  }
  for (const zone of allZones) {
    zone.addEventListener('click', handleZoneClick);
    zone.addEventListener('dragover', handleZoneDragOver);
    zone.addEventListener('dragleave', handleZoneDragLeave);
    zone.addEventListener('drop', handleZoneDrop);
  }
  submitBtn?.addEventListener('click', handleSubmit);

  updateSubmitState();

  return {
    destroy() {
      for (const tile of tiles) {
        tile.removeEventListener('click', handleTileClick);
        tile.removeEventListener('dragstart', handleTileDragStart);
        tile.removeEventListener('dragend', handleTileDragEnd);
      }
      for (const zone of allZones) {
        zone.removeEventListener('click', handleZoneClick);
        zone.removeEventListener('dragover', handleZoneDragOver);
        zone.removeEventListener('dragleave', handleZoneDragLeave);
        zone.removeEventListener('drop', handleZoneDrop);
      }
      submitBtn?.removeEventListener('click', handleSubmit);
      container.innerHTML = '';
    },
  };
}
