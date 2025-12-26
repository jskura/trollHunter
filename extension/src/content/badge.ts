/**
 * Badge injection and management for troll indicators.
 */

import type { UserScore } from '../shared/types';
import { showTooltip, hideTooltip } from './tooltip';

const BADGE_CLASS = 'trollhunter-badge';

/**
 * Get badge color based on score.
 */
function getBadgeColor(score: number, status: string): string {
  if (status === 'whitelisted') return '#22c55e'; // green

  if (score >= 0.7) return '#ef4444'; // red
  if (score >= 0.5) return '#f97316'; // orange
  if (score >= 0.3) return '#eab308'; // yellow

  return 'transparent';
}

/**
 * Get badge icon based on score.
 */
function getBadgeIcon(score: number, status: string): string {
  if (status === 'whitelisted') return '\u2713'; // checkmark

  if (score >= 0.7) return '\ud83d\udd34'; // red circle
  if (score >= 0.5) return '\ud83d\udfe0'; // orange circle
  if (score >= 0.3) return '\ud83d\udfe1'; // yellow circle

  return '';
}

/**
 * Get badge label based on score.
 */
function getBadgeLabel(score: number, status: string): string {
  if (status === 'whitelisted') return 'OK';
  if (score >= 0.7) return 'TROLL';
  if (score >= 0.5) return 'SUS';
  if (score >= 0.3) return '?';
  return '';
}

/**
 * Get background color class based on score.
 */
function getBadgeBackground(score: number, status: string): string {
  if (status === 'whitelisted') return 'rgba(34, 197, 94, 0.9)'; // green
  if (score >= 0.7) return 'rgba(239, 68, 68, 0.9)'; // red
  if (score >= 0.5) return 'rgba(249, 115, 22, 0.9)'; // orange
  if (score >= 0.3) return 'rgba(234, 179, 8, 0.9)'; // yellow
  return 'transparent';
}

// Callback for tooltip actions
let tooltipActionCallback: ((action: 'whitelist' | 'flag', username: string) => void) | null = null;

/**
 * Set callback for tooltip actions.
 */
export function setTooltipActionCallback(
  callback: (action: 'whitelist' | 'flag', username: string) => void
): void {
  tooltipActionCallback = callback;
}

/**
 * Create badge element.
 */
function createBadge(score: UserScore, username: string): HTMLElement {
  const badge = document.createElement('span');
  badge.className = BADGE_CLASS;

  // Use label with score percentage
  const label = getBadgeLabel(score.troll_score, score.status);
  const percent = Math.round(score.troll_score * 100);
  badge.textContent = score.status === 'whitelisted' ? label : `${label} ${percent}%`;

  badge.setAttribute('data-troll-score', score.troll_score.toString());
  badge.setAttribute('data-troll-status', score.status);
  badge.setAttribute('data-username', username);
  badge.title = `Troll Score: ${percent}% - Click for details`;

  // Get background color
  const bgColor = getBadgeBackground(score.troll_score, score.status);

  // Inline styles (CSS file may not load properly in content script)
  badge.style.cssText = `
    display: inline-flex;
    align-items: center;
    margin-left: 4px;
    padding: 2px 6px;
    font-size: 10px;
    font-weight: 600;
    border-radius: 4px;
    background-color: ${bgColor};
    color: white;
    cursor: pointer;
    transition: transform 0.1s, opacity 0.1s;
    vertical-align: middle;
    text-shadow: 0 1px 1px rgba(0,0,0,0.3);
  `;

  // Hover effect
  badge.addEventListener('mouseenter', () => {
    badge.style.transform = 'scale(1.2)';
  });
  badge.addEventListener('mouseleave', () => {
    badge.style.transform = 'scale(1)';
  });

  // Click to show tooltip with details
  badge.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    showTooltip(badge, score, username, tooltipActionCallback || undefined);
  });

  return badge;
}

/**
 * Inject badge next to username element.
 */
export function injectBadge(element: Element, score: UserScore, username: string): void {
  // Check if badge already exists
  const existingBadge = element.parentElement?.querySelector(`.${BADGE_CLASS}`) as HTMLElement | null;
  if (existingBadge) {
    // Update existing badge
    const label = getBadgeLabel(score.troll_score, score.status);
    const percent = Math.round(score.troll_score * 100);
    existingBadge.textContent = score.status === 'whitelisted' ? label : `${label} ${percent}%`;
    existingBadge.style.backgroundColor = getBadgeBackground(score.troll_score, score.status);
    existingBadge.setAttribute('data-troll-score', score.troll_score.toString());
    existingBadge.setAttribute('data-troll-status', score.status);
    existingBadge.setAttribute('data-username', username);
    return;
  }

  // Create and insert badge
  const badge = createBadge(score, username);
  element.parentElement?.insertBefore(badge, element.nextSibling);
}

/**
 * Remove badge from element.
 */
export function removeBadge(element: Element): void {
  const badge = element.parentElement?.querySelector(`.${BADGE_CLASS}`);
  if (badge) {
    badge.remove();
  }
}
