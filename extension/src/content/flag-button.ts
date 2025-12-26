/**
 * Flag button component for marking tweets/users as trolls.
 */

import { parseTweet } from './tweet-parser';
import { parseUserFromTweet } from './user-parser';

const FLAG_BUTTON_CLASS = 'trollhunter-flag-btn';

// Callback for when flag button is clicked
let onFlagCallback: ((username: string, tweetId: string | null) => void) | null = null;

/**
 * Set callback for flag button clicks.
 */
export function setFlagCallback(
  callback: (username: string, tweetId: string | null) => void
): void {
  onFlagCallback = callback;
}

/**
 * Create flag button element.
 */
function createFlagButton(username: string, tweetId: string | null): HTMLElement {
  const button = document.createElement('button');
  button.className = FLAG_BUTTON_CLASS;
  button.setAttribute('data-username', username);
  if (tweetId) {
    button.setAttribute('data-tweet-id', tweetId);
  }
  button.title = `Oznacz @${username} jako trolla`;

  // Button content
  button.innerHTML = `
    <span class="th-flag-icon">&#9873;</span>
    <span class="th-flag-text">Flag</span>
  `;

  // Apply styles
  button.style.cssText = `
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 8px;
    margin-left: 8px;
    background: transparent;
    border: 1px solid #536471;
    border-radius: 9999px;
    color: #71767b;
    font-size: 13px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    cursor: pointer;
    transition: all 0.2s;
  `;

  // Hover styles
  button.addEventListener('mouseenter', () => {
    button.style.borderColor = '#f91880';
    button.style.color = '#f91880';
    button.style.background = 'rgba(249, 24, 128, 0.1)';
  });

  button.addEventListener('mouseleave', () => {
    button.style.borderColor = '#536471';
    button.style.color = '#71767b';
    button.style.background = 'transparent';
  });

  // Click handler
  button.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (onFlagCallback) {
      onFlagCallback(username, tweetId);
    }

    // Visual feedback
    button.innerHTML = `
      <span class="th-flag-icon" style="color: #f91880;">&#10003;</span>
      <span class="th-flag-text" style="color: #f91880;">Oznaczono</span>
    `;
    button.style.borderColor = '#f91880';
    button.style.pointerEvents = 'none';
  });

  return button;
}

/**
 * Inject flag button into tweet action bar.
 */
export function injectFlagButton(tweetElement: Element): void {
  // Check if already has flag button
  if (tweetElement.querySelector(`.${FLAG_BUTTON_CLASS}`)) {
    return;
  }

  // Parse tweet data
  const tweetData = parseTweet(tweetElement);
  const userData = parseUserFromTweet(tweetElement);

  if (!userData?.username) {
    return;
  }

  // Find action bar (where like, retweet, reply buttons are)
  const actionBar = tweetElement.querySelector('[role="group"]');
  if (!actionBar) {
    return;
  }

  // Create and inject flag button
  const button = createFlagButton(
    userData.username,
    tweetData?.tweet_id || null
  );

  // Style the button container
  const buttonContainer = document.createElement('div');
  buttonContainer.style.cssText = `
    display: flex;
    align-items: center;
    margin-left: auto;
  `;
  buttonContainer.appendChild(button);

  actionBar.appendChild(buttonContainer);
}

/**
 * Remove flag button from tweet.
 */
export function removeFlagButton(tweetElement: Element): void {
  const button = tweetElement.querySelector(`.${FLAG_BUTTON_CLASS}`);
  if (button) {
    button.parentElement?.remove();
  }
}

/**
 * Inject styles for flag button.
 */
export function injectFlagButtonStyles(): void {
  const styleId = 'trollhunter-flag-button-styles';
  if (document.getElementById(styleId)) return;

  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = `
    .${FLAG_BUTTON_CLASS} .th-flag-icon {
      font-size: 14px;
    }

    .${FLAG_BUTTON_CLASS}:focus {
      outline: none;
      box-shadow: 0 0 0 2px rgba(249, 24, 128, 0.4);
    }

    .${FLAG_BUTTON_CLASS}:active {
      transform: scale(0.95);
    }

    /* Hide text on small screens */
    @media (max-width: 500px) {
      .${FLAG_BUTTON_CLASS} .th-flag-text {
        display: none;
      }
    }
  `;

  document.head.appendChild(style);
}

/**
 * Process all tweets and inject flag buttons.
 */
export function processAllTweets(): void {
  const tweets = document.querySelectorAll('[data-testid="tweet"]');
  for (const tweet of tweets) {
    injectFlagButton(tweet);
  }
}
