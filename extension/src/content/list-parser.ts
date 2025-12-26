/**
 * Twitter Lists Parser - scrapes members from X/Twitter List pages.
 *
 * Used to import known troll lists as seed data for PageRank.
 */

import { SELECTORS } from './selectors';

/**
 * Data for a single list member.
 */
export interface ListMember {
  username: string;
  displayName?: string;
  bio?: string;
  followersCount?: number;
  followingCount?: number;
}

/**
 * Metadata about the scraped list.
 */
export interface ListMetadata {
  listId: string;
  listName?: string;
  listDescription?: string;
  memberCount?: number;
  url: string;
}

/**
 * Result of scraping a list.
 */
export interface ListScrapeResult {
  metadata: ListMetadata;
  members: ListMember[];
  scrapedAt: string;
}

/**
 * Check if current page is a Twitter List members page.
 */
export function isListMembersPage(): boolean {
  const url = window.location.href;
  // Match patterns like:
  // - https://x.com/i/lists/123456789/members
  // - https://twitter.com/i/lists/123456789/members
  return /^https:\/\/(x|twitter)\.com\/i\/lists\/\d+\/members/.test(url);
}

/**
 * Check if current page is a Twitter List page (any view).
 */
export function isListPage(): boolean {
  const url = window.location.href;
  return /^https:\/\/(x|twitter)\.com\/i\/lists\/\d+/.test(url);
}

/**
 * Extract list ID from current URL.
 */
export function getListIdFromUrl(): string | null {
  const url = window.location.href;
  const match = url.match(/\/i\/lists\/(\d+)/);
  return match ? match[1] : null;
}

/**
 * Parse a single user cell element.
 */
function parseUserCell(element: Element): ListMember | null {
  try {
    // Find username from link
    const usernameLink = element.querySelector(SELECTORS.list.username);
    if (!usernameLink) return null;

    const href = usernameLink.getAttribute('href');
    if (!href || !href.startsWith('/')) return null;

    const username = href.split('/')[1];
    if (!username || isReservedPath(username)) return null;

    // Get display name
    const displayNameEl = element.querySelector('[data-testid="UserCell"] [dir="ltr"] > span > span');
    const displayName = displayNameEl?.textContent?.trim();

    // Get bio (if visible)
    const bioEl = element.querySelector('[data-testid="UserCell"] [data-testid="UserDescription"]');
    const bio = bioEl?.textContent?.trim();

    // Try to get follower count from cell (may not be visible)
    // Usually shown as "X followers" in the cell
    let followersCount: number | undefined;
    const cellText = element.textContent || '';
    const followersMatch = cellText.match(/(\d+(?:\.\d+)?[KMB]?)\s*followers/i);
    if (followersMatch) {
      followersCount = parseCompactNumber(followersMatch[1]);
    }

    return {
      username,
      displayName,
      bio,
      followersCount,
    };
  } catch (error) {
    console.error('[TrollHunter] Error parsing user cell:', error);
    return null;
  }
}

/**
 * Check if path is a reserved Twitter route.
 */
function isReservedPath(path: string): boolean {
  const reserved = [
    'home', 'explore', 'search', 'notifications', 'messages',
    'i', 'settings', 'compose', 'status', 'intent', 'hashtag',
    'lists', 'bookmarks', 'communities', 'premium', 'analytics'
  ];
  return reserved.includes(path.toLowerCase());
}

/**
 * Parse compact number (e.g., "1.2K", "5M").
 */
function parseCompactNumber(text: string): number {
  if (!text) return 0;

  const cleanText = text.replace(/,/g, '').trim();

  const multipliers: Record<string, number> = {
    'K': 1000,
    'M': 1000000,
    'B': 1000000000,
  };

  for (const [suffix, multiplier] of Object.entries(multipliers)) {
    if (cleanText.toUpperCase().endsWith(suffix)) {
      const num = parseFloat(cleanText.slice(0, -1));
      return Math.round(num * multiplier);
    }
  }

  const num = parseInt(cleanText, 10);
  return isNaN(num) ? 0 : num;
}

/**
 * Get list metadata from the page.
 */
function getListMetadata(): ListMetadata {
  const listId = getListIdFromUrl() || 'unknown';
  const url = window.location.href;

  // Try to get list name from page header
  let listName: string | undefined;
  const headerEl = document.querySelector('h2[role="heading"]');
  if (headerEl) {
    listName = headerEl.textContent?.trim();
  }

  // Try to get description
  let listDescription: string | undefined;
  const descEl = document.querySelector('[data-testid="list-description"]');
  if (descEl) {
    listDescription = descEl.textContent?.trim();
  }

  // Try to get member count
  let memberCount: number | undefined;
  const membersLink = document.querySelector('a[href$="/members"]');
  if (membersLink) {
    const text = membersLink.textContent || '';
    const match = text.match(/(\d+(?:\.\d+)?[KMB]?)/i);
    if (match) {
      memberCount = parseCompactNumber(match[1]);
    }
  }

  return {
    listId,
    listName,
    listDescription,
    memberCount,
    url,
  };
}

/**
 * Scrape all visible list members on the current page.
 */
export function scrapeVisibleMembers(): ListMember[] {
  const members: ListMember[] = [];
  const seen = new Set<string>();

  // Find all user cells
  const userCells = document.querySelectorAll(SELECTORS.list.userCell);

  for (const cell of userCells) {
    const member = parseUserCell(cell);
    if (member && !seen.has(member.username.toLowerCase())) {
      seen.add(member.username.toLowerCase());
      members.push(member);
    }
  }

  return members;
}

/**
 * Scrape the current list page with auto-scrolling to load all members.
 * Returns a promise that resolves when scrolling is complete.
 */
export async function scrapeListWithAutoScroll(
  onProgress?: (count: number) => void,
  maxScrollAttempts = 50,
  scrollDelay = 1000
): Promise<ListScrapeResult> {
  const metadata = getListMetadata();
  const allMembers = new Map<string, ListMember>();

  let previousCount = 0;
  let noNewMembersCount = 0;
  const maxNoNewMembers = 3; // Stop after 3 scrolls with no new members

  for (let attempt = 0; attempt < maxScrollAttempts; attempt++) {
    // Scrape current visible members
    const visible = scrapeVisibleMembers();
    for (const member of visible) {
      if (!allMembers.has(member.username.toLowerCase())) {
        allMembers.set(member.username.toLowerCase(), member);
      }
    }

    const currentCount = allMembers.size;

    // Report progress
    if (onProgress) {
      onProgress(currentCount);
    }

    // Check if we got new members
    if (currentCount === previousCount) {
      noNewMembersCount++;
      if (noNewMembersCount >= maxNoNewMembers) {
        console.log(`[TrollHunter] No new members after ${noNewMembersCount} scrolls, stopping`);
        break;
      }
    } else {
      noNewMembersCount = 0;
    }

    previousCount = currentCount;

    // Scroll down
    window.scrollTo(0, document.body.scrollHeight);

    // Wait for content to load
    await new Promise(resolve => setTimeout(resolve, scrollDelay));
  }

  return {
    metadata,
    members: Array.from(allMembers.values()),
    scrapedAt: new Date().toISOString(),
  };
}

/**
 * Quick scrape without auto-scrolling (just visible members).
 */
export function quickScrapeList(): ListScrapeResult {
  return {
    metadata: getListMetadata(),
    members: scrapeVisibleMembers(),
    scrapedAt: new Date().toISOString(),
  };
}
