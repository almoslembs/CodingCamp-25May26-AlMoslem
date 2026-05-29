# Design Document: Expense & Budget Visualizer

## Overview

The Expense & Budget Visualizer is a fully client-side, single-page web application built with plain HTML, CSS, and Vanilla JavaScript. It lets users log spending transactions, view a running total balance, browse a scrollable transaction history, and understand their spending distribution through a live pie chart. All data is persisted in the browser's `localStorage`. No build step, server, or framework is required — the app runs by opening `index.html` directly.

### Key Design Goals

- **Zero dependencies at runtime** beyond Chart.js (loaded via CDN with a local fallback).
- **Single-file-per-type** architecture: one HTML file, one CSS file, one JS file.
- **Immediate reactivity**: every mutation (add/delete transaction, add category, toggle theme, change sort) updates all affected UI regions synchronously within 300 ms.
- **Resilient persistence**: all `localStorage` reads and writes are wrapped in try/catch; failures degrade gracefully without breaking the UI.
- **Accessible and responsive**: works from 320 px to 1920 px, touch targets ≥ 44 × 44 CSS px on mobile, base font ≥ 16 px.

---

## Architecture

The app follows a **unidirectional data-flow** pattern without a framework:

```
User Interaction
      │
      ▼
 Event Handler  (in app.js)
      │
      ▼
 State Mutation  (in-memory state object)
      │
      ├──► localStorage Write  (StorageService)
      │
      └──► render()  (re-renders all affected UI regions)
```

There is a single source of truth: the **in-memory `state` object**. The DOM is always derived from `state`; it is never read back to infer application state.

### Module Boundaries (within `js/app.js`)

`app.js` is organised into clearly separated logical sections using IIFE-style module objects or plain function groups:

| Module | Responsibility |
|---|---|
| `StorageService` | All `localStorage` reads, writes, and error handling |
| `Validator` | Pure validation functions for transactions and categories |
| `CategoryManager` | Default + custom category list management |
| `TransactionManager` | Add, delete, sort, and filter transactions |
| `BalanceRenderer` | Compute and render the total balance display |
| `ListRenderer` | Render the transaction list DOM |
| `ChartManager` | Create, update, and destroy the Chart.js pie chart |
| `ThemeManager` | Read, apply, and persist the dark/light theme |
| `SortManager` | Track active sort state and apply sort to transaction array |
| `FormController` | Handle form submission, reset, and inline error display |
| `App` | Bootstrap: reads storage, wires event listeners, calls initial render |


---

## File / Folder Structure

```
project-root/
├── index.html          # Single HTML entry point; all markup lives here
├── css/
│   └── style.css       # All styles; uses CSS custom properties for theming
├── js/
│   └── app.js          # All application logic
└── vendor/
    └── chart.umd.min.js  # Local fallback copy of Chart.js 4.5.0
```

`index.html` loads Chart.js from the CDN first, then falls back to the local copy:

```html
<script
  src="https://cdn.jsdelivr.net/npm/chart.js@4.5.0/dist/chart.umd.min.js"
  onerror="this.onerror=null;this.src='vendor/chart.umd.min.js'">
</script>
<script src="js/app.js" defer></script>
```

The `defer` attribute on `app.js` ensures the DOM is fully parsed before the script runs, removing the need for a `DOMContentLoaded` wrapper.

---

## Components and Interfaces

### HTML Structure (`index.html`)

