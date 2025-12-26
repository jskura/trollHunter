# TrollHunter Chrome Extension

> **Version**: 0.1.0
> **Stack**: TypeScript / React / Vite / Manifest V3
> **Status**: Development

## Overview

The TrollHunter Chrome Extension is a Manifest V3 extension that runs on X/Twitter and provides:

- **Visual Overlay** - Badge indicators next to troll usernames
- **Tweet Flagging** - Flag suspicious tweets directly from the timeline
- **User Classification** - Mark users as trolls with reasons
- **Popup Dashboard** - Statistics, troll list, and settings
- **Offline Support** - Queue operations when backend is unavailable

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Chrome Extension                          │
├─────────────────────────────────────────────────────────────┤
│  Content Scripts         │  Service Worker (Background)     │
│  (runs on X/Twitter)     │  - API communication             │
│  - DOM parsing           │  - Message routing               │
│  - Badge injection       │  - Cache management              │
│  - Tooltip display       │  - Offline queue                 │
│  - Flag button           │                                   │
├─────────────────────────────────────────────────────────────┤
│  Popup UI (React)        │  Shared                          │
│  - Dashboard             │  - API client                    │
│  - Troll list            │  - Type definitions              │
│  - Add troll form        │  - i18n                          │
│  - Settings              │                                   │
└─────────────────────────────────────────────────────────────┘
```

## Directory Structure

```
extension/
├── src/
│   ├── background/         # Service worker
│   │   └── index.ts        # Background script entry
│   ├── content/            # Content scripts
│   │   ├── index.ts        # Content script entry
│   │   ├── selectors.ts    # DOM selectors
│   │   ├── badge.ts        # Badge component
│   │   ├── tooltip.ts      # Tooltip component
│   │   ├── flag-button.ts  # Flag button
│   │   ├── classification-dialog.ts
│   │   └── styles.css      # Injected styles
│   ├── popup/              # Popup UI
│   │   ├── index.html
│   │   ├── index.tsx
│   │   ├── App.tsx
│   │   └── styles.css
│   ├── shared/             # Shared utilities
│   │   ├── api.ts          # Backend API client
│   │   └── types.ts        # TypeScript types
│   └── locales/            # i18n translations
├── public/                 # Static assets
│   ├── icons/
│   └── _locales/           # Chrome i18n
├── dist/                   # Built extension
├── manifest.json           # Extension manifest
├── vite.config.ts
├── tsconfig.json
├── tailwind.config.js
└── package.json
```

## Setup

### Prerequisites

- Node.js 18+
- npm or yarn
- Chrome browser

### Installation

```bash
# Navigate to extension directory
cd extension

# Install dependencies
npm install
```

### Building

```bash
# Development build (with watch)
npm run dev

# Production build
npm run build
```

### Loading in Chrome

1. Open Chrome and navigate to `chrome://extensions`
2. Enable **Developer mode** (toggle in top-right)
3. Click **Load unpacked**
4. Select the `extension/dist` folder
5. The extension icon should appear in the toolbar

## Components

### Content Script (`src/content/`)

Runs on X/Twitter pages. Responsible for:

| File | Purpose |
|------|---------|
| `index.ts` | Entry point, MutationObserver setup |
| `selectors.ts` | CSS selectors for DOM elements |
| `badge.ts` | Creates and injects troll badges |
| `tooltip.ts` | Tooltip with user details |
| `flag-button.ts` | Flag button on tweets |
| `classification-dialog.ts` | Modal for classifying users |
| `styles.css` | Styles injected into page |

### Background Service Worker (`src/background/`)

Handles communication between content scripts, popup, and backend API.

Features:
- Message routing between components
- In-memory score cache (1 hour TTL)
- Offline queue with chrome.storage
- Periodic connectivity checks
- Alarm-based queue processing

### Popup (`src/popup/`)

React-based popup UI with tabs:

| Tab | Purpose |
|-----|---------|
| Dashboard | Stats, quick actions |
| Trolls | List of classified trolls |
| Add | Manual troll classification form |
| Settings | Extension configuration |

### Shared (`src/shared/`)

| File | Purpose |
|------|---------|
| `api.ts` | API client with retry logic, offline queue |
| `types.ts` | TypeScript interfaces for data |

## Manifest Permissions

```json
{
  "permissions": [
    "storage",    // For settings and offline queue
    "activeTab",  // For accessing current tab
    "alarms"      // For periodic tasks
  ],
  "host_permissions": [
    "https://twitter.com/*",
    "https://x.com/*",
    "http://localhost:8000/*"
  ]
}
```

## Development

### Scripts

```bash
npm run dev        # Development build with watch
npm run build      # Production build
npm run lint       # ESLint
npm run type-check # TypeScript check
```

### After Changes

1. Rebuild: `npm run build`
2. In Chrome: click refresh button on extension card
3. Reload X/Twitter page

## Internationalization

Supports English and Polish. Translations in:
- `src/locales/en/translation.json`
- `src/locales/pl/translation.json`
- `public/_locales/en/messages.json`
- `public/_locales/pl/messages.json`

## Related Documentation

- [System Overview](../docs/architecture/system-overview.md)
- [ADR-003: DOM Scraping](../docs/decisions/ADR-003-data-source-dom-scraping.md)
- [FR-004: Overlay](../docs/requirements/FR-004-overlay.md)
- [FR-001: Tweet Selection](../docs/requirements/FR-001-tweet-selection.md)
