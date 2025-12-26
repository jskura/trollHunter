/**
 * Content script for TrollHunter extension.
 *
 * Runs on X/Twitter pages and:
 * - Detects usernames in the DOM
 * - Injects troll badges
 * - Handles tooltip display
 * - Provides flag button functionality
 * - Tracks browsing context for popup (TDD-001)
 *
 * @see TDD-001 for context detection design
 */

import { SELECTORS } from './selectors';
import { injectBadge, removeBadge, setTooltipActionCallback } from './badge';
import { hideTooltip } from './tooltip';
import { setFlagCallback, injectFlagButton, injectFlagButtonStyles } from './flag-button';
import {
  showClassificationDialog,
  setClassificationCallback,
  type ClassificationData,
} from './classification-dialog';
import {
  getCurrentContext,
  setLastHoveredUsername,
  clearHoverContext,
} from './context-manager';
import { parseInteractions, deduplicateInteractions, createLikeInteraction } from './interaction-parser';
import { isListPage, quickScrapeList } from './list-parser';
import type { UserScore, TweetData, InteractionData } from '../shared/types';

// Track processed elements to avoid duplicates
const processedElements = new WeakSet<Element>();
const processedTweetsForInteractions = new WeakSet<Element>();
const observedLikeButtons = new WeakSet<Element>();

// Store the current user's username (for like interactions)
let currentUsername: string | null = null;

// Score cache (synced with background)
const localScoreCache = new Map<string, UserScore | null>();

// Interaction buffer for batch sending
const interactionBuffer: InteractionData[] = [];
const INTERACTION_BUFFER_TIMEOUT = 30000; // 30 seconds
const INTERACTION_BUFFER_MAX_SIZE = 100;
let interactionFlushTimer: number | null = null;

/**
 * Extract username from an element.
 */
function extractUsername(element: Element): string | null {
  // Try href attribute
  const href = element.getAttribute('href');
  if (href && href.startsWith('/')) {
    const username = href.split('/')[1];
    // Filter out non-usernames (status, i, etc.)
    if (username && !['status', 'i', 'home', 'explore', 'search', 'messages', 'notifications'].includes(username)) {
      return username;
    }
  }
  return null;
}

/**
 * Find all username elements on the page.
 */
function findUsernameElements(): Element[] {
  const elements: Element[] = [];

  for (const selector of SELECTORS.username) {
    const found = document.querySelectorAll(selector);
    elements.push(...Array.from(found));
  }

  return elements;
}

/**
 * Request scores from background script.
 */
async function requestScores(usernames: string[]): Promise<Record<string, UserScore | null>> {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(
      { type: 'BATCH_LOOKUP', payload: { usernames } },
      (response) => {
        if (response?.success) {
          resolve(response.data.users);
        } else {
          console.error('Score request failed:', response?.error);
          resolve({});
        }
      }
    );
  });
}

/**
 * Process username elements and inject badges.
 */
async function processUsernameElements(): Promise<void> {
  const elements = findUsernameElements();
  const usernamesToLookup: string[] = [];
  const elementMap = new Map<string, Element[]>();

  // Collect usernames that need lookup
  for (const element of elements) {
    if (processedElements.has(element)) continue;

    const username = extractUsername(element);
    if (!username) continue;

    processedElements.add(element);

    if (!elementMap.has(username)) {
      elementMap.set(username, []);
    }
    elementMap.get(username)!.push(element);

    // Check local cache
    if (!localScoreCache.has(username)) {
      usernamesToLookup.push(username);
    }
  }

  // Request scores for uncached usernames
  if (usernamesToLookup.length > 0) {
    const scores = await requestScores(usernamesToLookup);
    for (const [username, score] of Object.entries(scores)) {
      localScoreCache.set(username, score);
    }
  }

  // Inject badges
  for (const [username, elements] of elementMap) {
    const score = localScoreCache.get(username);
    if (score && score.troll_score > 0.3) {
      for (const element of elements) {
        injectBadge(element, score, username);
      }
    }
  }
}

/**
 * Handle tooltip action (whitelist or flag).
 */
function handleTooltipAction(action: 'whitelist' | 'flag', username: string): void {
  console.log(`Tooltip action: ${action} for @${username}`);

  if (action === 'whitelist') {
    // Send whitelist request to background
    chrome.runtime.sendMessage({
      type: 'CLASSIFY_USER',
      payload: {
        username,
        twitter_id: username,
        classification: {
          source: 'manual',
          reason: 'Whitelisted by user',
          confidence: 1.0,
        },
        user_data: null,
      },
    });

    // Update local cache
    localScoreCache.set(username, {
      troll_score: 0,
      status: 'whitelisted',
      source: 'manual',
      classified_at: new Date().toISOString(),
    });

    // Refresh badges
    refreshBadgesForUser(username);
  } else if (action === 'flag') {
    // Show classification dialog for detailed input
    showClassificationDialog(username);
  }
}

/**
 * Handle flag button click - show classification dialog.
 */
function handleFlagClick(username: string, tweetId: string | null): void {
  console.log(`Flag clicked: @${username}, tweet: ${tweetId || 'N/A'}`);
  showClassificationDialog(username, tweetId || undefined);
}