```
<body data-theme="light">          ← theme attribute target
  <header>
    <h1>Expense & Budget Visualizer</h1>
    <button id="theme-toggle">🌙</button>
  </header>

  <main>
    <!-- Row 1: Balance -->
    <section id="balance-card">
      <h2>TOTAL BALANCE</h2>
      <p id="balance-display">$0.00</p>
    </section>

    <!-- Row 2: Add Transaction Form -->
    <section id="form-card">
      <h2>Add Transaction</h2>
      <form id="transaction-form">
        <input id="item-name" type="text" maxlength="100" />
        <span id="error-name" class="error" aria-live="polite"></span>

        <input id="item-amount" type="number" step="0.01" />
        <span id="error-amount" class="error" aria-live="polite"></span>

        <select id="item-category"></select>
        <span id="error-category" class="error" aria-live="polite"></span>

        <!-- Custom category sub-form -->
        <details id="custom-category-panel">
          <summary>Add custom category</summary>
          <input id="new-category-name" type="text" maxlength="50" />
          <button type="button" id="save-category-btn">Save Category</button>
          <span id="error-custom-category" class="error" aria-live="polite"></span>
        </details>

        <button type="submit" id="add-transaction-btn">Add Transaction</button>
      </form>
    </section>

    <!-- Row 3: Transactions + Chart side by side -->
    <div id="bottom-row">
      <section id="transactions-card">
        <h2>Transactions</h2>
        <div id="sort-controls">
          <label>Sort by:
            <select id="sort-select">
              <option value="default">Default (insertion order)</option>
              <option value="amount-asc">Amount ↑</option>
              <option value="amount-desc">Amount ↓</option>
              <option value="category-az">Category A–Z</option>
              <option value="category-za">Category Z–A</option>
            </select>
          </label>
        </div>
        <ul id="transaction-list"></ul>
        <p id="empty-placeholder" hidden>No transactions recorded yet.</p>
      </section>

      <section id="chart-card">
        <h2>Spending by Category</h2>
        <canvas id="spending-chart"></canvas>
        <p id="chart-placeholder" hidden>No data to display.</p>
      </section>
    </div>
  </main>

  <!-- Non-blocking notification banner -->
  <div id="notification-banner" role="alert" aria-live="assertive" hidden></div>
</body>
```

### UI Component Descriptions

**Balance Card** — always visible at the top. `#balance-display` is updated by `BalanceRenderer.render()` after every state mutation.

**Form Card** — contains the transaction form and the collapsible custom-category sub-form (`<details>`/`<summary>`). Inline error spans use `aria-live="polite"` so screen readers announce validation failures.

**Transactions Card** — contains the sort dropdown and the `<ul>` list. Each `<li>` is generated by `ListRenderer` and contains: item name (truncated), formatted amount, category badge, and a Delete button.

**Chart Card** — contains a `<canvas>` element managed by Chart.js. When no transactions exist, the canvas is hidden and `#chart-placeholder` is shown.

**Notification Banner** — a fixed/sticky banner at the bottom of the viewport used for non-blocking storage error messages. It auto-dismisses after 5 seconds.


---

## Data Models

### Transaction Object

```js
{
  id:        string,   // crypto.randomUUID() — unique identifier
  name:      string,   // 1–100 characters, stored as-is
  amount:    number,   // float, 0.01–999999999.99 inclusive
  category:  string,   // must match a name in the current category list
  createdAt: number    // Date.now() — used to preserve insertion order
}
```

### Category Object

```js
{
  name:    string,   // 1–50 characters, unique (case-insensitive)
  isDefault: boolean // true for Food, Transport, Fun; false for user-defined
}
```

### App State Object (in-memory)

```js
const state = {
  transactions: [],    // Transaction[]  — master list, insertion order
  categories:   [],    // Category[]     — defaults first, then custom
  sortKey:      'default',  // 'default' | 'amount-asc' | 'amount-desc' | 'category-az' | 'category-za'
  theme:        'light'     // 'light' | 'dark'
};
```

### localStorage Keys and Schema

| Key | Value type | Description |
|---|---|---|
| `ebv_transactions` | JSON string → `Transaction[]` | Full transaction array |
| `ebv_custom_categories` | JSON string → `string[]` | Custom category names only |
| `ebv_theme` | `'light'` \| `'dark'` | Active theme preference |

Default categories (Food, Transport, Fun) are never written to `localStorage`; they are hard-coded in `CategoryManager` and merged with custom categories on init.

### Amount Formatting

All monetary amounts are formatted using the browser's `Intl.NumberFormat` API:

```js
const fmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});
fmt.format(1234.5); // "$1,234.50"
```

This is instantiated once and reused throughout the app.

---

## Module Responsibilities within `app.js`

### `StorageService`

```js
StorageService = {
  read(key, fallback),   // try JSON.parse(localStorage.getItem(key)); on error return fallback
  write(key, value),     // try JSON.stringify + setItem; throws StorageError on failure
  isAvailable()          // test localStorage with a probe write; returns boolean
}
```

- `read` never throws; it returns `fallback` on any error.
- `write` throws a `StorageError` (custom Error subclass) so callers can catch and show the notification banner.
- `isAvailable` is called once at app init; if `false`, the app starts with an empty state and shows the persistent warning.

