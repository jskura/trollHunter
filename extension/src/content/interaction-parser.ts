/**
 * Interaction Parser - detects and extracts user interactions from X/Twitter DOM.
 *
 * Captures: retweets, replies, quotes, likes
 * Used to build the interaction graph for PageRank scoring.
 */

import { SELECTORS } from './selectors';
import { parseTweet, isRetweet, isQuoteTweet } from './tweet-parser';
import type { InteractionData, InteractionType } from '../shared/types';

/**
 * Parse all interactions from a tweet element.
 * A single tweet can represent multiple interaction types.
 */
export function parseInteractions(tweetElement: Element): InteractionData[] {
  const interactions: InteractionData[] = [];
  const now = new Date().toISOString();

  try {
    // Parse the base tweet data
    const tweetData = parseTweet(tweetElement);
    if (!tweetData) return interactions;

    // Check for retweet
    const retweetInteraction = parseRetweetInteraction(tweetElement, now);
    if (retweetInteraction) {
      interactions.push(retweetInteraction);
    }

    // Check for quote tweet
    const quoteInteraction = parseQuoteInteraction(tweetElement, now);
    if (quoteInteraction) {
      interactions.push(quoteInteraction);
    }

    // Check for reply
    const replyInteraction = parseReplyInteraction(tweetElement, tweetData, now);
    if (replyInteraction) {
      interactions.push(replyInteraction);
    }
  } catch (error) {
    console.error('[TrollHunter] Error parsing interactions:', error);
  }

  return interactions;
}

/**
 * Parse a retweet interaction.
 * Detects when a user has retweeted/reposted another user's tweet.
 */
function parseRetweetInteraction(element: Element, timestamp: string): InteractionData | null {
  if (!isRetweet(element)) return null;

  try {
    // Get the retweeter's username from social context
    const socialContext = element.querySelector(SELECTORS.interaction.socialContext);
    if (!socialContext) return null;

    const retweeterUsername = extractUsernameFromSocialContext(socialContext);
    if (!retweeterUsername) return null;

    // Get the original tweet author and ID
    const originalAuthor = extractOriginalAuthor(element);
    const originalTweetId = extractOriginalTweetId(element);

    if (!originalAuthor || !originalTweetId) return null;

    return {
      type: 'retweet',
      actor_username: retweeterUsername,
      target_tweet_id: originalTweetId,
      target_author_username: originalAuthor,
      timestamp,
    };
  } catch (error) {
    console.error('[TrollHunter] Error parsing retweet:', error);
    return null;
  }
}

/**
 * Parse a quote tweet interaction.
 * Detects when a user quotes another user's tweet.
 */
function parseQuoteInteraction(element: Element, timestamp: string): InteractionData | null {
  if (!isQuoteTweet(element)) return null;

  try {
    // Get the quoter's info (outer tweet author)
    const outerTweet = parseTweet(element);
    if (!outerTweet) return null;

    // Find the nested quoted tweet
    const quotedTweetElement = element.querySelector(SELECTORS.interaction.quotedTweet);
    if (!quotedTweetElement) return null;

    // Parse the quoted tweet
    const quotedTweetId = extractTweetIdFromElement(quotedTweetElement);
    const quotedAuthor = extractAuthorFromElement(quotedTweetElement);

    if (!quotedTweetId || !quotedAuthor) return null;

    // Don't record self-quotes
    if (outerTweet.author_username.toLowerCase() === quotedAuthor.toLowerCase()) {
      return null;
    }

    return {
      type: 'quote',
      actor_username: outerTweet.author_username,
      target_tweet_id: quotedTweetId,
      target_author_username: quotedAuthor,
      timestamp,
      metadata: {
        quote_tweet_id: outerTweet.tweet_id,
        quote_content: outerTweet.content,
      },
    };
  } catch (error) {
    console.error('[TrollHunter] Error parsing quote tweet:', error);
    return null;
  }
}

/**
 * Parse a reply interaction.
 * Detects when a tweet is a reply to another tweet.
 */
function parseReplyInteraction(
  element: Element,
  tweetData: { tweet_id: string; author_username: string },
  timestamp: string
): InteractionData | null {
  try {
    // Check if this tweet is a reply by looking at the URL structure or indicators
    const replyInfo = detectReplyInfo(element);
    if (!replyInfo) return null;

    // Don't record self-replies
    if (tweetData.author_username.toLowerCase() === replyInfo.parentAuthor.toLowerCase()) {
      return null;
    }

    return {
      type: 'reply',
      actor_username: tweetData.author_username,
      target_tweet_id: replyInfo.parentTweetId,
      target_author_username: replyInfo.parentAuthor,
      timestamp,
      metadata: {
        reply_tweet_id: tweetData.tweet_id,
      },
    };
  } catch (error) {
    console.error('[TrollHunter] Error parsing reply:', error);
    return null;
  }
}

/**
 * Extract username from social context element (e.g., "User retweeted").
 */
