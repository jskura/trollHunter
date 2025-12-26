# TDD-001: Context Detection Feature

> **Status**: Draft
> **Data**: 2024-12-25
> **Autor**: Claude
> **ADR**: [ADR-006](../decisions/ADR-006-context-detection.md)

## 1. Overview

### 1.1 Purpose

Implementacja funkcji "Context Detection" w popup extension, która automatycznie wykrywa i wyświetla informacje o aktualnie oglądanym lub wskazywanym użytkowniku X/Twitter.

### 1.2 Goals

1. Popup automatycznie pokazuje username z aktualnej strony profilu
2. Popup pokazuje ostatnio "najechany" username (hover) gdy na timeline
3. Użytkownik może jednym kliknięciem oznaczyć użytkownika jako trolla
4. Szybkie sprawdzenie score bez wpisywania username

### 1.3 Non-Goals

- Nie implementujemy listy wielu użytkowników z timeline
- Nie implementujemy automatycznego oznaczania
- Nie zmieniamy istniejącego flow tooltip'a

## 2. Technical Approach

### 2.1 Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        POPUP                                 │
│  ┌────────────────────────────────────────────────────────┐ │
│  │ Current Context Component                               │ │
│  │ - Displays detected username                           │ │
│  │ - Shows score if available                             │ │
│  │ - Quick action buttons                                 │ │
│  └───────────────────────────┬────────────────────────────┘ │
│                              │                               │
│                    GET_CONTEXT message                       │
│                              │                               │
└──────────────────────────────┼───────────────────────────────┘
                               │
┌──────────────────────────────┼───────────────────────────────┐
│             CONTENT SCRIPT   │                               │
│                              ▼                               │
│  ┌────────────────────────────────────────────────────────┐ │
│  │ Context Manager                                         │ │
│  │ - Tracks current URL (profile detection)               │ │
│  │ - Tracks last hovered username                         │ │
│  │ - Responds to GET_CONTEXT                              │ │
│  └────────────────────────────────────────────────────────┘ │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐ │
│  │ Hover Tracker                                           │ │
│  │ - Listens to mouseover on username elements            │ │
│  │ - Stores last hovered username with timestamp          │ │
│  └────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘
```

### 2.2 Data Flow

```
┌─────────┐      ┌─────────────┐      ┌─────────────┐
│  User   │      │   Popup     │      │   Content   │
│         │      │             │      │   Script    │
└────┬────┘      └──────┬──────┘      └──────┬──────┘
     │                  │                     │
     │  Click ext icon  │                     │
     │─────────────────>│                     │
     │                  │                     │
     │                  │  GET_CONTEXT        │
     │                  │────────────────────>│
     │                  │                     │
     │                  │                     │ Check URL
     │                  │                     │ Check lastHover
     │                  │                     │
     │                  │  CONTEXT_RESPONSE   │
     │                  │<────────────────────│
     │                  │                     │
     │                  │ Display context     │
     │                  │ Fetch score         │
     │                  │                     │
     │  See context     │                     │
     │<─────────────────│                     │
     │                  │                     │
     │  Click "Mark"    │                     │
     │─────────────────>│                     │
     │                  │                     │
     │                  │  CLASSIFY_USER      │
     │                  │────────────────────>│ (via background)
     │                  │                     │
```

## 3. Components

### 3.1 Content Script: Context Manager

**File**: `extension/src/content/context-manager.ts` (new)

```typescript
/**
 * Context Manager - tracks current browsing context for popup.
 *
 * Provides:
 * - Current profile username (from URL)
 * - Last hovered username
 * - Context source (profile/hover/none)
 */

interface BrowsingContext {
  username: string | null;
  source: 'profile' | 'hover' | 'none';
  timestamp: number;
  url: string;
}

// State
let lastHoveredUsername: string | null = null;
let lastHoverTimestamp: number = 0;

/**
 * Extract username from current URL if on profile page.
 */
function getProfileUsernameFromURL(): string | null {
  const url = window.location.href;

  // Match: x.com/username or twitter.com/username
  // Exclude: x.com/home, x.com/explore, x.com/search, etc.
  const match = url.match(/(?:twitter\.com|x\.com)\/([a-zA-Z0-9_]+)(?:\/|$|\?)/);

  if (match) {
    const username = match[1];
    const reserved = ['home', 'explore', 'search', 'messages',
                      'notifications', 'i', 'settings', 'compose'];
    if (!reserved.includes(username.toLowerCase())) {
      return username;
    }
  }

  return null;
}

/**
 * Set last hovered username.
 * Called from hover tracking.
 */
function setLastHoveredUsername(username: string): void {
  lastHoveredUsername = username;
  lastHoverTimestamp = Date.now();
}

/**
 * Get current browsing context.
 * Priority: profile URL > last hover > none
 */
