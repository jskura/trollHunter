/**
 * Tooltip component for displaying troll score details.
 */

import type { UserScore } from '../shared/types';

const TOOLTIP_CLASS = 'trollhunter-tooltip';
const TOOLTIP_ID = 'trollhunter-tooltip-container';

let currentTooltip: HTMLElement | null = null;

/**
 * Get status label based on status.
 */
function getStatusLabel(status: string): { text: string; color: string } {
  switch (status) {
    case 'confirmed':
      return { text: 'Potwierdzony troll', color: '#ef4444' };
    case 'suspected':
      return { text: 'Podejrzany', color: '#f97316' };
    case 'whitelisted':
      return { text: 'Na bia\u0142ej li\u015bcie', color: '#22c55e' };
    case 'unknown':
    default:
      return { text: 'Nieznany', color: '#6b7280' };
  }
}

/**
 * Get score color gradient.
 */
function getScoreColor(score: number): string {
  if (score >= 0.7) return '#ef4444'; // red
  if (score >= 0.5) return '#f97316'; // orange
  if (score >= 0.3) return '#eab308'; // yellow
  return '#22c55e'; // green
}

/**
 * Format source for display.
 */
function formatSource(source: string): string {
  const sources: Record<string, string> = {
    'manual': 'R\u0119czna klasyfikacja',
    'algorithm': 'Algorytm PageRank',
    'import': 'Import z listy',
    'botometer': 'Botometer API',
  };
  return sources[source] || source;
}

/**
 * Create tooltip element.
 */
function createTooltip(score: UserScore, username: string): HTMLElement {
  const tooltip = document.createElement('div');
  tooltip.id = TOOLTIP_ID;
  tooltip.className = TOOLTIP_CLASS;

  const statusInfo = getStatusLabel(score.status);
  const scoreColor = getScoreColor(score.troll_score);
  const scorePercent = (score.troll_score * 100).toFixed(0);

  tooltip.innerHTML = `
    <div class="th-tooltip-header">
      <span class="th-tooltip-username">@${username}</span>
      <span class="th-tooltip-status" style="color: ${statusInfo.color}">${statusInfo.text}</span>
    </div>

    <div class="th-tooltip-score-section">
      <div class="th-tooltip-score-label">Wska\u017anik trolla</div>
      <div class="th-tooltip-score-bar">
        <div class="th-tooltip-score-fill" style="width: ${scorePercent}%; background: ${scoreColor}"></div>
      </div>
      <div class="th-tooltip-score-value" style="color: ${scoreColor}">${scorePercent}%</div>
    </div>

    ${score.classified_at ? `
    <div class="th-tooltip-meta">
      <div class="th-tooltip-meta-row">
        <span class="th-tooltip-meta-label">Zrodlo:</span>
        <span class="th-tooltip-meta-value">${formatSource(score.source || 'unknown')}</span>
      </div>
      <div class="th-tooltip-meta-row">
        <span class="th-tooltip-meta-label">Data:</span>
        <span class="th-tooltip-meta-value">${new Date(score.classified_at).toLocaleDateString('pl-PL')}</span>
      </div>
    </div>
    ` : ''}

    <div class="th-tooltip-actions">
      <button class="th-tooltip-btn th-tooltip-btn-whitelist" data-action="whitelist">
        \u2713 Whitelist
      </button>
      <button class="th-tooltip-btn th-tooltip-btn-flag" data-action="flag">
        \u26a0 Oznacz
      </button>
    </div>
  `;

  // Apply styles
  tooltip.style.cssText = `
    position: fixed;
    z-index: 999999;
    background: #1e293b;
    border: 1px solid #334155;
    border-radius: 8px;
    padding: 12px;
    min-width: 220px;
    max-width: 280px;
    box-shadow: 0 10px 25px rgba(0, 0, 0, 0.3);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 13px;
    color: #e2e8f0;
    pointer-events: auto;
  `;

  // Inject scoped styles
  injectTooltipStyles();

  return tooltip;
}

/**
 * Inject tooltip CSS styles.
 */
