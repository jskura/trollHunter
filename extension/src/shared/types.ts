/**
 * Shared types for TrollHunter extension.
 */

export interface UserScore {
  troll_score: number;
  status: 'unknown' | 'suspected' | 'confirmed' | 'whitelisted';
  source: string | null;
  classified_at: string | null;
}

export interface TweetData {
  tweet_id: string;
  author_username: string;
  author_id?: string;
  content?: string;
  created_at?: string;
  stats?: {
    likes: number;
    retweets: number;
    replies: number;
  };
}

export interface ClassificationRequest {
  twitter_id: string;
  username: string;
  classification: {
    source: 'manual' | 'import' | 'algorithm' | 'botometer';
    reason?: string;
    evidence?: string[];
    confidence: number;
  };
  user_data?: {
    display_name?: string;
    bio?: string;
    followers_count?: number;
    following_count?: number;
  };
}

export interface BatchLookupResponse {
  users: Record<string, UserScore | null>;
}

export interface Message {
  type: string;
  payload?: unknown;
}

export interface FlagTweetMessage extends Message {
  type: 'FLAG_TWEET';
  payload: TweetData;
}

export interface ClassifyUserMessage extends Message {
  type: 'CLASSIFY_USER';
  payload: ClassificationRequest;
}

export interface BatchLookupMessage extends Message {
  type: 'BATCH_LOOKUP';
  payload: { usernames: string[] };
}

// =============================================================================
// Context Detection Types (TDD-001)
// =============================================================================

/**
 * Browsing context detected by content script.
 * Used for popup to show current user being viewed/hovered.
 */
export interface BrowsingContext {
  /** Detected username (null if none detected) */
  username: string | null;
  /** Source of context detection */
  source: 'profile' | 'hover' | 'none';
  /** Timestamp when context was captured */
  timestamp: number;
  /** Current page URL */
  url: string;
}

/**
 * Message to request current context from content script.
 */
export interface GetContextMessage extends Message {
  type: 'GET_CONTEXT';
}

/**
 * Response from content script with browsing context.
 */
export interface ContextResponse {
  success: boolean;
  data: BrowsingContext;
}

// =============================================================================
// Interaction Types (Phase 3)
// =============================================================================

/**
 * Type of interaction between users on X/Twitter.
 */
export type InteractionType = 'retweet' | 'reply' | 'quote' | 'like';

/**
 * Data captured when one user interacts with another's content.
 */
export interface InteractionData {
  /** Type of interaction */
  type: InteractionType;
  /** Username of the user performing the action */
  actor_username: string;
  /** ID of the tweet being interacted with */
  target_tweet_id: string;
  /** Username of the tweet's author */
  target_author_username: string;
  /** When the interaction was detected (ISO 8601) */
  timestamp: string;
  /** Optional additional data */
  metadata?: {
    /** For replies: the ID of the reply tweet */
    reply_tweet_id?: string;
    /** For quotes: the ID of the quote tweet */
    quote_tweet_id?: string;
    /** For quotes: the quote text content */
    quote_content?: string;
  };
}

/**
 * Message to send batch interactions to background.
 */
export interface BatchInteractionsMessage extends Message {
  type: 'BATCH_INTERACTIONS';
  payload: { interactions: InteractionData[] };
}

/**
 * Response from batch interactions API.
 */
export interface BatchInteractionsResponse {
  processed: number;
  new_interactions: number;
  updated_interacts_with: number;
  errors: number;
}

export type ExtensionMessage =
  | FlagTweetMessage
  | ClassifyUserMessage
  | BatchLookupMessage
  | GetContextMessage
  | BatchInteractionsMessage;