### `Validator`

Pure functions — no DOM access, no side effects:

```js
Validator = {
  validateTransaction({ name, amount, category }),
  // returns { valid: boolean, errors: { name?, amount?, category? } }

  validateCategory(name, existingCategories),
  // returns { valid: boolean, error?: string }
}
```

`validateTransaction` checks:
- `name`: non-empty after trim, ≤ 100 chars
- `amount`: parseable as float, 0.01 ≤ value ≤ 999999999.99
- `category`: non-empty string

`validateCategory` checks:
- non-empty after trim
- ≤ 50 chars
- not a case-insensitive duplicate of any existing category name
- total custom categories < 20

### `CategoryManager`

```js
CategoryManager = {
  DEFAULT_CATEGORIES: ['Food', 'Transport', 'Fun'],
  init(customNames),          // merges defaults + custom into state.categories
  addCustom(name),            // validates, updates state, persists, re-renders selector
  getAll(),                   // returns state.categories (Category[])
  getColorForCategory(name)   // returns a hex color string from the fixed palette
}
```

**Color palette** — 20 distinct colors defined as a constant array. `getColorForCategory` maps category index (position in `state.categories`) to palette index modulo palette length, ensuring uniqueness for up to 20 simultaneously rendered segments.

```js
const COLOR_PALETTE = [
  '#4CAF50', '#2196F3', '#FF9800', '#E91E63', '#9C27B0',
  '#00BCD4', '#FF5722', '#8BC34A', '#FFC107', '#3F51B5',
  '#009688', '#F44336', '#CDDC39', '#795548', '#607D8B',
  '#FF4081', '#00E676', '#40C4FF', '#FFAB40', '#EA80FC'
];
```

### `TransactionManager`

```js
TransactionManager = {
  add({ name, amount, category }),  // creates Transaction, pushes to state, persists, renders all
  delete(id),                        // removes from state by id, persists, renders all
  getSorted()                        // returns state.transactions sorted by state.sortKey
}
```

`getSorted` does not mutate `state.transactions`; it returns a new sorted array for rendering. Insertion order is preserved in `state.transactions` at all times; sorting is a view concern only.

### `BalanceRenderer`

```js
BalanceRenderer = {
  render()  // sums state.transactions[].amount, formats, sets #balance-display textContent
}
```

### `ListRenderer`

```js
ListRenderer = {
  render()  // clears #transaction-list, calls TransactionManager.getSorted(),
            // builds <li> elements, toggles #empty-placeholder visibility
}
```

Each `<li>` structure:

```html
<li data-id="<uuid>">
  <span class="tx-name">Item Name</span>       <!-- truncated at 50 chars -->
  <span class="tx-amount">$12.34</span>
  <span class="tx-category badge">Food</span>
  <button class="delete-btn" aria-label="Delete Item Name">Delete</button>
</li>
```

Name truncation: `name.length > 50 ? name.slice(0, 50) + '…' : name`

### `ChartManager`

```js
ChartManager = {
  init(),    // creates Chart.js instance on #spending-chart canvas
  update()   // recomputes category totals from state.transactions, calls chart.data update + chart.update()
}
```

Chart.js configuration:

```js
{
  type: 'pie',
  data: {
    labels: [],   // category names with non-zero spending
    datasets: [{
      data: [],   // amounts per category
      backgroundColor: []  // colors from CategoryManager.getColorForCategory
    }]
  },
  options: {
    plugins: {
      legend: { position: 'bottom' },
      tooltip: {
        callbacks: {
          label: (ctx) => `${ctx.label}: ${fmt.format(ctx.parsed)} (${pct}%)`
        }
      }
    },
    responsive: true,
    maintainAspectRatio: true
  }
}
```

When `state.transactions` is empty, `ChartManager.update()` hides the canvas and shows `#chart-placeholder`.

### `ThemeManager`

```js
ThemeManager = {
  init(),    // reads ebv_theme from storage or falls back to prefers-color-scheme
  apply(theme),  // sets document.body.dataset.theme = theme, updates toggle button icon
  toggle()   // flips current theme, calls apply(), persists to storage
}
```

### `SortManager`

```js
SortManager = {
  setSort(key),   // updates state.sortKey, updates #sort-select value, calls ListRenderer.render()
  getSort()       // returns state.sortKey
}
```

