/**
 * CSS Selectors for X/Twitter DOM elements.
 *
 * Using data-testid attributes where possible (more stable than classes).
 * Last verified: 2024-12-24
 */

export const SELECTORS = {
  // Username links
  username: [
    '[data-testid="User-Name"] a[href^="/"]',
    '[data-testid="UserCell"] a[href^="/"]',
    'a[role="link"][href^="/"][tabindex="-1"]',
  ],

  // Tweet container
  tweet: {
    container: '[data-testid="tweet"]',
    fallbacks: ['article[role="article"]'],
  },

  // Tweet elements
  tweetElements: {
    author: '[data-testid="User-Name"] a',
    content: '[data-testid="tweetText"]',
    timestamp: 'time',
    replyButton: '[data-testid="reply"]',
    retweetButton: '[data-testid="retweet"]',
    likeButton: '[data-testid="like"]',
    shareButton: '[data-testid="share"]',
  },

  // Stats (numbers next to buttons)
  stats: {
    replies: '[data-testid="reply"] span',
    retweets: '[data-testid="retweet"] span',
    likes: '[data-testid="like"] span',
  },

  // Profile page
  profile: {
    header: '[data-testid="UserName"]',
    bio: '[data-testid="UserDescription"]',
    followersCount: 'a[href$="/followers"] span',
    followingCount: 'a[href$="/following"] span',
  },

  // Interaction indicators
  interaction: {
    /** Social context shows "Retweeted", "Reposted", "Liked" etc */
    socialContext: '[data-testid="socialContext"]',
    /** Nested tweet within tweet (quote tweet) */
    quotedTweet: '[data-testid="tweet"] [data-testid="tweet"]',
    /** Reply indicator in URL or element */
    replyIndicator: '[data-testid="tweet"] a[href*="/status/"][href*="replyTo"]',
    /** Like button states */
    likeButton: '[data-testid="like"]',
    unlikeButton: '[data-testid="unlike"]',
  },

  // Twitter List page
  list: {
    memberContainer: '[data-testid="cellInnerDiv"]',
    userCell: '[data-testid="UserCell"]',
    username: '[data-testid="UserCell"] a[href^="/"]',
    displayName: '[data-testid="UserCell"] [dir="ltr"] span',
  },
} as const;

export const SELECTOR_VERSION = '2024-12-24';
