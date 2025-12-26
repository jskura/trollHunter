/**
 * API client for TrollHunter backend with retry logic and offline queue.
 */

const API_BASE = 'http://localhost:8000/api';
const MAX_RETRIES = 3;
const RETRY_DELAY = 1000; // ms
const OFFLINE_QUEUE_KEY = 'trollhunter_offline_queue';

interface QueuedRequest {
  id: string;
  endpoint: string;
  options: RequestInit;
  timestamp: number;
}

/**
 * Sleep for specified milliseconds.
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Generate unique ID for queued requests.
 */
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Get offline queue from storage.
 */
async function getOfflineQueue(): Promise<QueuedRequest[]> {
  try {
    const result = await chrome.storage.local.get(OFFLINE_QUEUE_KEY);
    return result[OFFLINE_QUEUE_KEY] || [];
  } catch {
    return [];
  }
}

/**
 * Save offline queue to storage.
 */
async function saveOfflineQueue(queue: QueuedRequest[]): Promise<void> {
  try {
    await chrome.storage.local.set({ [OFFLINE_QUEUE_KEY]: queue });
  } catch (error) {
    console.error('Failed to save offline queue:', error);
  }
}

/**
 * Add request to offline queue.
 */
async function addToOfflineQueue(endpoint: string, options: RequestInit): Promise<void> {
  const queue = await getOfflineQueue();
  queue.push({
    id: generateId(),
    endpoint,
    options: {
      method: options.method,
      body: options.body,
      headers: options.headers as Record<string, string>,
    },
    timestamp: Date.now(),
  });
  await saveOfflineQueue(queue);
  console.log(`Request queued for offline sync: ${endpoint}`);
}

/**
 * Process offline queue when back online.
 */
export async function processOfflineQueue(): Promise<{ processed: number; failed: number }> {
  const queue = await getOfflineQueue();
  if (queue.length === 0) {
    return { processed: 0, failed: 0 };
  }

  console.log(`Processing ${queue.length} queued requests...`);
  let processed = 0;
  let failed = 0;
  const remainingQueue: QueuedRequest[] = [];

  for (const request of queue) {
    try {
      await fetchApi(request.endpoint, request.options, false); // Don't re-queue on failure
      processed++;
    } catch (error) {
      console.error(`Failed to process queued request ${request.id}:`, error);
      // Keep requests that are less than 24 hours old
      if (Date.now() - request.timestamp < 24 * 60 * 60 * 1000) {
        remainingQueue.push(request);
      }
      failed++;
    }
  }

  await saveOfflineQueue(remainingQueue);
  console.log(`Processed ${processed} requests, ${failed} failed, ${remainingQueue.length} remaining`);
  return { processed, failed };
}

/**
 * Check if error is retryable.
 */
function isRetryableError(error: unknown): boolean {
  if (error instanceof TypeError) {
    // Network error (fetch failed)
    return true;
  }
  if (error instanceof Error && error.message.includes('API error: 5')) {
    // 5xx server errors
    return true;
  }
  return false;
}

/**
 * Fetch API with retry logic.
 */
export async function fetchApi<T>(
  endpoint: string,
  options: RequestInit = {},
  queueOnFailure = true
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
      });

      if (!response.ok) {
        throw new Error(`API error: ${response.status} ${response.statusText}`);
      }

      return response.json();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      console.warn(`API request failed (attempt ${attempt + 1}/${MAX_RETRIES}):`, lastError.message);

      if (attempt < MAX_RETRIES - 1 && isRetryableError(error)) {
        // Exponential backoff
        await sleep(RETRY_DELAY * Math.pow(2, attempt));
      }
    }
  }

  // All retries failed
  // For mutating requests (POST, PUT, DELETE), add to offline queue
  if (queueOnFailure && options.method && options.method !== 'GET') {
    await addToOfflineQueue(endpoint, options);
  }

  throw lastError || new Error('Request failed after retries');
}

/**
 * Check backend connectivity.
 */
export async function checkConnectivity(): Promise<boolean> {
  try {
    await fetchApi('/health', {}, false);
    return true;
  } catch {
    return false;
  }
}

export const api = {
  // Health check
  health: () => fetchApi<{ status: string; neo4j: string }>('/health'),

  // Users
  classifyUser: (data: unknown) =>
    fetchApi('/users/classify', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  batchLookup: (usernames: string[]) =>
    fetchApi<{ users: Record<string, unknown> }>('/users/batch-lookup', {
      method: 'POST',
      body: JSON.stringify({ usernames }),
    }),

  whitelistUser: (twitterId: string, reason: string) =>
    fetchApi(`/users/${twitterId}/whitelist`, {
      method: 'PUT',
      body: JSON.stringify({ reason }),
    }),

  getUserHistory: (twitterId: string) =>
    fetchApi(`/users/${twitterId}/history`),

  getRecentTrolls: (limit = 20) =>
    fetchApi<{ users: Array<{ username: string; troll_score: number; classified_at: string }> }>(
      `/users/recent-trolls?limit=${limit}`
    ),

  // Tweets
  flagTweet: (data: unknown) =>
    fetchApi('/tweets/flag', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Scoring
  recalculateScores: () =>
    fetchApi('/scoring/recalculate', { method: 'POST' }),

  getScoringStatus: () =>
    fetchApi('/scoring/status'),

  // Import
  importTwitterList: (data: unknown) =>
    fetchApi('/import/twitter-list', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getImportHistory: () =>
    fetchApi('/import/history'),

  // Export
  exportUsers: (params: Record<string, string>) => {
    const queryString = new URLSearchParams(params).toString();
    return fetchApi(`/export/users?${queryString}`);
  },

  // Interactions
  batchInteractions: (interactions: Array<{
    type: string;
    actor_username: string;
    target_tweet_id: string;
    target_author_username: string;
    timestamp: string;
    metadata?: Record<string, string>;
  }>) =>
    fetchApi<{
      processed: number;
      new_interactions: number;
      updated_interacts_with: number;
      errors: number;
    }>('/interactions/batch', {
      method: 'POST',
      body: JSON.stringify({ interactions }),
    }),

  getInteractionStats: () =>
    fetchApi<{
      total_edges: number;
      total_interactions: number;
      avg_weight: number;
      breakdown: { retweets: number; replies: number; quotes: number; likes: number };
    }>('/interactions/stats'),

  // Offline sync
  processOfflineQueue,
  checkConnectivity,
};