Sort comparators:

```js
const SORT_COMPARATORS = {
  'default':      (a, b) => a.createdAt - b.createdAt,
  'amount-asc':   (a, b) => a.amount - b.amount,
  'amount-desc':  (a, b) => b.amount - a.amount,
  'category-az':  (a, b) => a.category.localeCompare(b.category),
  'category-za':  (a, b) => b.category.localeCompare(a.category)
};
```

### `FormController`

```js
FormController = {
  init(),          // attaches submit listener to #transaction-form
  showErrors(errors),  // populates inline error spans
  clearErrors(),   // clears all inline error spans
  reset()          // resets form fields to empty / first option
}
```


---

## Chart.js Integration

### CDN + Local Fallback

```html
<!-- Primary: CDN with pinned version -->
<script
  src="https://cdn.jsdelivr.net/npm/chart.js@4.5.0/dist/chart.umd.min.js"
  onerror="this.onerror=null; this.src='vendor/chart.umd.min.js'">
</script>
```

The `onerror` handler fires if the CDN request fails (network error, CDN outage). It clears itself to prevent infinite loops, then loads the local copy from `vendor/chart.umd.min.js`. The local file is a verbatim copy of the same pinned version.

`app.js` checks for Chart.js availability before calling `ChartManager.init()`:

```js
if (typeof Chart === 'undefined') {
  showNotification('Chart library failed to load. Pie chart unavailable.', 'error');
} else {
  ChartManager.init();
}
```

### Chart Update Strategy

Rather than destroying and recreating the chart on every mutation, `ChartManager.update()` mutates the existing chart's `data.labels`, `data.datasets[0].data`, and `data.datasets[0].backgroundColor` arrays in place, then calls `chart.update('none')` (no animation) for sub-300 ms updates.

---

## Theme Implementation

### CSS Custom Properties

`style.css` defines all color tokens as CSS custom properties on `:root` (light mode defaults) and overrides them under `[data-theme="dark"]`:

```css
:root {
  --color-bg:        #ffffff;
  --color-surface:   #f5f5f5;
  --color-text:      #1a1a1a;
  --color-primary:   #2196F3;
  --color-danger:    #e53935;
  --color-badge-bg:  #e0e0e0;
  --color-badge-text:#555555;
  --color-border:    #dddddd;
  --color-shadow:    rgba(0,0,0,0.08);
}

[data-theme="dark"] {
  --color-bg:        #121212;
  --color-surface:   #1e1e1e;
  --color-text:      #e0e0e0;
  --color-primary:   #64B5F6;
  --color-danger:    #ef5350;
  --color-badge-bg:  #333333;
  --color-badge-text:#bbbbbb;
  --color-border:    #333333;
  --color-shadow:    rgba(0,0,0,0.4);
}
```

All component styles reference only these tokens, so toggling `data-theme` on `<body>` instantly re-themes the entire page including dynamically rendered elements.

### Flash-of-Wrong-Theme Prevention

`ThemeManager.init()` is called as the **first statement** in `app.js`, which is loaded with `defer`. To prevent any flash, a tiny inline `<script>` in `<head>` (before any CSS) applies the theme synchronously:

```html
<head>
  <script>
    (function() {
      var t = localStorage.getItem('ebv_theme') ||
              (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      document.documentElement.setAttribute('data-theme', t);
    })();
  </script>
  <link rel="stylesheet" href="css/style.css">
</head>
```

This sets `data-theme` on `<html>` before the stylesheet is parsed, eliminating the flash. `ThemeManager.init()` then syncs `<body>` and the toggle button icon.

---

## Sort State Management

Sort state lives in `state.sortKey`. It is **not persisted** to `localStorage` — the list always starts in insertion order on page load (matching the default `<option>` in `#sort-select`).

When a sort is selected:
1. `SortManager.setSort(key)` updates `state.sortKey`.
2. `ListRenderer.render()` calls `TransactionManager.getSorted()` which applies the comparator.
3. The `#sort-select` element's `value` is set to `key` to keep the dropdown in sync.

When a new transaction is added while a sort is active, `ListRenderer.render()` is called after the transaction is pushed to `state.transactions`, so the new entry appears in the correct sorted position automatically.

---

## Validation Logic Design

