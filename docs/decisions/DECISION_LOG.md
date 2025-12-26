# TrollHunter - Decision Log

> **Purpose**: Track decisions made during development sessions
> **Format**: Chronological log of decisions with context

---

## Session: 2024-12-25 - Windows Migration & Documentation

**Participants**: User, Claude

### Decisions Made

#### 1. WSL to Windows Terminal Migration

**Context**: User switched from WSL development to Windows Terminal.

**Decision**:
- Backend can run in either WSL or Windows (chose WSL for this session)
- Neo4j Desktop runs on Windows
- Connection requires `bolt://` protocol (not `neo4j://`) for single instance
- Extension loads directly in Chrome from Windows path

**Impact**: Updated `.env` to use `bolt://127.0.0.1:7687`

---

#### 2. Extension Build Fixes

**Context**: Extension failed to load in Chrome with multiple errors.

**Decisions**:
- Added missing `src/content/styles.css` to dist folder
- Added `alarms` permission to manifest.json (required for `chrome.alarms` API)

**Impact**: Extension now loads successfully in Chrome.

**Related**: Consider adding build script to copy CSS automatically.

---

#### 3. Documentation Standards Enhancement

**Context**: User requested more rigorous documentation of decisions.

**Decision**:
- Updated CLAUDE.md with detailed documentation requirements
- ADRs required for every significant decision
- Session decisions logged in this file
- TDD required before implementing features

**Impact**:
- Created this DECISION_LOG.md
- Will create TDD-001 for next feature
- All future features require ADR + TDD

**Related ADR**: N/A (meta-decision about process)

---

#### 4. Context Detection Feature Proposal

**Context**: User observed popup is static and requires manual username entry.

**Proposal**:
- Popup should detect current profile being viewed
- Popup should detect username under cursor
- One-click classification without typing

**Decision**: Proceed with TDD-001 to design this feature.

**Related ADR**: ADR-006 (to be created)

---

## Session: 2024-12-25 - UX Improvements (One-Click Classification)

**Participants**: User, Claude

### Decisions Made

#### 5. One-Click "Mark as Troll" Button

**Context**: User found it inconvenient to fill out a form every time they want to mark someone as a troll. The workflow was: click popup → see username → click "Mark as Troll" → redirected to form → fill form → submit.

**Options Considered**:
1. Keep form for detailed classification
2. Direct API call with default values
3. Both options (quick mark + detailed form)

**Decision**: Implement direct API call from popup's CurrentContext component. Form remains available for detailed classification from content script tooltips.

**Rationale**:
- Most users want quick action, not detailed input
- Default values sufficient: confidence=1.0, reason="Marked as troll from context menu"
- Detailed form still accessible via tooltip for edge cases

**Impact**:
- Modified `CurrentContext.tsx` to call `api.classifyUser()` directly
- Shows success state after marking
- Button disabled if user already marked as "confirmed"

**Related**: TDD-001 Context Detection

---

#### 6. REFRESH_BADGES Message Handler

**Context**: After marking user as troll in popup, badges on page don't update until refresh.

**Decision**: Add `REFRESH_BADGES` message type that content script handles to:
1. Clear username from local cache
2. Re-process username elements to show new badge

**Impact**:
- Added handler in `content/index.ts`
- Popup sends message after successful classification
- Badges appear immediately without page refresh

---

#### 7. API Payload Fix (user_data validation)

**Context**: Backend returned 422 Unprocessable Entity when sending `user_data: {}`.

**Technical Details**:
- Pydantic model expects `user_data: UserData | None`
- Empty object `{}` fails validation (missing required fields)
- Null/None is acceptable

**Decision**: Send `user_data: null` instead of `user_data: {}` in API calls.

**Impact**: Fixed 422 error, classification now works correctly.

---

## Template for Future Sessions

```markdown
## Session: YYYY-MM-DD - Title

**Participants**: Names

### Decisions Made

#### N. Decision Title

**Context**: Why this decision was needed

**Options Considered**:
1. Option A - pros/cons
2. Option B - pros/cons

**Decision**: What was decided

**Rationale**: Why this option was chosen

**Impact**: What changes as a result

**Related ADR**: ADR-XXX (if applicable)
```

---

## Session: 2025-12-26 - Testing and Polish

**Participants**: User, Claude

### Decisions Made

#### 8. Testing Strategy Implementation

**Context**: Project had no tests. Phases 3-6 were marked as TODO in TODO.md but were actually already implemented.

**Decision**: Implement layered testing strategy with pytest for backend and Jest for extension.

**Impact**:
- Created `backend/tests/` with conftest.py and 5 test files
- Added pytest and pytest-asyncio to requirements.txt
- Created ADR-007 for testing strategy

**Related ADR**: ADR-007

---

#### 9. Like Interaction Capture

**Context**: Backend supported like interactions but extension wasn't capturing them.

**Decision**: Add click event listeners on tweet containers to detect like button clicks.

**Implementation**:
- Track current user from profile link
- Capture like clicks via event delegation
- Add interactions to buffer for batch sending

**Impact**: Modified `extension/src/content/index.ts` to track likes.

---

#### 10. Export UI Implementation

**Context**: Export button in popup was non-functional (empty onClick).

**Decision**: Implement full export modal with format selection and filters.

**Features**:
- JSON/CSV format selection
- Minimum score filter
- Status filter (all/confirmed/suspected)
- Direct file download via Blob API

**Impact**: Modified `extension/src/popup/App.tsx` with export modal.

---

#### 11. Structured Logging

**Context**: Backend used print() statements instead of proper logging.

**Decision**: Implement Python logging module with JSON formatter for production.

**Implementation**:
- Created `backend/src/logging_config.py`
- ColoredFormatter for development
- JsonFormatter for production
- Replaced print() with logger calls

**Impact**: Better debugging and production monitoring capabilities.

---

#### 12. Error Handling Polish

**Context**: Extension showed generic error messages like "API error: 500".

**Decision**: Create error mapping utility with user-friendly messages and suggestions.

**Implementation**:
- Created `extension/src/shared/errors.ts`
- Created `extension/src/popup/Toast.tsx` for notifications
- Error categorization (connection, database, validation, etc.)

**Impact**: Better user experience when errors occur.

---

#### 13. TODO.md Update

**Context**: TODO.md incorrectly marked Phases 3-6 as "TODO" when they were actually implemented.

**Decision**: Completely rewrite TODO.md to accurately reflect project state.

**Impact**:
- Phases 1-6 marked as DONE
- Added Phase 7 (Testing and Quality) as IN PROGRESS
- Added Phase 8 (Future Improvements) as TODO

---

## Decision Index

| Date | Decision | Category | ADR |
|------|----------|----------|-----|
| 2024-12-25 | WSL to Windows migration | Infrastructure | - |
| 2024-12-25 | Extension build fixes | Build | - |
| 2024-12-25 | Documentation standards | Process | - |
| 2024-12-25 | Context detection feature | Feature | ADR-006 |
| 2024-12-25 | One-click Mark as Troll | UX | - |
| 2024-12-25 | REFRESH_BADGES message | Feature | - |
| 2024-12-25 | API payload fix (user_data) | Bugfix | - |
| 2025-12-26 | Testing strategy | Quality | ADR-007 |
| 2025-12-26 | Like interaction capture | Feature | - |
| 2025-12-26 | Export UI implementation | Feature | - |
| 2025-12-26 | Structured logging | Observability | - |
| 2025-12-26 | Error handling polish | UX | - |
| 2025-12-26 | TODO.md update | Documentation | - |
