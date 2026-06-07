# UI/UX Plan For Next Session

## Context

Current interface is clean and readable, but visually it feels more like a form with cards than a dense desktop trading workspace. The main issues confirmed by the screenshot are:

- the top header feels too much like a hero section;
- risk indicators do not dominate the screen enough;
- the calculation area has too much empty space before results appear;
- journal and positions will not scale well as full cards;
- validation and disabled states need clearer inline explanations.

## Work Plan

### 1. Compact Top Header

- Reduce the large `h1` treatment and remove the landing-page feeling.
- Convert the header into a compact dashboard bar.
- Show key values in one scanning row:
  - deposit;
  - risk per trade;
  - open risk;
  - realized PnL.
- Make open risk the primary risk-control signal, not just a regular summary card.

### 2. Improve Risk Sidebar

- Keep risk settings compact.
- Add an indicator for `open risk / risk limit`.
- Use threshold colors:
  - normal;
  - close to limit;
  - limit exceeded.
- Make open positions in the sidebar more compact:
  - ticker;
  - direction;
  - remaining quantity;
  - risk;
  - PnL;
  - close action.

### 3. Redesign Position Calculation Result

- Reduce the default empty result block height.
- When calculation is available, emphasize the main outputs:
  - quantity;
  - actual risk;
  - margin.
- Keep secondary metrics visually quieter:
  - stop length;
  - stop percent;
  - futures step parameters.
- Add inline validation messages near the related fields:
  - ticker not selected;
  - invalid stop side for long/short;
  - missing entry price;
  - MOEX price unavailable.
- Explain why `Save position` is disabled instead of only disabling the button.

### 4. Improve Ticker Picker

- Visually separate recent tickers from the ticker input.
- Add keyboard support:
  - arrow navigation through suggestions;
  - `Enter` to select;
  - `Esc` to close suggestions.
- Improve the refresh button:
  - replace the plain `↻` symbol with a clearer icon or polished button state;
  - show a loading state while tickers are refreshing.

### 5. Convert Journal To Dense List Or Table

- Replace large journal cards with a dense table/list layout.
- Suggested columns:
  - date;
  - ticker;
  - direction;
  - entry;
  - stop;
  - risk;
  - remaining quantity;
  - PnL;
  - status;
  - actions.
- Show close events in an expandable row or detail panel.
- Keep card-like details only for expanded trade view.

### 6. Improve Close Position Modal

- Add quick quantity buttons:
  - `25%`;
  - `50%`;
  - `100%`.
- Show a live PnL preview before saving.
- Show remaining quantity after the planned close.
- Keep validation inline inside the modal.

### 7. Replace Native Delete Confirmation

- Replace `window.confirm` with an app-styled confirmation dialog.
- Show clear context:
  - ticker;
  - trade date;
  - what will be deleted.
- Make delete destructive and visually distinct.
- Consider an undo toast after deletion:
  - `Trade deleted - Undo`.

### 8. Visual System Polish

- Add `font-variant-numeric: tabular-nums` for money and numeric metrics.
- Reduce heavy shadows so cards feel less floating.
- Align Electron `backgroundColor` with CSS `body` background.
- Use status chips for:
  - open;
  - closed;
  - profit;
  - loss.
- Keep the UI quiet, dense, and operational rather than decorative.

## Recommended Implementation Order

1. Compact header with risk indicators.
2. Redesigned calculation result and disabled-state explanation.
3. Compact open positions sidebar.
4. Dense journal layout.
5. Inline validation.
6. Improved close-position modal.
7. Custom delete confirmation.
8. Visual polish pass.

## Target UX

The application should feel like a professional desktop risk terminal: fast to scan, compact, predictable, and focused on preventing risk mistakes before they happen.