### Transaction Validation

`Validator.validateTransaction` is a pure function:

```
Input:  { name: string, amount: string, category: string }  (raw form values)
Output: { valid: boolean, errors: { name?: string, amount?: string, category?: string } }
```

Rules:
- **name**: `name.trim().length === 0` → error "Item name is required"; `name.trim().length > 100` → error "Item name must be 100 characters or fewer"
- **amount**: `amount.trim() === ''` → error "Amount is required"; `isNaN(parseFloat(amount))` → error "Amount must be a number"; `val < 0.01 || val > 999999999.99` → error "Amount must be between 0.01 and 999,999,999.99"
- **category**: `category === ''` → error "Category is required"

`FormController` calls `Validator.validateTransaction`, then either calls `showErrors(errors)` and returns, or calls `clearErrors()` and proceeds to `TransactionManager.add()`.

### Category Validation

`Validator.validateCategory` is a pure function:

```
Input:  name: string, existingCategories: Category[]
Output: { valid: boolean, error?: string }
```

Rules:
- `name.trim().length === 0` → "Category name is required"
- `name.trim().length > 50` → "Category name must be 50 characters or fewer"
- `existingCategories.some(c => c.name.toLowerCase() === name.trim().toLowerCase())` → "Category already exists"
- `existingCategories.filter(c => !c.isDefault).length >= 20` → "Maximum of 20 custom categories reached"

---

## localStorage Read/Write/Error-Handling Strategy

### Initialization Sequence

```
1. StorageService.isAvailable()
   ├── false → state = empty defaults, showNotification(warning), skip all reads
   └── true  →
       2. transactions = StorageService.read('ebv_transactions', [])
          └── filter out invalid records (missing fields, non-numeric amount)
       3. customCategories = StorageService.read('ebv_custom_categories', [])
       4. theme = StorageService.read('ebv_theme', detectOSTheme())
```

### Write Strategy

Every mutation that should persist calls `StorageService.write(key, value)` inside a try/catch:

```js
try {
  StorageService.write('ebv_transactions', state.transactions);
} catch (e) {
  // Revert the in-memory mutation
  state.transactions = previousTransactions;
  showNotification('Could not save transaction: storage unavailable.', 'error');
  return; // abort render
}
```

This ensures the in-memory state never diverges from persisted state on write failure.

### Notification Banner

`showNotification(message, type)` sets `#notification-banner` text and `data-type` attribute (`'warning'` or `'error'`), removes the `hidden` attribute, and schedules `hidden` to be re-added after 5 seconds via `setTimeout`. If a new notification fires before the timeout, the previous timeout is cancelled and the banner is updated.

---

## Responsive Layout Design

### Breakpoints

```css
/* Mobile-first base: single column */
#bottom-row {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

/* ≥ 768px: side-by-side panels */
@media (min-width: 768px) {
  #bottom-row {
    flex-direction: row;
    align-items: flex-start;
  }
  #transactions-card { flex: 1; }
  #chart-card        { flex: 1; }
}
```

The transaction list has `max-height: 400px; overflow-y: auto` so it scrolls independently of the page when entries overflow.

Touch targets on mobile (≤ 768 px): all buttons and the sort select have `min-height: 44px; min-width: 44px`.


---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

#### Property Reflection

Before listing properties, redundancies identified in prework are resolved:

- Requirements 3.2 and 3.3 (balance updates on add/delete) are subsumed by **Property 3** (balance always equals sum of all transactions). If the balance invariant holds for any transaction set, it holds after any mutation.
- Requirements 4.2 and 4.3 (chart updates on add/delete) are subsumed by **Property 4** (chart data always reflects current transactions).
- Requirements 5.1 and 5.2 (write on add/delete) are combined into **Property 5** (persistence round-trip).
- Requirement 5.3 (read on init) is covered by **Property 5** (round-trip includes read-back).
- Requirement 6.4 (load custom categories on init) is covered by **Property 6** (custom category round-trip).
- Requirement 6.5 (unique chart colors for custom categories) is covered by **Property 7** (unique color assignment).
- Requirement 7.3 (new transaction inserted in sorted position) is covered by **Property 8** (sort correctness after any mutation).

---

### Property 1: Valid transaction submission adds to the list