function getCurrentContext(): BrowsingContext {
  // Check profile URL first
  const profileUsername = getProfileUsernameFromURL();
  if (profileUsername) {
    return {
      username: profileUsername,
      source: 'profile',
      timestamp: Date.now(),
      url: window.location.href
    };
  }

  // Check last hover (valid for 60 seconds)
  const hoverAge = Date.now() - lastHoverTimestamp;
  if (lastHoveredUsername && hoverAge < 60000) {
    return {
      username: lastHoveredUsername,
      source: 'hover',
      timestamp: lastHoverTimestamp,
      url: window.location.href
    };
  }

  // No context
  return {
    username: null,
    source: 'none',
    timestamp: Date.now(),
    url: window.location.href
  };
}

export {
  getCurrentContext,
  setLastHoveredUsername,
  getProfileUsernameFromURL,
  BrowsingContext
};
```

### 3.2 Content Script: Hover Tracker Integration

**File**: `extension/src/content/index.ts` (modify)

Add hover tracking to existing username detection:

```typescript
import { setLastHoveredUsername, getCurrentContext } from './context-manager';

// Add to existing code...

/**
 * Track hover on username elements.
 */
function setupHoverTracking(): void {
  document.addEventListener('mouseover', (event) => {
    const target = event.target as Element;

    // Check if target is a username link
    const usernameLink = target.closest('[href^="/"]');
    if (usernameLink) {
      const username = extractUsername(usernameLink);
      if (username) {
        setLastHoveredUsername(username);
      }
    }
  }, { passive: true });
}

