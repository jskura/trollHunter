/**
 * User Parser - extracts user data from X/Twitter DOM.
 */

import { SELECTORS } from './selectors';

export interface ParsedUser {
  username: string;
  displayName?: string;
  bio?: string;
  followersCount?: number;
  followingCount?: number;
  isVerified?: boolean;
  profileImageUrl?: string;
}

/**
 * Parse user profile page and extract data.
 */
export function parseUserProfile(): ParsedUser | null {
  try {
    // Check if we're on a profile page
    const pathname = window.location.pathname;
    const usernameMatch = pathname.match(/^\/([^\/]+)\/?$/);
    if (!usernameMatch) return null;

    const username = usernameMatch[1];
    if (isReservedPath(username)) return null;

    const user: ParsedUser = { username };

    // Get display name
    const displayNameEl = document.querySelector(SELECTORS.profile.header);
    if (displayNameEl) {
      // Display name is usually in a span within the header
      const nameSpan = displayNameEl.querySelector('span');
      if (nameSpan) {
        user.displayName = nameSpan.textContent?.trim();
      }
    }

    // Get bio
    const bioEl = document.querySelector(SELECTORS.profile.bio);
    if (bioEl) {
      user.bio = bioEl.textContent?.trim();
    }

    // Get followers count
    const followersEl = document.querySelector(SELECTORS.profile.followersCount);
    if (followersEl) {
      user.followersCount = parseCompactNumber(followersEl.textContent || '');
    }

    // Get following count
    const followingEl = document.querySelector(SELECTORS.profile.followingCount);
    if (followingEl) {
      user.followingCount = parseCompactNumber(followingEl.textContent || '');
    }

    // Check if verified
    user.isVerified = checkVerified();

    // Get profile image
    const profileImg = document.querySelector('img[src*="profile_images"]');
    if (profileImg) {
      user.profileImageUrl = profileImg.getAttribute('src') || undefined;
    }

    return user;
  } catch (error) {
    console.error('Error parsing user profile:', error);
    return null;
  }
}

/**
 * Parse user data from a tweet element.
 */
export function parseUserFromTweet(tweetElement: Element): ParsedUser | null {
  try {
    // Find username
    const usernameEl = tweetElement.querySelector('[data-testid="User-Name"] a[href^="/"]');
    if (!usernameEl) return null;

    const href = usernameEl.getAttribute('href');
    if (!href) return null;

    const username = href.split('/')[1];
    if (!username || isReservedPath(username)) return null;

    const user: ParsedUser = { username };

    // Get display name from User-Name container
    const userNameContainer = tweetElement.querySelector('[data-testid="User-Name"]');
    if (userNameContainer) {
      const spans = userNameContainer.querySelectorAll('span');
      for (const span of spans) {
        const text = span.textContent?.trim();
        if (text && !text.startsWith('@') && text.length > 0) {
          user.displayName = text;
          break;
        }
      }
    }

    // Check verification badge
    const verifiedBadge = tweetElement.querySelector('[data-testid="User-Name"] svg[aria-label*="Verified"]');
    user.isVerified = verifiedBadge !== null;

    // Get avatar
    const avatar = tweetElement.querySelector('img[src*="profile_images"]');
    if (avatar) {
      user.profileImageUrl = avatar.getAttribute('src') || undefined;
    }

    return user;
  } catch (error) {
    console.error('Error parsing user from tweet:', error);
    return null;
  }
}

/**
 * Parse user data from hover card.
 */
export function parseUserFromHoverCard(hoverCard: Element): ParsedUser | null {
  try {
    // Hover cards typically have user info
    const usernameLink = hoverCard.querySelector('a[href^="/"]');
    if (!usernameLink) return null;

    const href = usernameLink.getAttribute('href');
    if (!href) return null;

    const username = href.split('/')[1];
    if (!username || isReservedPath(username)) return null;

    const user: ParsedUser = { username };

    // Bio from hover card
    const bioEl = hoverCard.querySelector('[data-testid="UserDescription"]');
    if (bioEl) {
      user.bio = bioEl.textContent?.trim();
    }

    // Followers/Following
    const statsLinks = hoverCard.querySelectorAll('a[href*="/followers"], a[href*="/following"]');
    for (const link of statsLinks) {
      const href = link.getAttribute('href') || '';
      const text = link.textContent || '';
      const num = parseCompactNumber(text);

      if (href.includes('/followers')) {
        user.followersCount = num;
      } else if (href.includes('/following')) {
        user.followingCount = num;
      }
    }

    return user;
  } catch (error) {
    console.error('Error parsing hover card:', error);
    return null;
  }
}

/**
 * Extract all visible usernames from the page.
 */
export function extractVisibleUsernames(): string[] {
  const usernames = new Set<string>();

  // From username links
  const usernameElements = document.querySelectorAll('a[href^="/"]');
  for (const el of usernameElements) {
    const href = el.getAttribute('href');
    if (href) {
      const match = href.match(/^\/([^\/\?]+)(?:\/.*)?$/);
      if (match) {
        const username = match[1];
        if (!isReservedPath(username) && isValidUsername(username)) {
          usernames.add(username);
        }
      }
    }
  }

  // From @mentions in text
  const allText = document.body.textContent || '';
  const mentions = allText.match(/@(\w{1,15})/g);
  if (mentions) {
    for (const mention of mentions) {
      const username = mention.slice(1); // Remove @
      if (isValidUsername(username)) {
        usernames.add(username);
      }
    }
  }

  return Array.from(usernames);
}

/**
 * Check if username is valid (not a reserved path).
 */
function isReservedPath(path: string): boolean {
  const reserved = [
    'home', 'explore', 'search', 'notifications', 'messages',
    'i', 'settings', 'compose', 'status', 'intent', 'hashtag',
    'lists', 'bookmarks', 'communities', 'premium', 'tos',
    'privacy', 'about', 'help', 'download', 'login', 'logout'
  ];
  return reserved.includes(path.toLowerCase());
}

/**
 * Check if string is a valid Twitter username.
 */
function isValidUsername(username: string): boolean {
  // Twitter usernames: 1-15 chars, alphanumeric + underscore
  return /^[a-zA-Z0-9_]{1,15}$/.test(username);
}

/**
 * Check if profile page shows verified badge.
 */
function checkVerified(): boolean {
  const verifiedBadge = document.querySelector('[data-testid="UserName"] svg[aria-label*="Verified"]');
  return verifiedBadge !== null;
}

/**
 * Parse compact number (e.g., "1.2K", "5M").
 */
function parseCompactNumber(text: string): number {
  if (!text) return 0;

  const cleanText = text.replace(/[,\s]/g, '').trim();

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
 * Get current page username (if on profile page).
 */
export function getCurrentPageUsername(): string | null {
  const pathname = window.location.pathname;
  const match = pathname.match(/^\/([^\/]+)\/?$/);
  if (match && !isReservedPath(match[1])) {
    return match[1];
  }
  return null;
}
