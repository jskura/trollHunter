/**
 * Classification dialog for marking users as trolls.
 */

const DIALOG_ID = 'trollhunter-classification-dialog';
const OVERLAY_ID = 'trollhunter-dialog-overlay';

export interface ClassificationData {
  username: string;
  tweetId?: string;
  reason: string;
  evidence: string[];
  confidence: number;
}

// Callback for when classification is submitted
let onSubmitCallback: ((data: ClassificationData) => void) | null = null;

/**
 * Set callback for classification submission.
 */
export function setClassificationCallback(
  callback: (data: ClassificationData) => void
): void {
  onSubmitCallback = callback;
}

/**
 * Predefined reasons for classification.
 */
const REASON_OPTIONS = [
  { value: 'pro_russian', label: 'Prorosyjska propaganda' },
  { value: 'disinformation', label: 'Dezinformacja' },
  { value: 'harassment', label: 'Neka\u0144skie zachowanie' },
  { value: 'bot_behavior', label: 'Zachowanie bota' },
  { value: 'coordinated', label: 'Skoordynowana akcja' },
  { value: 'other', label: 'Inny pow\u00f3d' },
];

/**
 * Evidence types.
 */
const EVIDENCE_OPTIONS = [
  { value: 'retweets_trolls', label: 'Cz\u0119sto retweetuje trolli' },
  { value: 'narrative_push', label: 'Promuje fa\u0142szywe narracje' },
  { value: 'new_account', label: 'Nowe konto, du\u017ca aktywno\u015b\u0107' },
  { value: 'no_personal', label: 'Brak tre\u015bci osobistych' },
  { value: 'copy_paste', label: 'Kopiowane tre\u015bci' },
  { value: 'timing', label: 'Podejrzane godziny aktywno\u015bci' },
];

/**
 * Create dialog HTML.
 */
function createDialogContent(username: string, tweetId?: string): string {
  return `
    <div class="th-dialog-header">
      <h2 class="th-dialog-title">Oznacz jako trolla</h2>
      <button class="th-dialog-close" aria-label="Zamknij">&times;</button>
    </div>

    <div class="th-dialog-body">
      <div class="th-dialog-user">
        <span class="th-dialog-label">U\u017cytkownik:</span>
        <span class="th-dialog-username">@${username}</span>
      </div>

      ${tweetId ? `
      <div class="th-dialog-tweet-ref">
        <span class="th-dialog-label">Tweet:</span>
        <span class="th-dialog-tweet-id">#${tweetId}</span>
      </div>
      ` : ''}

      <div class="th-dialog-section">
        <label class="th-dialog-label">Pow\u00f3d klasyfikacji:</label>
        <select id="th-reason-select" class="th-dialog-select">
          <option value="">Wybierz pow\u00f3d...</option>
          ${REASON_OPTIONS.map(opt =>
            `<option value="${opt.value}">${opt.label}</option>`
          ).join('')}
        </select>
      </div>

      <div class="th-dialog-section">
        <label class="th-dialog-label">Dowody (wybierz pasuj\u0105ce):</label>
        <div class="th-dialog-checkboxes">
          ${EVIDENCE_OPTIONS.map(opt => `
            <label class="th-dialog-checkbox">
              <input type="checkbox" value="${opt.value}">
              <span>${opt.label}</span>
            </label>
          `).join('')}
        </div>
      </div>

      <div class="th-dialog-section">
        <label class="th-dialog-label">Notatka (opcjonalnie):</label>
        <textarea
          id="th-notes-input"
          class="th-dialog-textarea"
          placeholder="Dodatkowe informacje..."
          rows="3"
        ></textarea>
      </div>

      <div class="th-dialog-section">
        <label class="th-dialog-label">Poziom pewno\u015bci:</label>
        <div class="th-dialog-confidence">
          <input
            type="range"
            id="th-confidence-slider"
            min="0.5"
            max="1"
            step="0.1"
            value="0.8"
          >
          <span id="th-confidence-value">80%</span>
        </div>
      </div>
    </div>

    <div class="th-dialog-footer">
      <button class="th-dialog-btn th-dialog-btn-cancel">Anuluj</button>
      <button class="th-dialog-btn th-dialog-btn-submit">Oznacz jako trolla</button>
    </div>
  `;
}