/**
 * Handle classification dialog submission.
 */
function handleClassificationSubmit(data: ClassificationData): void {
  console.log(`Classification submitted for @${data.username}:`, data);

  // Send classification to background
  chrome.runtime.sendMessage({
    type: 'CLASSIFY_USER',
    payload: {
      username: data.username,
      twitter_id: data.username,
      classification: {
        source: 'manual',
        reason: data.reason,
        evidence: data.evidence,
        confidence: data.confidence,
      },
      user_data: {},
    },
  });

  // Update local cache
  localScoreCache.set(data.username, {
    troll_score: data.confidence,
    status: 'confirmed',
    source: 'manual',
    classified_at: new Date().toISOString(),
  });

  // If tweet was flagged, also send tweet data
  if (data.tweetId) {
    chrome.runtime.sendMessage({
      type: 'FLAG_TWEET',
      payload: {
        tweet_id: data.tweetId,
        author_username: data.username,
      } as TweetData,
    });
  }

  // Refresh badges for this user
  refreshBadgesForUser(data.username);
}

/**
 * Refresh badges for a specific user.
 */
function refreshBadgesForUser(username: string): void {
  const elements = findUsernameElements();
  for (const element of elements) {
    const elemUsername = extractUsername(element);
    if (elemUsername === username) {
      const score = localScoreCache.get(username);
      if (score) {
        injectBadge(element, score, username);
      }
    }
  }
}

/**
 * Process tweets and inject flag buttons.
 */
function processTweetElements(): void {
  const tweets = document.querySelectorAll('[data-testid="tweet"]');
  for (const tweet of tweets) {
    injectFlagButton(tweet);
  }
}

/**
 * Collect interactions from tweet elements.
 */
function collectInteractions(): void {
  const tweets = document.querySelectorAll('[data-testid="tweet"]');

  for (const tweet of tweets) {
    // Skip already processed tweets
    if (processedTweetsForInteractions.has(tweet)) continue;
    processedTweetsForInteractions.add(tweet);

    // Parse interactions from this tweet
    const interactions = parseInteractions(tweet);
    if (interactions.length > 0) {
      interactionBuffer.push(...interactions);
    }
  }

  // Deduplicate buffer
  const deduplicated = deduplicateInteractions(interactionBuffer);
  interactionBuffer.length = 0;
  interactionBuffer.push(...deduplicated);

  // Flush if buffer is full
  if (interactionBuffer.length >= INTERACTION_BUFFER_MAX_SIZE) {
    flushInteractionBuffer();
  } else {
    // Schedule flush
    scheduleInteractionFlush();
  }
}

/**
 * Schedule a flush of the interaction buffer.
 */
function scheduleInteractionFlush(): void {
  if (interactionFlushTimer) return; // Already scheduled

  interactionFlushTimer = window.setTimeout(() => {
    interactionFlushTimer = null;
    flushInteractionBuffer();
  }, INTERACTION_BUFFER_TIMEOUT);
}

/**
 * Flush the interaction buffer to the background script.
 */
function flushInteractionBuffer(): void {
  if (interactionBuffer.length === 0) return;

  // Copy and clear buffer
  const interactions = [...interactionBuffer];
  interactionBuffer.length = 0;

  // Clear any pending timer
  if (interactionFlushTimer) {
    clearTimeout(interactionFlushTimer);
    interactionFlushTimer = null;
  }

  // Send to background
  chrome.runtime.sendMessage(
    {
      type: 'BATCH_INTERACTIONS',
      payload: { interactions },
    },
    (response) => {
      if (response?.success) {
        console.log(
          `[TrollHunter] Sent ${interactions.length} interactions, ` +
            `${response.data?.new_interactions || 0} new`
        );
      } else {
        console.error('[TrollHunter] Failed to send interactions:', response?.error);
      }
    }
  );
}

/**
 * Set up MutationObserver to watch for DOM changes.
 */
function setupObserver(): void {
  let debounceTimer: number | null = null;

  const observer = new MutationObserver(() => {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
    }
    debounceTimer = window.setTimeout(() => {
      processUsernameElements();
      processTweetElements();
      collectInteractions();
      setupLikeButtonTracking();
    }, 100);
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });
}

/**
 * Set up hover tracking for context detection.
 * Tracks the last username element the user hovered over.
 *
 * @see TDD-001 Context Detection
 */
function setupHoverTracking(): void {
  document.addEventListener(
    'mouseover',
    (event) => {
      const target = event.target as Element;

      // Find closest link element (username links are <a> tags)
      const link = target.closest('a[href^="/"]');
      if (link) {
        const username = extractUsername(link);
        if (username) {
          setLastHoveredUsername(username);
        }
      }
    },
    { passive: true }
  );
}

/**
 * Set up message listener for popup communication.
 * Handles GET_CONTEXT and REFRESH_BADGES requests from popup.
 *
 * @see TDD-001 Context Detection
 */
