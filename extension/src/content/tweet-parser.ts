/**
 * Tweet Parser - extracts tweet data from X/Twitter DOM.
 */

import { SELECTORS } from './selectors';
import type { TweetData } from '../shared/types';

/**
 * Parse a single tweet element and extract data.
 */
export function parseTweet(tweetElement: Element): TweetData | null {
  try {
    // Get tweet ID from article or link
    const tweetId = extractTweetId(tweetElement);
    if (!tweetId) return null;

    // Get author info
    const authorInfo = extractAuthorInfo(tweetElement);
    if (!authorInfo) return null;

    // Get content
    const content = extractContent(tweetElement);

    // Get timestamp
    const createdAt = extractTimestamp(tweetElement);

    // Get stats
    const stats = extractStats(tweetElement);

    return {
      tweet_id: tweetId,
      author_username: authorInfo.username,
      author_id: authorInfo.id,
      content,
      created_at: createdAt,
      stats,
    };
  } catch (error) {
    console.error('Error parsing tweet:', error);
    return null;
  }
}

/**
 * Extract tweet ID from element.
 */
function extractTweetId(element: Element): string | null {
  // Try to find link to tweet status
  const statusLink = element.querySelector('a[href*="/status/"]');
  if (statusLink) {
    const href = statusLink.getAttribute('href');
    if (href) {
      const match = href.match(/\/status\/(\d+)/);
      if (match) return match[1];
    }
  }

  // Try time element's parent link
  const timeElement = element.querySelector('time');
  if (timeElement) {
    const parentLink = timeElement.closest('a');
    if (parentLink) {
      const href = parentLink.getAttribute('href');
      if (href) {
        const match = href.match(/\/status\/(\d+)/);
        if (match) return match[1];
      }
    }
  }

  return null;
}

/**
 * Extract author information.
 */
function extractAuthorInfo(element: Element): { username: string; id?: string } | null {
  // Find username link
  for (const selector of SELECTORS.username) {
    const usernameElement = element.querySelector(selector);
    if (usernameElement) {
      const href = usernameElement.getAttribute('href');
      if (href && href.startsWith('/')) {
        const username = href.split('/')[1];
        if (username && !isReservedPath(username)) {
          return { username };
        }
      }
    }
  }

  // Fallback: look for @username pattern in text
  const userNameContainer = element.querySelector('[data-testid="User-Name"]');
  if (userNameContainer) {
    const text = userNameContainer.textContent || '';
    const match = text.match(/@(\w+)/);
    if (match) {
      return { username: match[1] };
    }
  }

  return null;
}

/**
 * Check if path is reserved (not a username).
 */
function isReservedPath(path: string): boolean {
  const reserved = [
    'home', 'explore', 'search', 'notifications', 'messages',
    'i', 'settings', 'compose', 'status', 'intent', 'hashtag',
    'lists', 'bookmarks', 'communities', 'premium'
  ];
  return reserved.includes(path.toLowerCase());
}

/**
 * Extract tweet content.
 */
function extractContent(element: Element): string | undefined {
  const contentElement = element.querySelector(SELECTORS.tweetElements.content);
  if (contentElement) {
    return contentElement.textContent?.trim();
  }
  return undefined;
}

/**
 * Extract timestamp.
 */
function extractTimestamp(element: Element): string | undefined {
  const timeElement = element.querySelector(SELECTORS.tweetElements.timestamp);
  if (timeElement) {
    const datetime = timeElement.getAttribute('datetime');
    if (datetime) return datetime;
  }
  return undefined;
}

/**
 * Extract engagement stats.
 */
function extractStats(element: Element): { likes: number; retweets: number; replies: number } {
  const stats = {
    likes: 0,
    retweets: 0,
    replies: 0,
  };

  // Parse reply count
  const replyButton = element.querySelector(SELECTORS.tweetElements.replyButton);
  if (replyButton) {
    stats.replies = parseStatNumber(replyButton);
  }

  // Parse retweet count
  const retweetButton = element.querySelector(SELECTORS.tweetElements.retweetButton);
  if (retweetButton) {
    stats.retweets = parseStatNumber(retweetButton);
  }

  // Parse like count
  const likeButton = element.querySelector(SELECTORS.tweetElements.likeButton);
  if (likeButton) {
    stats.likes = parseStatNumber(likeButton);
  }

  return stats;
}

/**
 * Parse stat number from button element.
 */
function parseStatNumber(button: Element): number {
  const span = button.querySelector('span[data-testid]') || button.querySelector('span');
  if (span) {
    const text = span.textContent?.trim() || '';
    return parseCompactNumber(text);
  }
  return 0;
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
 * Find all tweet elements on the page.
 */
export function findTweetElements(): Element[] {
  const tweets: Element[] = [];

  // Primary selector
  const primary = document.querySelectorAll(SELECTORS.tweet.container);
  tweets.push(...Array.from(primary));

  // Fallback selectors
  if (tweets.length === 0) {
    for (const fallback of SELECTORS.tweet.fallbacks) {
      const found = document.querySelectorAll(fallback);
      tweets.push(...Array.from(found));
    }
  }

  return tweets;
}

/**
 * Check if element is a retweet.
 */
export function isRetweet(element: Element): boolean {
  // Look for "Retweeted" indicator
  const socialContext = element.querySelector('[data-testid="socialContext"]');
  if (socialContext) {
    const text = socialContext.textContent?.toLowerCase() || '';
    return text.includes('retweet') || text.includes('reposted');
  }
  return false;
}

/**
 * Check if element is a quote tweet.
 */
export function isQuoteTweet(element: Element): boolean {
  // Quote tweets have nested tweet structure
  const quotedTweet = element.querySelector('[data-testid="tweet"] [data-testid="tweet"]');
  return quotedTweet !== null;
}

/**
 * Get original author of retweet.
 */
export function getRetweetOriginalAuthor(element: Element): string | null {
  if (!isRetweet(element)) return null;

  const authorInfo = extractAuthorInfo(element);
  return authorInfo?.username || null;
}