/**
 * Inject dialog styles.
 */
function injectDialogStyles(): void {
  const styleId = 'trollhunter-dialog-styles';
  if (document.getElementById(styleId)) return;

  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = `
    #${OVERLAY_ID} {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.6);
      z-index: 999998;
      display: flex;
      align-items: center;
      justify-content: center;
      animation: th-fade-in 0.2s ease;
    }

    @keyframes th-fade-in {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    #${DIALOG_ID} {
      background: #15202b;
      border-radius: 16px;
      width: 90%;
      max-width: 480px;
      max-height: 90vh;
      overflow-y: auto;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #e7e9ea;
      animation: th-slide-up 0.2s ease;
    }

    @keyframes th-slide-up {
      from { transform: translateY(20px); opacity: 0; }
      to { transform: translateY(0); opacity: 1; }
    }

    .th-dialog-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 16px 20px;
      border-bottom: 1px solid #38444d;
    }

    .th-dialog-title {
      margin: 0;
      font-size: 18px;
      font-weight: 700;
    }

    .th-dialog-close {
      background: none;
      border: none;
      font-size: 24px;
      color: #71767b;
      cursor: pointer;
      padding: 4px;
      line-height: 1;
    }

    .th-dialog-close:hover {
      color: #e7e9ea;
    }

    .th-dialog-body {
      padding: 20px;
    }

    .th-dialog-user,
    .th-dialog-tweet-ref {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 16px;
      padding: 12px;
      background: #1e2732;
      border-radius: 8px;
    }

    .th-dialog-username {
      font-weight: 600;
      color: #1d9bf0;
    }

    .th-dialog-tweet-id {
      font-family: monospace;
      color: #71767b;
    }

    .th-dialog-section {
      margin-bottom: 16px;
    }

    .th-dialog-label {
      display: block;
      font-size: 14px;
      font-weight: 500;
      color: #71767b;
      margin-bottom: 8px;
    }

    .th-dialog-select {
      width: 100%;
      padding: 12px;
      background: #1e2732;
      border: 1px solid #38444d;
      border-radius: 8px;
      color: #e7e9ea;
      font-size: 14px;
      cursor: pointer;
    }

    .th-dialog-select:focus {
      outline: none;
      border-color: #1d9bf0;
    }

    .th-dialog-checkboxes {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
    }

    .th-dialog-checkbox {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      background: #1e2732;
      border-radius: 8px;
      cursor: pointer;
      font-size: 13px;
      transition: background 0.2s;
    }

    .th-dialog-checkbox:hover {
      background: #273340;
    }

    .th-dialog-checkbox input {
      accent-color: #1d9bf0;
    }

    .th-dialog-textarea {
      width: 100%;
      padding: 12px;
      background: #1e2732;
      border: 1px solid #38444d;
      border-radius: 8px;
      color: #e7e9ea;
      font-size: 14px;
      resize: vertical;
      font-family: inherit;
    }

    .th-dialog-textarea:focus {
      outline: none;
      border-color: #1d9bf0;
    }

    .th-dialog-confidence {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .th-dialog-confidence input[type="range"] {
      flex: 1;
      height: 6px;
      -webkit-appearance: none;
      background: #38444d;
      border-radius: 3px;
    }

    .th-dialog-confidence input[type="range"]::-webkit-slider-thumb {
      -webkit-appearance: none;
      width: 18px;
      height: 18px;
      background: #1d9bf0;
      border-radius: 50%;
      cursor: pointer;
    }

    #th-confidence-value {
      font-weight: 600;
      color: #1d9bf0;
      min-width: 40px;
    }

    .th-dialog-footer {
      display: flex;
      justify-content: flex-end;
      gap: 12px;
      padding: 16px 20px;
      border-top: 1px solid #38444d;
    }

    .th-dialog-btn {
      padding: 10px 20px;
      border: none;
      border-radius: 9999px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.2s;
    }

    .th-dialog-btn-cancel {
      background: transparent;
      color: #e7e9ea;
      border: 1px solid #536471;
    }

    .th-dialog-btn-cancel:hover {
      background: rgba(255, 255, 255, 0.1);
    }

    .th-dialog-btn-submit {
      background: #f91880;
      color: white;
    }

    .th-dialog-btn-submit:hover {
      background: #e0167a;
    }

    .th-dialog-btn-submit:disabled {
      background: #536471;
      cursor: not-allowed;
    }
  `;

  document.head.appendChild(style);
}