*For any* valid transaction (non-empty name ≤ 100 chars, amount between 0.01 and 999,999,999.99, non-empty category), submitting the form should result in the transaction list growing by exactly one entry, and the new entry should be retrievable from the list with the same name, amount, and category.

**Validates: Requirements 1.3**

---

### Property 2: Invalid inputs are rejected without mutating state

*For any* combination of form inputs where at least one field is empty or the amount is outside the valid range [0.01, 999,999,999.99], submitting the form should leave the transaction list unchanged (same length and same contents as before the submission attempt).

**Validates: Requirements 1.4, 1.5**

---

### Property 3: Balance always equals the sum of all transaction amounts

*For any* non-empty set of transactions, the value displayed in the Balance_Display should equal the arithmetic sum of all transaction amounts, formatted to exactly two decimal places. This property must hold after any sequence of add and delete operations.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4**

---

### Property 4: Chart data always reflects current transaction totals

*For any* set of transactions, the Chart's dataset should contain exactly one entry per category that has a non-zero total, with each entry's value equal to the sum of amounts for that category. Categories with zero spending should not appear in the chart data.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4**

---

### Property 5: Transaction persistence round-trip

*For any* sequence of add and delete operations on the transaction list, reading `ebv_transactions` from `localStorage` and parsing it should produce an array that is structurally equivalent to the current in-memory `state.transactions` array (same ids, names, amounts, categories, and createdAt values in the same order).

**Validates: Requirements 5.1, 5.2, 5.3**

---

### Property 6: Custom category persistence round-trip

*For any* valid custom category name added to the app, reading `ebv_custom_categories` from `localStorage` and parsing it should produce an array that includes that category name. Conversely, after the app initialises from a `localStorage` state containing custom categories, those categories should appear in the category selector.

**Validates: Requirements 6.2, 6.4**

---

### Property 7: All rendered chart segments have distinct colors

*For any* set of categories (default and custom combined, up to palette size × n cycles), the color assigned to each category by `CategoryManager.getColorForCategory` should be unique among all currently rendered segments — no two segments in the same chart render share the same color value.

**Validates: Requirements 4.5, 6.5**

---

### Property 8: Sort produces a correctly ordered list

*For any* non-empty transaction array and any active sort key (`amount-asc`, `amount-desc`, `category-az`, `category-za`), the list rendered by `ListRenderer` should be in the order defined by the corresponding comparator. For `default`, the list should be in ascending `createdAt` order (insertion order).

**Validates: Requirements 7.2, 7.3**

---

### Property 9: Invalid localStorage records are skipped on load

*For any* array stored in `ebv_transactions` that contains a mix of valid transaction objects and invalid objects (missing `name`, missing `amount`, non-numeric `amount`, or missing `category`), the app should render only the valid transactions and silently skip the invalid ones, without throwing an error or rendering a blank page.

**Validates: Requirements 2.6**

---

### Property 10: Custom category validation rejects all invalid inputs

*For any* category name that is empty (after trimming), exceeds 50 characters, or is a case-insensitive duplicate of an existing category, `Validator.validateCategory` should return `{ valid: false }` and the category should not be added to `state.categories` or `localStorage`.

**Validates: Requirements 6.3**


---

## Error Handling

### Error Categories and Responses

| Error Scenario | Detection Point | Response |
|---|---|---|
| `localStorage` unavailable on init | `StorageService.isAvailable()` | Start with empty state; show persistent warning banner |
| `localStorage` parse error on read | `StorageService.read()` try/catch | Return fallback value; log to console |
| Invalid transaction records in storage | `TransactionManager` init filter | Skip invalid records; render valid ones |
| `localStorage` write quota exceeded | `StorageService.write()` catch | Revert in-memory mutation; show error banner |
| `localStorage` security error on write | `StorageService.write()` catch | Revert in-memory mutation; show error banner |
| Chart.js CDN load failure | `onerror` on `<script>` tag | Load local fallback; if both fail, show notification |
| `Chart` global undefined after load | `typeof Chart === 'undefined'` check | Show notification; hide chart canvas |
| Form submitted with invalid data | `Validator.validateTransaction()` | Show inline errors; do not add transaction |
| Custom category save with invalid name | `Validator.validateCategory()` | Show inline error; do not add category |

### Error Message Design

