/**
 * Background service worker for TrollHunter extension.
 *
 * Handles:
 * - API communication with backend
 * - Message routing between popup and content scripts
 * - Cache management
 * - Retry logic and offline queue processing
 */

import { api, processOfflineQueue, checkConnectivity } from '../shared/api';
import type { ExtensionMessage, BatchLookupResponse, UserScore } from '../shared/types';

// Cache for user scores (in-memory, cleared on service worker restart)
const scoreCache = new Map<string, { score: UserScore | null; timestamp: number }>();
const CACHE_TTL = 60 * 60 * 1000; // 1 hour

// Connectivity state
let isOnline = true;
let connectivityCheckInterval: ReturnType<typeof setInterval> | null = null;

/**
 * Initialize background worker.
 */
async function initialize(): Promise<void> {
  console.log('TrollHunter background service worker initializing...');

  // Check initial connectivity
  isOnline = await checkConnectivity();
  console.log(`Initial connectivity: ${isOnline ? 'online' : 'offline'}`);

  // Set up periodic connectivity check
  startConnectivityCheck();

  // Process any queued requests if online
  if (isOnline) {
    try {
      const result = await processOfflineQueue();
      if (result.processed > 0) {
        console.log(`Processed ${result.processed} queued requests on startup`);
      }
    } catch (error) {
      console.error('Failed to process offline queue on startup:', error);
    }
  }

  console.log('TrollHunter background service worker started');
}

/**
 * Start periodic connectivity check.
 */
function startConnectivityCheck(): void {
  if (connectivityCheckInterval) {
    clearInterval(connectivityCheckInterval);
  }

  connectivityCheckInterval = setInterval(async () => {
    const wasOnline = isOnline;
    isOnline = await checkConnectivity();

    // If we just came back online, process queued requests
    if (!wasOnline && isOnline) {
      console.log('Connection restored, processing offline queue...');
      try {
        await processOfflineQueue();
      } catch (error) {
        console.error('Failed to process offline queue:', error);
      }
    }
  }, 30000); // Check every 30 seconds
}

/**
 * Get cached score or fetch from API.
 */
async function getCachedScore(username: string): Promise<UserScore | null | undefined> {
  const cached = scoreCache.get(username);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.score;
  }
  return undefined; // undefined means not in cache
}

/**
 * Set score in cache.
 */
function setCachedScore(username: string, score: UserScore | null): void {
  scoreCache.set(username, { score, timestamp: Date.now() });
}

/**
 * Clear cache for a specific user.
 */
function clearCachedScore(username: string): void {
  scoreCache.delete(username);
}

/**
 * Handle batch lookup with caching.
 */
async function handleBatchLookup(
  usernames: string[]
): Promise<BatchLookupResponse> {
  // Check cache first
  const cached: Record<string, UserScore | null> = {};
  const uncached: string[] = [];

  for (const username of usernames) {
    const cachedScore = await getCachedScore(username);
    if (cachedScore !== undefined) {
      cached[username] = cachedScore;
    } else {
      uncached.push(username);
    }
  }

  // Fetch uncached from API
  if (uncached.length > 0) {
    try {
      const response = await api.batchLookup(uncached);
      for (const [username, score] of Object.entries(response.users)) {
        setCachedScore(username, score as UserScore | null);
        cached[username] = score as UserScore | null;
      }
    } catch (error) {
      console.error('Batch lookup failed:', error);
      // Return what we have from cache, mark uncached as null
      for (const username of uncached) {
        cached[username] = null;
      }
    }
  }

  return { users: cached };
}

/**
 * Handle classify user request.
 */
async function handleClassifyUser(data: unknown): Promise<unknown> {
  try {
    const result = await api.classifyUser(data);
    // Invalidate cache for this user
    const request = data as { username: string };
    clearCachedScore(request.username);
    return result;
  } catch (error) {
    console.error('Classify user failed:', error);
    // Request will be queued by api.ts if offline
    throw error;
  }
}

/**
 * Handle flag tweet request.
 */
async function handleFlagTweet(data: unknown): Promise<unknown> {
  try {
    return await api.flagTweet(data);
  } catch (error) {
    console.error('Flag tweet failed:', error);
    // Request will be queued by api.ts if offline
    throw error;
  }
}