function injectTooltipStyles(): void {
  const styleId = 'trollhunter-tooltip-styles';
  if (document.getElementById(styleId)) return;

  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = `
    .${TOOLTIP_CLASS} .th-tooltip-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;
      padding-bottom: 8px;
      border-bottom: 1px solid #334155;
    }

    .${TOOLTIP_CLASS} .th-tooltip-username {
      font-weight: 600;
      color: #ffffff;
    }

    .${TOOLTIP_CLASS} .th-tooltip-status {
      font-size: 11px;
      font-weight: 500;
    }

    .${TOOLTIP_CLASS} .th-tooltip-score-section {
      margin-bottom: 10px;
    }

    .${TOOLTIP_CLASS} .th-tooltip-score-label {
      font-size: 11px;
      color: #94a3b8;
      margin-bottom: 4px;
    }

    .${TOOLTIP_CLASS} .th-tooltip-score-bar {
      height: 6px;
      background: #334155;
      border-radius: 3px;
      overflow: hidden;
      margin-bottom: 4px;
    }

    .${TOOLTIP_CLASS} .th-tooltip-score-fill {
      height: 100%;
      border-radius: 3px;
      transition: width 0.3s ease;
    }

    .${TOOLTIP_CLASS} .th-tooltip-score-value {
      font-size: 18px;
      font-weight: 700;
      text-align: right;
    }

    .${TOOLTIP_CLASS} .th-tooltip-meta {
      margin-bottom: 10px;
      padding: 8px;
      background: #0f172a;
      border-radius: 4px;
    }

    .${TOOLTIP_CLASS} .th-tooltip-meta-row {
      display: flex;
      justify-content: space-between;
      margin-bottom: 4px;
    }

    .${TOOLTIP_CLASS} .th-tooltip-meta-row:last-child {
      margin-bottom: 0;
    }

    .${TOOLTIP_CLASS} .th-tooltip-meta-label {
      color: #64748b;
      font-size: 11px;
    }

    .${TOOLTIP_CLASS} .th-tooltip-meta-value {
      color: #94a3b8;
      font-size: 11px;
    }

    .${TOOLTIP_CLASS} .th-tooltip-actions {
      display: flex;
      gap: 8px;
    }

    .${TOOLTIP_CLASS} .th-tooltip-btn {
      flex: 1;
      padding: 6px 10px;
      border: none;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 500;
      cursor: pointer;
      transition: background 0.2s, transform 0.1s;
    }

    .${TOOLTIP_CLASS} .th-tooltip-btn:hover {
      transform: translateY(-1px);
    }

    .${TOOLTIP_CLASS} .th-tooltip-btn:active {
      transform: translateY(0);
    }

    .${TOOLTIP_CLASS} .th-tooltip-btn-whitelist {
      background: #166534;
      color: #ffffff;
    }

    .${TOOLTIP_CLASS} .th-tooltip-btn-whitelist:hover {
      background: #15803d;
    }

    .${TOOLTIP_CLASS} .th-tooltip-btn-flag {
      background: #dc2626;
      color: #ffffff;
    }

    .${TOOLTIP_CLASS} .th-tooltip-btn-flag:hover {
      background: #ef4444;
    }
  `;

  document.head.appendChild(style);
}

/**
 * Position tooltip near target element.
 */
function positionTooltip(tooltip: HTMLElement, target: HTMLElement): void {
  const targetRect = target.getBoundingClientRect();
  const tooltipRect = tooltip.getBoundingClientRect();

  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  // Default: show below and to the right
  let left = targetRect.left;
  let top = targetRect.bottom + 8;

  // Adjust if would overflow right edge
  if (left + tooltipRect.width > viewportWidth - 10) {
    left = viewportWidth - tooltipRect.width - 10;
  }

  // Adjust if would overflow bottom edge - show above instead
  if (top + tooltipRect.height > viewportHeight - 10) {
    top = targetRect.top - tooltipRect.height - 8;
  }

  // Ensure not off left edge
  if (left < 10) {
    left = 10;
  }

  // Ensure not off top edge
  if (top < 10) {
    top = 10;
  }

  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

/**
 * Show tooltip for a badge element.
 */
export function showTooltip(
  target: HTMLElement,
  score: UserScore,
  username: string,
  onAction?: (action: 'whitelist' | 'flag', username: string) => void
): void {
  // Remove existing tooltip
  hideTooltip();

  // Create new tooltip
  const tooltip = createTooltip(score, username);
  document.body.appendChild(tooltip);

  // Position after render
  requestAnimationFrame(() => {
    positionTooltip(tooltip, target);
  });

  // Handle action buttons
  tooltip.querySelectorAll('.th-tooltip-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const action = (btn as HTMLElement).dataset.action as 'whitelist' | 'flag';
      if (action && onAction) {
        onAction(action, username);
      }
      hideTooltip();
    });
  });

  // Close on click outside
  const handleClickOutside = (e: MouseEvent) => {
    if (!tooltip.contains(e.target as Node) && e.target !== target) {
      hideTooltip();
      document.removeEventListener('click', handleClickOutside);
    }
  };

  // Delay adding click listener to prevent immediate close
  setTimeout(() => {
    document.addEventListener('click', handleClickOutside);
  }, 100);

  // Close on scroll
  const handleScroll = () => {
    hideTooltip();
    window.removeEventListener('scroll', handleScroll, true);
  };
  window.addEventListener('scroll', handleScroll, true);

  // Close on escape
  const handleEscape = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      hideTooltip();
      document.removeEventListener('keydown', handleEscape);
    }
  };
  document.addEventListener('keydown', handleEscape);

  currentTooltip = tooltip;
}

/**
 * Hide current tooltip.
 */
export function hideTooltip(): void {
  if (currentTooltip) {
    currentTooltip.remove();
    currentTooltip = null;
  }

  // Also remove by ID in case reference was lost
  const existing = document.getElementById(TOOLTIP_ID);
  if (existing) {
    existing.remove();
  }
}

/**
 * Check if tooltip is currently visible.
 */
export function isTooltipVisible(): boolean {
  return currentTooltip !== null || document.getElementById(TOOLTIP_ID) !== null;
}