function setupMessageListener(): void {
  chrome.runtime.onMessage.addListener(
    (
      message: { type: string; payload?: { username: string } },
      _sender: chrome.runtime.MessageSender,
      sendResponse: (response: unknown) => void
    ) => {
      if (message.type === 'GET_CONTEXT') {
        const context = getCurrentContext();
        sendResponse({ success: true, data: context });
        return true;
      }

      if (message.type === 'REFRESH_BADGES') {
        // Clear cache for this user and re-scan
        const username = message.payload?.username;
        if (username) {
          localScoreCache.delete(username);
          // Force re-process to show updated badge
          processUsernameElements();
        }
        sendResponse({ success: true });
        return true;
      }

      if (message.type === 'SCRAPE_LIST') {
        // Scrape Twitter list members from current page
        if (!isListPage()) {
          sendResponse({ success: false, error: 'Not on a Twitter List page' });
          return true;
        }

        try {
          const result = quickScrapeList();
          sendResponse({ success: true, data: result });
        } catch (error) {
          sendResponse({
            success: false,
            error: error instanceof Error ? error.message : 'Scrape failed',
          });
        }
        return true;
      }

      return false;
    }
  );
}

/**
 * Try to get the current logged-in user's username from the page.
 */
function detectCurrentUser(): void {
  // Look for the account switcher or profile link that shows current user
  const accountLink = document.querySelector('[data-testid="AppTabBar_Profile_Link"]');
  if (accountLink) {
    const href = accountLink.getAttribute('href');
    if (href && href.startsWith('/')) {
      currentUsername = href.split('/')[1];
    }
  }
}

/**
 * Extract tweet info from a tweet element (for like tracking).
 */
function extractTweetInfo(tweetElement: Element): { tweetId: string; authorUsername: string } | null {
  // Get tweet ID from status link
  const statusLink = tweetElement.querySelector('a[href*="/status/"]');
  if (!statusLink) return null;

  const href = statusLink.getAttribute('href') || '';
  const match = href.match(/\/status\/(\d+)/);
  if (!match) return null;

  const tweetId = match[1];

  // Get author username
  const authorLink = tweetElement.querySelector('[data-testid="User-Name"] a[href^="/"]');
  if (!authorLink) return null;

  const authorHref = authorLink.getAttribute('href') || '';
  const authorUsername = authorHref.split('/')[1];
  if (!authorUsername || ['status', 'i', 'home'].includes(authorUsername)) return null;

  return { tweetId, authorUsername };
}

/**
 * Handle like button click event.
 */
function handleLikeClick(event: Event, tweetElement: Element): void {
  const target = event.target as Element;
  const likeButton = target.closest('[data-testid="like"], [data-testid="unlike"]');

  if (!likeButton) return;

  // Check if this is a "like" action (button was in unlike state means it's now liked)
  const isUnlikeButton = likeButton.getAttribute('data-testid') === 'unlike';

  // If clicking unlike, it means they previously liked - we don't track unlikes
  // If clicking like, it means they're liking now
  if (isUnlikeButton) return;

  // Get current user
  if (!currentUsername) {
    detectCurrentUser();
  }

  if (!currentUsername) {
    console.log('[TrollHunter] Could not determine current user for like tracking');
    return;
  }

  // Extract tweet info
  const tweetInfo = extractTweetInfo(tweetElement);
  if (!tweetInfo) return;

  // Create like interaction
  const interaction = createLikeInteraction(
    currentUsername,
    tweetInfo.tweetId,
    tweetInfo.authorUsername
  );

  if (interaction) {
    interactionBuffer.push(interaction);
    console.log(`[TrollHunter] Like captured: @${currentUsername} liked tweet by @${tweetInfo.authorUsername}`);
    scheduleInteractionFlush();
  }
}

/**
 * Set up like button observers for all tweets on the page.
 * Uses event delegation on the tweet container level.
 */
function setupLikeButtonTracking(): void {
  const tweets = document.querySelectorAll('[data-testid="tweet"]');

  for (const tweet of tweets) {
    if (observedLikeButtons.has(tweet)) continue;
    observedLikeButtons.add(tweet);

    // Add click listener to the tweet for like button clicks
    tweet.addEventListener('click', (event) => {
      const target = event.target as Element;
      // Check if click was on or within a like button
      if (target.closest('[data-testid="like"]')) {
        handleLikeClick(event, tweet);
      }
    }, { capture: true });
  }
}

/**
 * Initialize content script.
 */
function init(): void {
  console.log('TrollHunter content script initialized');

  // Inject styles
  injectFlagButtonStyles();

  // Set up handlers
  setTooltipActionCallback(handleTooltipAction);
  setFlagCallback(handleFlagClick);
  setClassificationCallback(handleClassificationSubmit);

  // Set up context detection (TDD-001)
  setupHoverTracking();
  setupMessageListener();

  // Detect current user for like tracking
  detectCurrentUser();

  // Initial scan
  processUsernameElements();
  processTweetElements();
  collectInteractions();
  setupLikeButtonTracking();

  // Set up observer for dynamic content
  setupObserver();

  // Clean up tooltip and context on page navigation (for SPA)
  window.addEventListener('popstate', () => {
    hideTooltip();
    clearHoverContext();
  });
}

// Run when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