/**
 * Handle whitelist user request.
 */
async function handleWhitelistUser(username: string, reason: string): Promise<unknown> {
  try {
    const result = await api.whitelistUser(username, reason);
    clearCachedScore(username);
    return result;
  } catch (error) {
    console.error('Whitelist user failed:', error);
    throw error;
  }
}

/**
 * Handle batch interactions request.
 */
async function handleBatchInteractions(interactions: Array<{
  type: string;
  actor_username: string;
  target_tweet_id: string;
  target_author_username: string;
  timestamp: string;
  metadata?: Record<string, string>;
}>): Promise<unknown> {
  if (!interactions || interactions.length === 0) {
    return { processed: 0, new_interactions: 0, updated_interacts_with: 0, errors: 0 };
  }

  try {
    const result = await api.batchInteractions(interactions);
    console.log(`Processed ${result.processed} interactions, ${result.new_interactions} new`);
    return result;
  } catch (error) {
    console.error('Batch interactions failed:', error);
    // Request will be queued by api.ts if offline
    throw error;
  }
}

/**
 * Get connectivity status.
 */
function getConnectivityStatus(): { online: boolean } {
  return { online: isOnline };
}

/**
 * Message listener for content scripts and popup.
 */
chrome.runtime.onMessage.addListener(
  (
    message: ExtensionMessage & { type: string; payload?: unknown },
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response: unknown) => void
  ) => {
    (async () => {
      try {
        switch (message.type) {
          case 'BATCH_LOOKUP': {
            const payload = message.payload as { usernames: string[] };
            const result = await handleBatchLookup(payload.usernames);
            sendResponse({ success: true, data: result });
            break;
          }

          case 'CLASSIFY_USER': {
            const result = await handleClassifyUser(message.payload);
            sendResponse({ success: true, data: result });
            break;
          }

          case 'FLAG_TWEET': {
            const result = await handleFlagTweet(message.payload);
            sendResponse({ success: true, data: result });
            break;
          }

          case 'WHITELIST_USER': {
            const payload = message.payload as { username: string; reason: string };
            const result = await handleWhitelistUser(payload.username, payload.reason);
            sendResponse({ success: true, data: result });
            break;
          }

          case 'BATCH_INTERACTIONS': {
            const payload = message.payload as { interactions: Array<{
              type: string;
              actor_username: string;
              target_tweet_id: string;
              target_author_username: string;
              timestamp: string;
              metadata?: Record<string, string>;
            }> };
            const result = await handleBatchInteractions(payload.interactions);
            sendResponse({ success: true, data: result });
            break;
          }

          case 'GET_CONNECTIVITY': {
            sendResponse({ success: true, data: getConnectivityStatus() });
            break;
          }

          case 'PROCESS_OFFLINE_QUEUE': {
            const result = await processOfflineQueue();
            sendResponse({ success: true, data: result });
            break;
          }

          case 'CLEAR_CACHE': {
            scoreCache.clear();
            sendResponse({ success: true, data: { cleared: true } });
            break;
          }

          default:
            sendResponse({ success: false, error: 'Unknown message type' });
        }
      } catch (error) {
        sendResponse({
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    })();

    // Return true to indicate async response
    return true;
  }
);

// Handle extension install/update
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('TrollHunter installed');
    // Set default settings
    chrome.storage.sync.set({
      trollhunterSettings: {
        showBadges: true,
        showFlagButton: true,
        minScoreForBadge: 0.3,
        autoSync: true,
      },
    });
  } else if (details.reason === 'update') {
    console.log('TrollHunter updated to version', chrome.runtime.getManifest().version);
  }
});

// Handle alarms for periodic tasks
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'processOfflineQueue') {
    if (isOnline) {
      try {
        await processOfflineQueue();
      } catch (error) {
        console.error('Failed to process offline queue from alarm:', error);
      }
    }
  }
});

// Set up periodic alarm for offline queue processing
chrome.alarms.create('processOfflineQueue', {
  periodInMinutes: 5,
});

// Initialize on load
initialize();