function extractUsernameFromSocialContext(element: Element): string | null {
  // Look for link to user profile in social context
  const userLink = element.querySelector('a[href^="/"]');
  if (userLink) {
    const href = userLink.getAttribute('href');
    if (href && href.startsWith('/')) {
      const username = href.split('/')[1];
      if (username && !isReservedPath(username)) {
        return username;
      }
    }
  }

  // Fallback: parse text content for @username pattern
  const text = element.textContent || '';
  const match = text.match(/@(\w+)/);
  if (match) return match[1];

  return null;
}

/**
 * Extract the original tweet author from a retweet element.
 */
function extractOriginalAuthor(element: Element): string | null {
  // In a retweet, the displayed author is the original author
  const authorLink = element.querySelector('[data-testid="User-Name"] a[href^="/"]');
  if (authorLink) {
    const href = authorLink.getAttribute('href');
    if (href && href.startsWith('/')) {
      const username = href.split('/')[1];
      if (username && !isReservedPath(username)) {
        return username;
      }
    }
  }
  return null;
}

/**
 * Extract the original tweet ID from a retweet element.
 */
function extractOriginalTweetId(element: Element): string | null {
  // Look for status link
  const statusLinks = element.querySelectorAll('a[href*="/status/"]');
  for (const link of statusLinks) {
    const href = link.getAttribute('href');
    if (href) {
      const match = href.match(/\/status\/(\d+)/);
      if (match) return match[1];
    }
  }
  return null;
}

/**
 * Extract tweet ID from a tweet element.
 */
function extractTweetIdFromElement(element: Element): string | null {
  const statusLink = element.querySelector('a[href*="/status/"]');
  if (statusLink) {
    const href = statusLink.getAttribute('href');
    if (href) {
      const match = href.match(/\/status\/(\d+)/);
      if (match) return match[1];
    }
  }
  return null;
}

/**
 * Extract author username from a tweet element.
 */
function extractAuthorFromElement(element: Element): string | null {
  const authorLink = element.querySelector('[data-testid="User-Name"] a[href^="/"]');
  if (authorLink) {
    const href = authorLink.getAttribute('href');
    if (href && href.startsWith('/')) {
      const username = href.split('/')[1];
      if (username && !isReservedPath(username)) {
        return username;
      }
    }
  }
  return null;
}

/**
 * Detect if a tweet is a reply and extract parent tweet info.
 */
function detectReplyInfo(element: Element): { parentTweetId: string; parentAuthor: string } | null {
  // Method 1: Check for "Replying to @user" indicator
  const replyingTo = element.querySelector('[data-testid="tweet"] > div > div > div > div > a[href^="/"]');

  // Method 2: Look for reply thread indicator in DOM structure
  // Replies often have a thread line or "Show this thread" link
  const threadLine = element.querySelector('[data-testid="tweet"] [style*="border-left"]');

  // Method 3: Parse from URL if we're on a status page with replies
  const currentUrl = window.location.href;
  const replyMatch = currentUrl.match(/\/status\/(\d+)/);

  // For now, detect replies by looking for "Replying to" text
  const tweetTextContainer = element.querySelector('[data-testid="tweet"]');
  if (tweetTextContainer) {
    const fullText = tweetTextContainer.textContent || '';

    // Check for "Replying to @username" pattern
    const replyingToMatch = fullText.match(/Replying to\s+@(\w+)/i);
    if (replyingToMatch) {
      const parentAuthor = replyingToMatch[1];

      // Try to find the parent tweet ID from a link
      const links = element.querySelectorAll('a[href*="/status/"]');
      for (const link of links) {
        const href = link.getAttribute('href') || '';
        // Look for a status link that isn't the current tweet
        if (href.includes(parentAuthor)) {
          const match = href.match(/\/status\/(\d+)/);
          if (match) {
            return { parentTweetId: match[1], parentAuthor };
          }
        }
      }

      // If we found "Replying to" but no tweet ID, return with placeholder
      // The backend can still use this for user-to-user relationship
      return { parentTweetId: 'unknown', parentAuthor };
    }
  }

  return null;
}

/**
 * Check if path is a reserved Twitter route (not a username).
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
 * Track like interactions.
 * Called when user clicks like button (observed via mutation).
 */
export function createLikeInteraction(
  likerUsername: string,
  tweetId: string,
  tweetAuthor: string
): InteractionData | null {
  // Don't record self-likes
  if (likerUsername.toLowerCase() === tweetAuthor.toLowerCase()) {
    return null;
  }

  return {
    type: 'like',
    actor_username: likerUsername,
    target_tweet_id: tweetId,
    target_author_username: tweetAuthor,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Deduplicate interactions based on type + actor + target.
 */
export function deduplicateInteractions(interactions: InteractionData[]): InteractionData[] {
  const seen = new Set<string>();
  return interactions.filter(interaction => {
    const key = `${interaction.type}:${interaction.actor_username}:${interaction.target_tweet_id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