/**
 * Handle GET_CONTEXT message from popup.
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_CONTEXT') {
    const context = getCurrentContext();
    sendResponse({ success: true, data: context });
    return true;
  }
  // ... existing message handlers
});

// Add to init()
function init(): void {
  // ... existing init code
  setupHoverTracking();
}
```

### 3.3 Popup: Current Context Component

**File**: `extension/src/popup/CurrentContext.tsx` (new)

```typescript
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../shared/api';

interface ContextData {
  username: string | null;
  source: 'profile' | 'hover' | 'none';
  timestamp: number;
  url: string;
}

interface UserScore {
  troll_score: number;
  status: string;
  source: string;
  classified_at: string;
}

interface Props {
  onClassify: (username: string) => void;
}

export function CurrentContext({ onClassify }: Props) {
  const { t } = useTranslation();
  const [context, setContext] = useState<ContextData | null>(null);
  const [score, setScore] = useState<UserScore | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchContext();
  }, []);

  const fetchContext = async () => {
    try {
      setLoading(true);

      // Get current tab
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

      if (!tab.id || !tab.url?.match(/twitter\.com|x\.com/)) {
        setContext({ username: null, source: 'none', timestamp: 0, url: '' });
        setLoading(false);
        return;
      }

      // Request context from content script
      const response = await chrome.tabs.sendMessage(tab.id, { type: 'GET_CONTEXT' });

      if (response?.success && response.data) {
        setContext(response.data);

        // Fetch score if we have a username
        if (response.data.username) {
          await fetchScore(response.data.username);
        }
      }
    } catch (err) {
      setError('Could not detect context');
      console.error('Context fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchScore = async (username: string) => {
    try {
      const response = await api.batchLookup([username]);
      if (response.users && response.users[username]) {
        setScore(response.users[username]);
      }
    } catch (err) {
      console.error('Score fetch error:', err);
    }
  };

  const handleMarkAsTroll = () => {
    if (context?.username) {
      onClassify(context.username);
    }
  };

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

  if (!context?.username) {
    return (
      <div className="p-3 bg-slate-800 rounded-lg">
        <p className="text-sm text-gray-400">{t('context.noContext')}</p>
        <p className="text-xs text-gray-500 mt-1">{t('context.hoverHint')}</p>
      </div>
    );
  }

  return (
    <div className="p-3 bg-slate-800 rounded-lg">
      {/* Header */}
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs text-gray-400">
          {context.source === 'profile' ? t('context.fromProfile') : t('context.fromHover')}
        </span>
      </div>

      {/* Username */}
      <div className="flex items-center gap-2 mb-3">
        <a
          href={`https://x.com/${context.username}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-400 hover:underline font-medium"
        >
          @{context.username}
        </a>
        {score && (
          <ScoreBadge score={score.troll_score} status={score.status} />
        )}
      </div>

      {/* Score details */}
      {score ? (
        <div className="text-xs text-gray-400 mb-3">
          <span>{t('context.status')}: {score.status}</span>
          <span className="mx-2">•</span>
          <span>{t('context.source')}: {score.source}</span>
        </div>
      ) : (
        <div className="text-xs text-gray-500 mb-3">
          {t('context.notInDatabase')}
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2">
        <button
          onClick={handleMarkAsTroll}
          className="flex-1 py-2 px-3 bg-red-600 hover:bg-red-700 rounded text-xs font-medium transition-colors"
        >
          {t('context.markAsTroll')}
        </button>
        <button
          onClick={fetchContext}
          className="py-2 px-3 bg-slate-700 hover:bg-slate-600 rounded text-xs transition-colors"
          title={t('context.refresh')}
        >
          🔄
        </button>
      </div>
    </div>
  );
}

function ScoreBadge({ score, status }: { score: number; status: string }) {
  const percent = Math.round(score * 100);

  if (status === 'whitelisted') {
    return <span className="text-green-400 text-sm">✓</span>;
  }

  let colorClass = 'bg-gray-500';
  if (score >= 0.7) colorClass = 'bg-red-500';
  else if (score >= 0.5) colorClass = 'bg-orange-500';
  else if (score >= 0.3) colorClass = 'bg-yellow-500';

  return (
    <span className={`${colorClass} text-white text-xs px-2 py-0.5 rounded-full`}>
      {percent}%
    </span>
  );
}
```

### 3.4 Popup: App.tsx Integration

**File**: `extension/src/popup/App.tsx` (modify)

```typescript
import { CurrentContext } from './CurrentContext';

function App() {
  // ... existing state

  const handleQuickClassify = (username: string) => {
    setActiveTab('add');
    // Pre-fill the username in the form
    // This requires lifting state or using context/store
  };

  return (
    <div className="space-y-3">
      {/* Header */}
      {/* ... existing header ... */}

      {/* NEW: Current Context Section */}
      <CurrentContext onClassify={handleQuickClassify} />

      {/* Connection Status */}
      {/* ... existing status ... */}

      {/* Tabs */}
      {/* ... existing tabs ... */}
    </div>
  );
}
```

### 3.5 Translations

**File**: `extension/src/locales/en/translation.json` (add)

```json
{
  "context": {
    "detecting": "Detecting context...",
    "noContext": "No user detected",
    "hoverHint": "Hover over a username on X/Twitter",
    "fromProfile": "From profile page",
    "fromHover": "Last hovered",
    "status": "Status",
    "source": "Source",
    "notInDatabase": "Not in database",
    "markAsTroll": "Mark as Troll",
    "refresh": "Refresh"
  }
}
```

**File**: `extension/src/locales/pl/translation.json` (add)

```json
{
  "context": {
    "detecting": "Wykrywanie kontekstu...",
    "noContext": "Nie wykryto użytkownika",
    "hoverHint": "Najedź kursorem na username na X/Twitter",
    "fromProfile": "Ze strony profilu",
    "fromHover": "Ostatnio najechany",
    "status": "Status",
    "source": "Źródło",
    "notInDatabase": "Brak w bazie",
    "markAsTroll": "Oznacz jako trolla",
    "refresh": "Odśwież"
  }
}
```

## 4. API Changes

Nie są wymagane zmiany w backend API. Wykorzystujemy istniejące endpointy:

- `POST /api/users/batch-lookup` - do pobierania score
- `POST /api/users/classify` - do oznaczania

## 5. Message Types

Nowy typ wiadomości do dodania w `shared/types.ts`:

```typescript
// Context detection messages
interface GetContextMessage {
  type: 'GET_CONTEXT';
}

interface ContextResponse {
  success: boolean;
  data: {
    username: string | null;
    source: 'profile' | 'hover' | 'none';
    timestamp: number;
    url: string;
  };
}
```

## 6. Testing Strategy

### 6.1 Manual Testing

| Scenario | Steps | Expected |
|----------|-------|----------|
| Profile page | Go to x.com/elonmusk, open popup | Shows "@elonmusk" from profile |
| Timeline hover | Go to home, hover on username, open popup | Shows last hovered username |
| No context | Open popup on x.com/home without hovering | Shows "No user detected" |
| Score display | User is in database | Shows score badge |
| Mark action | Click "Mark as Troll" | Opens Add tab with username |

### 6.2 Edge Cases

- Popup opened before content script loaded
- Content script not injected (not on x.com)
- Hover timeout (>60 seconds ago)
- Multiple rapid hovers
- Tab changed during popup open

## 7. Implementation Plan

### Phase 1: Content Script (2-3h)
1. Create `context-manager.ts`
2. Add hover tracking to `index.ts`
3. Add message handler for `GET_CONTEXT`

### Phase 2: Popup UI (2-3h)
1. Create `CurrentContext.tsx` component
2. Integrate into `App.tsx`
3. Add translations

### Phase 3: Integration (1-2h)
1. Wire up quick classify action
2. Handle edge cases
3. Add loading/error states

### Phase 4: Testing (1h)
1. Manual testing all scenarios
2. Fix bugs

### Phase 5: Polish (1h)
1. UI refinements
2. Performance check
3. Documentation update

**Total estimated**: 7-10 hours

## 8. Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| Content script not loaded when popup opens | Show error state, retry button |
| Hover tracking performance | Use passive listener, debounce |
| Context stale after long popup open | Add refresh button, show timestamp |

## 9. Future Enhancements

1. **Multi-user context** - show list of visible users on timeline
2. **Smart suggestions** - suggest users with high activity but no score
3. **Keyboard shortcut** - quick-mark with hotkey
4. **Context history** - show recently viewed profiles

## 10. References

- [ADR-006: Context Detection](../decisions/ADR-006-context-detection.md)
- [FR-004: Overlay](../requirements/FR-004-overlay.md)
- [Chrome Extension Messaging](https://developer.chrome.com/docs/extensions/mv3/messaging/)