/**
 * Show classification dialog.
 */
export function showClassificationDialog(username: string, tweetId?: string): void {
  // Remove existing dialog
  hideClassificationDialog();

  // Inject styles
  injectDialogStyles();

  // Create overlay
  const overlay = document.createElement('div');
  overlay.id = OVERLAY_ID;

  // Create dialog
  const dialog = document.createElement('div');
  dialog.id = DIALOG_ID;
  dialog.innerHTML = createDialogContent(username, tweetId);

  overlay.appendChild(dialog);
  document.body.appendChild(overlay);

  // Prevent body scroll
  document.body.style.overflow = 'hidden';

  // Set up event handlers
  setupDialogHandlers(dialog, overlay, username, tweetId);
}

/**
 * Set up dialog event handlers.
 */
function setupDialogHandlers(
  dialog: HTMLElement,
  overlay: HTMLElement,
  username: string,
  tweetId?: string
): void {
  // Close button
  const closeBtn = dialog.querySelector('.th-dialog-close');
  closeBtn?.addEventListener('click', hideClassificationDialog);

  // Cancel button
  const cancelBtn = dialog.querySelector('.th-dialog-btn-cancel');
  cancelBtn?.addEventListener('click', hideClassificationDialog);

  // Click outside to close
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      hideClassificationDialog();
    }
  });

  // Escape key to close
  const handleEscape = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      hideClassificationDialog();
      document.removeEventListener('keydown', handleEscape);
    }
  };
  document.addEventListener('keydown', handleEscape);

  // Confidence slider
  const slider = dialog.querySelector('#th-confidence-slider') as HTMLInputElement;
  const valueDisplay = dialog.querySelector('#th-confidence-value');
  slider?.addEventListener('input', () => {
    if (valueDisplay) {
      valueDisplay.textContent = `${Math.round(parseFloat(slider.value) * 100)}%`;
    }
  });

  // Submit button
  const submitBtn = dialog.querySelector('.th-dialog-btn-submit');
  const reasonSelect = dialog.querySelector('#th-reason-select') as HTMLSelectElement;

  // Enable/disable submit based on reason selection
  reasonSelect?.addEventListener('change', () => {
    if (submitBtn) {
      (submitBtn as HTMLButtonElement).disabled = !reasonSelect.value;
    }
  });

  // Initial state
  if (submitBtn) {
    (submitBtn as HTMLButtonElement).disabled = true;
  }

  // Submit handler
  submitBtn?.addEventListener('click', () => {
    // Collect data
    const reason = reasonSelect?.value || '';
    const notes = (dialog.querySelector('#th-notes-input') as HTMLTextAreaElement)?.value || '';
    const confidence = parseFloat(slider?.value || '0.8');

    const evidence: string[] = [];
    dialog.querySelectorAll('.th-dialog-checkbox input:checked').forEach((checkbox) => {
      evidence.push((checkbox as HTMLInputElement).value);
    });

    // Add notes as evidence if provided
    if (notes) {
      evidence.push(`notes: ${notes}`);
    }

    // Find reason label
    const reasonLabel = REASON_OPTIONS.find(opt => opt.value === reason)?.label || reason;

    // Call callback
    if (onSubmitCallback) {
      onSubmitCallback({
        username,
        tweetId,
        reason: reasonLabel,
        evidence,
        confidence,
      });
    }

    // Close dialog
    hideClassificationDialog();
  });
}

/**
 * Hide classification dialog.
 */
export function hideClassificationDialog(): void {
  const overlay = document.getElementById(OVERLAY_ID);
  if (overlay) {
    overlay.remove();
  }

  // Restore body scroll
  document.body.style.overflow = '';
}

/**
 * Check if dialog is currently visible.
 */
export function isDialogVisible(): boolean {
  return document.getElementById(DIALOG_ID) !== null;
}