- **Inline form errors**: appear directly below the relevant field in a `<span class="error" aria-live="polite">`. They are cleared on the next successful submission or when the user modifies the field.
- **Non-blocking banner**: `#notification-banner` appears at the bottom of the viewport with `role="alert"`. It auto-dismisses after 5 seconds. It does not block form interaction.
- **Console logging**: all caught errors are logged with `console.warn` or `console.error` for developer debugging, in addition to user-facing messages.

---

## Testing Strategy

### Dual Testing Approach

The testing strategy combines **unit/example-based tests** for specific behaviors and **property-based tests** for universal correctness guarantees.

### Property-Based Testing

**Library**: [fast-check](https://github.com/dubzzz/fast-check) (JavaScript, MIT license, no build step required — can be loaded via CDN in a test HTML file, or used with Node.js + a test runner).

**Configuration**: Each property test runs a minimum of **100 iterations** (fast-check default is 100; set `numRuns: 100` explicitly).

**Tag format**: Each property test is tagged with a comment:
```
// Feature: expense-budget-visualizer, Property N: <property_text>
```

**Property test implementations** (one test per property):

| Property | Arbitraries | Assertion |
|---|---|---|
| P1: Valid submission adds to list | `fc.record({ name: fc.string({minLength:1, maxLength:100}), amount: fc.float({min:0.01, max:999999999.99}), category: fc.constantFrom('Food','Transport','Fun') })` | List length increases by 1; new entry matches input |
| P2: Invalid inputs rejected | `fc.record({ name: fc.option(fc.constant('')), amount: fc.oneof(fc.constant(''), fc.constant('-1'), fc.constant('0'), fc.constant('abc')) })` | List length unchanged |
| P3: Balance equals sum | `fc.array(validTransactionArb, {minLength:0, maxLength:50})` | `BalanceRenderer` output equals `Intl.NumberFormat` of sum |
| P4: Chart reflects totals | `fc.array(validTransactionArb, {minLength:0, maxLength:50})` | Chart dataset matches aggregated category totals |
| P5: Persistence round-trip | `fc.array(validTransactionArb, {minLength:0, maxLength:20})` | `JSON.parse(localStorage.getItem('ebv_transactions'))` deep-equals `state.transactions` |
| P6: Custom category round-trip | `fc.array(fc.string({minLength:1, maxLength:50}), {minLength:1, maxLength:20})` (unique names) | localStorage contains all added names; init loads them into selector |
| P7: Unique chart colors | `fc.integer({min:1, max:20})` (number of categories) | All colors in chart dataset are distinct strings |
| P8: Sort correctness | `fc.array(validTransactionArb, {minLength:2, maxLength:30})`, `fc.constantFrom('amount-asc','amount-desc','category-az','category-za','default')` | Rendered order matches comparator |
| P9: Invalid records skipped | `fc.array(fc.oneof(validTransactionArb, invalidTransactionArb), {minLength:1, maxLength:20})` | Only valid records appear in rendered list |
| P10: Category validation rejects invalid | `fc.oneof(fc.constant(''), fc.string({minLength:51, maxLength:100}), duplicateCategoryArb)` | `Validator.validateCategory` returns `{ valid: false }` |

### Unit / Example-Based Tests

Unit tests cover:
- Default categories (Food, Transport, Fun) appear in the selector on init.
- Empty transaction list shows placeholder message.
- Empty transaction list shows `$0.00` balance.
- Empty transaction list shows chart placeholder.
- Theme toggle switches `data-theme` attribute.
- Active sort option is visually distinguished (has expected CSS class or `aria-selected`).
- `localStorage` unavailable → app starts with empty state and shows warning.
- `localStorage` write failure → in-memory state reverted, error banner shown.
- Chart.js unavailable → notification shown, chart canvas hidden.

### Test File Location

Tests live in `tests/` (not part of the deployed app):

```
tests/
├── unit/
│   ├── validator.test.js
│   ├── storage.test.js
│   ├── category.test.js
│   └── balance.test.js
└── property/
    ├── transactions.property.test.js
    ├── categories.property.test.js
    ├── chart.property.test.js
    ├── sort.property.test.js
    └── theme.property.test.js
```

Tests are run with **Vitest** (`vitest --run`) or any Jest-compatible runner. The `vendor/` and `js/` files are imported as ES modules in the test environment (JSDOM for DOM-dependent tests).

