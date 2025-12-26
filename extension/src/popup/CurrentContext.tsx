/**
 * CurrentContext component - displays detected user context in popup.
 *
 * Shows:
 * - Username from current profile page OR last hovered username
 * - Troll score if available in database
 * - Quick action buttons (Mark as Troll, Refresh)
 *
 * @see TDD-001 for design details
 * @see ADR-006 for decision rationale
 */

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../shared/api';

// =============================================================================
// Types
// =============================================================================

/**
 * Context data received from content script.
 */
interface ContextData {
  username: string | null;
  source: 'profile' | 'hover' | 'none';
  timestamp: number;
  url: string;
}

/**
 * User score data from API.
 */
interface UserScore {
  troll_score: number;
  status: string;
  source: string;
  classified_at: string;
}

/**
 * Component props.
 */
interface Props {
  /** Callback when user clicks "Mark as Troll" */
  onClassify: (username: string) => void;
  /** Whether backend is connected */
  connected: boolean;
}

// =============================================================================
// Component
// =============================================================================

export function CurrentContext({ onClassify, connected }: Props) {
  const { t } = useTranslation();
  const [context, setContext] = useState<ContextData | null>(null);
  const [score, setScore] = useState<UserScore | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [marking, setMarking] = useState(false);
  const [markSuccess, setMarkSuccess] = useState(false);

  // Fetch context on mount
  useEffect(() => {
    fetchContext();
  }, []);

  /**
   * Fetch context from content script and score from API.
   */
  const fetchContext = async () => {
    try {
      setLoading(true);
      setError(null);

      // Get current active tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

      // Check if we're on X/Twitter
      if (!tab.id || !tab.url?.match(/twitter\.com|x\.com/)) {
        setContext({ username: null, source: 'none', timestamp: 0, url: '' });
        setLoading(false);
        return;
      }

      // Request context from content script
      try {
        const response = await chrome.tabs.sendMessage(tab.id, { type: 'GET_CONTEXT' });

        if (response?.success && response.data) {
          setContext(response.data);

          // Fetch score if we have a username and backend is connected
          if (response.data.username && connected) {
            await fetchScore(response.data.username);
          }
        } else {
          setContext({ username: null, source: 'none', timestamp: 0, url: '' });
        }
      } catch (err) {
        // Content script might not be loaded yet
        console.error('Could not communicate with content script:', err);
        setContext({ username: null, source: 'none', timestamp: 0, url: '' });
      }
    } catch (err) {
      setError('Could not detect context');
      console.error('Context fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Fetch score for a username from backend.
   */
  const fetchScore = async (username: string) => {
    try {
      const response = await api.batchLookup([username]);
      if (response.users && response.users[username]) {
        setScore(response.users[username] as UserScore);
      } else {
        setScore(null);
      }
    } catch (err) {
      console.error('Score fetch error:', err);
      setScore(null);
    }
  };

  /**
   * Handle "Mark as Troll" button click.
   * Directly classifies user without going to form.
   */
  const handleMarkAsTroll = async () => {
    if (!context?.username || !connected) return;

    setMarking(true);
    setMarkSuccess(false);
    setError(null);

    try {
      await api.classifyUser({
        username: context.username,
        twitter_id: context.username,
        classification: {
          source: 'manual',
          reason: 'Marked as troll from context menu',
          confidence: 1.0,
        },
        user_data: null,
      });

      setMarkSuccess(true);

      // Update score display
      setScore({
        troll_score: 1.0,
        status: 'confirmed',
        source: 'manual',
        classified_at: new Date().toISOString(),
      });

      // Notify content script to refresh badges
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab.id) {
        chrome.tabs.sendMessage(tab.id, {
          type: 'REFRESH_BADGES',
          payload: { username: context.username },
        });
      }
    } catch (err) {
      console.error('Failed to mark as troll:', err);
      setError(t('context.markError'));
    } finally {
      setMarking(false);
    }
  };

  // =========================================================================
  // Render
  // =========================================================================

  // Loading state
  if (loading) {
    return (
      <div className="p-3 bg-slate-800 rounded-lg">
        <div className="flex items-center gap-2 text-gray-400">
          <div className="animate-spin w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full" />
          <span className="text-sm">{t('context.detecting')}</span>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="p-3 bg-red-900/30 rounded-lg">
        <p className="text-sm text-red-400">{error}</p>
        <button
          onClick={fetchContext}
          className="mt-2 text-xs text-blue-400 hover:underline"
        >
          {t('context.retry')}
        </button>
      </div>
    );
  }

  // No context detected
  if (!context?.username) {
    return (
      <div className="p-3 bg-slate-800 rounded-lg">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-gray-500">📍</span>
          <span className="text-sm text-gray-400">{t('context.noContext')}</span>
        </div>
        <p className="text-xs text-gray-500">{t('context.hoverHint')}</p>
      </div>
    );
  }

  // Context detected - show user info
  return (
    <div className="p-3 bg-slate-800 rounded-lg">
      {/* Source label */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="text-gray-500">📍</span>
          <span className="text-xs text-gray-400">
            {context.source === 'profile'
              ? t('context.fromProfile')
              : t('context.fromHover')}
          </span>
        </div>
        <button
          onClick={fetchContext}
          className="text-gray-500 hover:text-gray-300 transition-colors"
          title={t('context.refresh')}
        >
          🔄
        </button>
      </div>

      {/* Username and score */}
      <div className="flex items-center gap-2 mb-2">
        <a
          href={`https://x.com/${context.username}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-400 hover:underline font-medium"
        >
          @{context.username}
        </a>
        {score && <ScoreBadge score={score.troll_score} status={score.status} />}
      </div>

      {/* Score details or not-in-database message */}
      {score ? (
        <div className="text-xs text-gray-400 mb-3">
          <span>{t('context.status')}: {score.status}</span>
          <span className="mx-2">•</span>
          <span>{t('context.source')}: {score.source}</span>
        </div>
      ) : (
        <div className="text-xs text-gray-500 mb-3">
          {connected ? t('context.notInDatabase') : t('context.backendOffline')}
        </div>
      )}

      {/* Action buttons */}
      <div className="flex gap-2">
        {markSuccess ? (
          <div className="flex-1 py-2 px-3 bg-green-600 rounded text-xs font-medium text-center">
            ✓ {t('context.marked')}
          </div>
        ) : (
          <button
            onClick={handleMarkAsTroll}
            disabled={!connected || marking || score?.status === 'confirmed'}
            className="flex-1 py-2 px-3 bg-red-600 hover:bg-red-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded text-xs font-medium transition-colors"
          >
            {marking ? (
              <span className="flex items-center justify-center gap-2">
                <span className="animate-spin w-3 h-3 border-2 border-white border-t-transparent rounded-full" />
                {t('context.marking')}
              </span>
            ) : score?.status === 'confirmed' ? (
              <span>✓ {t('context.alreadyMarked')}</span>
            ) : (
              <span>🚩 {t('context.markAsTroll')}</span>
            )}
          </button>
        )}
      </div>
    </div>
  );
}

// =============================================================================
// Sub-components
// =============================================================================

/**
 * Score badge component - shows colored badge based on score.
 */
function ScoreBadge({ score, status }: { score: number; status: string }) {
  // Whitelisted users get green check
  if (status === 'whitelisted') {
    return <span className="text-green-400 text-sm" title="Whitelisted">✓</span>;
  }

  const percent = Math.round(score * 100);

  // Color based on score threshold
  let colorClass = 'bg-gray-500';
  let emoji = '';

  if (score >= 0.7) {
    colorClass = 'bg-red-500';
    emoji = '🔴';
  } else if (score >= 0.5) {
    colorClass = 'bg-orange-500';
    emoji = '🟠';
  } else if (score >= 0.3) {
    colorClass = 'bg-yellow-500';
    emoji = '🟡';
  }

  return (
    <span
      className={`${colorClass} text-white text-xs px-2 py-0.5 rounded-full font-medium`}
      title={`Troll score: ${percent}%`}
    >
      {percent}%
    </span>
  );
}

export default CurrentContext;
