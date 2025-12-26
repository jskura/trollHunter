/**
 * Context Manager - tracks current browsing context for popup.
 *
 * This module provides context detection functionality:
 * - Detects if user is viewing a profile page (extracts username from URL)
 * - Tracks last hovered username on timeline
 * - Responds to GET_CONTEXT messages from popup
 *
 * @module context-manager
 * @see TDD-001 for design details
 * @see ADR-006 for decision rationale
 */

/**
 * Represents the current browsing context.
 */
export interface BrowsingContext {
  /** Detected username (null if none detected) */
  username: string | null;
  /** Source of the context detection */
  source: 'profile' | 'hover' | 'none';
  /** Timestamp when context was detected */
  timestamp: number;
  /** Current page URL */
  url: string;
}

// =============================================================================
// State
// =============================================================================

/** Last username that was hovered over */
let lastHoveredUsername: string | null = null;

/** Timestamp of last hover */
let lastHoverTimestamp: number = 0;

/** How long hover context remains valid (in ms) - 60 seconds */
const HOVER_CONTEXT_TTL = 60000;

// =============================================================================
// URL Detection
// =============================================================================

/**
 * Reserved paths that are not usernames.
 * These are X/Twitter system routes.
 */
const RESERVED_PATHS = [
  'home',
  'explore',
  'search',
  'messages',
  'notifications',
  'i',
  'settings',
  'compose',
  'intent',
  'tos',
  'privacy',
  'login',
  'logout',
  'signup',
  'flow',
  'account',
  'who_to_follow',
  'hashtag',
];

/**
 * Extract username from current URL if on profile page.
 *
 * Matches patterns:
 * - x.com/username
 * - twitter.com/username
 * - x.com/username/status/123 (returns username)
 * - x.com/username/followers (returns username)
 *
 * @returns Username without @ symbol, or null if not on profile
 *
 * @example
 * // URL: https://x.com/elonmusk
 * getProfileUsernameFromURL() // returns "elonmusk"
 *
 * @example
 * // URL: https://x.com/home
 * getProfileUsernameFromURL() // returns null
 */
export function getProfileUsernameFromURL(): string | null {
  const url = window.location.href;

  // Match: x.com/username or twitter.com/username
  // Capture first path segment after domain
  const match = url.match(/(?:twitter\.com|x\.com)\/([a-zA-Z0-9_]+)(?:\/|$|\?)/);

  if (match) {
    const username = match[1];

    // Check if it's a reserved system path
    if (!RESERVED_PATHS.includes(username.toLowerCase())) {
      return username;
    }
  }

  return null;
}

// =============================================================================
// Hover Tracking
// =============================================================================

/**
 * Set the last hovered username.
 * Called when user hovers over a username element.
 *
 * @param username - Username without @ symbol
 *
 * @example
 * setLastHoveredUsername("elonmusk");
 */
export function setLastHoveredUsername(username: string): void {
  lastHoveredUsername = username;
  lastHoverTimestamp = Date.now();
}

/**
 * Get the last hovered username if still valid.
 * Returns null if hover was too long ago (> HOVER_CONTEXT_TTL).
 *
 * @returns Username or null if expired/none
 */
export function getLastHoveredUsername(): string | null {
  const hoverAge = Date.now() - lastHoverTimestamp;

  if (lastHoveredUsername && hoverAge < HOVER_CONTEXT_TTL) {
    return lastHoveredUsername;
  }

  return null;
}

/**
 * Clear the hover context.
 * Useful when navigating away or resetting state.
 */
export function clearHoverContext(): void {
  lastHoveredUsername = null;
  lastHoverTimestamp = 0;
}

// =============================================================================
// Context Resolution
// =============================================================================

/**
 * Get current browsing context.
 *
 * Priority order:
 * 1. Profile URL - if user is on a profile page
 * 2. Last hover - if user recently hovered over a username
 * 3. None - no context available
 *
 * @returns Current browsing context
 *
 * @example
 * // On profile page x.com/elonmusk
 * getCurrentContext()
 * // { username: "elonmusk", source: "profile", ... }
 *
 * @example
 * // On home, recently hovered over @jack
 * getCurrentContext()
 * // { username: "jack", source: "hover", ... }
 */
export function getCurrentContext(): BrowsingContext {
  // Priority 1: Check if on profile page
  const profileUsername = getProfileUsernameFromURL();
  if (profileUsername) {
    return {
      username: profileUsername,
      source: 'profile',
      timestamp: Date.now(),
      url: window.location.href,
    };
  }

  // Priority 2: Check last hover (if still valid)
  const hoveredUsername = getLastHoveredUsername();
  if (hoveredUsername) {
    return {
      username: hoveredUsername,
      source: 'hover',
      timestamp: lastHoverTimestamp,
      url: window.location.href,
    };
  }

  // Priority 3: No context
  return {
    username: null,
    source: 'none',
    timestamp: Date.now(),
    url: window.location.href,
  };
}
