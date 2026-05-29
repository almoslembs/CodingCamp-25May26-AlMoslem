# Implementation Plan: Expense & Budget Visualizer

## Overview

Build a fully client-side, single-page web application using plain HTML, CSS, and Vanilla JavaScript. The app lets users log spending transactions, view a running balance, browse a scrollable transaction history, and understand spending distribution through a live pie chart. All data is persisted in `localStorage`. No build step or framework is required.

## Tasks

- [-] 1. Set up project structure and static HTML skeleton
  - Create the directory layout: `index.html`, `css/style.css`, `js/app.js`, `vendor/chart.umd.min.js`, `tests/unit/`, `tests/property/`
  - Write the full `index.html` markup: `<header>` with theme toggle, `#balance-card`, `#form-card` with transaction form and custom-category `<details>` panel, `#bottom-row` with `#transactions-card` (sort dropdown + `<ul>`) and `#chart-card` (canvas + placeholder), and `#notification-banner`
  - Add the Chart.js CDN `<script>` tag with `onerror` fallback to `vendor/chart.umd.min.js` and `<script src="js/app.js" defer>`
  - Add the inline `<script>` in `<head>` that reads `ebv_theme` from `localStorage` and sets `data-theme` on `<html>` before the stylesheet loads (flash-of-wrong-theme prevention)
  - Download and place `chart.umd.min.js` (Chart.js 4.5.0) in `vendor/`
  - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.6, 9.7, 8.4_

- [ ] 2. Implement CSS theming and responsive layout
  - [-] 2.1 Write CSS custom properties and base styles
    - Define all color tokens on `:root` (light mode) and override them under `[data-theme="dark"]` as specified in the design
    - Style all structural elements (`header`, `main`, cards, form, list, chart section, notification banner) using only the CSS custom property tokens
    - Set base font size >= 16px for body text
    - _Requirements: 8.1, 8.2, 10.4_
  - [-] 2.2 Implement responsive layout and touch targets
    - Add mobile-first single-column layout for `#bottom-row` with `flex-direction: column`
    - Add `@media (min-width: 768px)` breakpoint switching `#bottom-row` to `flex-direction: row`
    - Set `max-height: 400px; overflow-y: auto` on `#transaction-list`
    - Ensure all buttons and form controls have `min-height: 44px; min-width: 44px` on viewports <= 768px
    - _Requirements: 10.3, 10.5, 2.3_

- [ ] 3. Implement `StorageService` in `js/app.js`
  - [ ] 3.1 Write `StorageService` module
    - Implement `StorageService.isAvailable()` using a probe write to `localStorage`
    - Implement `StorageService.read(key, fallback)` with try/catch returning `fallback` on any error
    - Implement `StorageService.write(key, value)` with try/catch throwing a `StorageError` subclass on failure
    - _Requirements: 5.4, 5.5_
  - [ ]* 3.2 Write unit tests for `StorageService`
    - Test `isAvailable()` returns `false` when `localStorage` is unavailable (mock `localStorage`)
    - Test `read()` returns fallback on parse error
    - Test `write()` throws `StorageError` on quota exceeded / security error
    - _Requirements: 5.4, 5.5_

- [ ] 4. Implement `Validator` module
  - [~] 4.1 Write `Validator.validateTransaction` pure function
    - Implement all name, amount, and category validation rules as specified in the design
    - Return `{ valid: boolean, errors: { name?, amount?, category? } }`
    - _Requirements: 1.4, 1.5_
  - [ ]* 4.2 Write property test for `Validator.validateTransaction` -- Property 2
    - **Property 2: Invalid inputs are rejected without mutating state**
    - **Validates: Requirements 1.4, 1.5**
    - Use `fc.record` with empty/out-of-range arbitraries; assert `valid === false` for all invalid combos
    - Tag: `// Feature: expense-budget-visualizer, Property 2: Invalid inputs are rejected without mutating state`
  - [~] 4.3 Write `Validator.validateCategory` pure function
    - Implement all category name validation rules (empty, length, duplicate case-insensitive, max 20 custom)
    - Return `{ valid: boolean, error?: string }`
    - _Requirements: 6.3_
  - [ ]* 4.4 Write property test for `Validator.validateCategory` -- Property 10
    - **Property 10: Custom category validation rejects all invalid inputs**
    - **Validates: Requirements 6.3**
    - Use `fc.oneof(fc.constant(''), fc.string({minLength:51, maxLength:100}), duplicateCategoryArb)`; assert `valid === false`
    - Tag: `// Feature: expense-budget-visualizer, Property 10: Custom category validation rejects all invalid inputs`

- [ ] 5. Implement `CategoryManager` and `ThemeManager`
  - [~] 5.1 Write `CategoryManager` module
    - Define `DEFAULT_CATEGORIES` (`['Food', 'Transport', 'Fun']`) and `COLOR_PALETTE` (20 hex colors)
    - Implement `init(customNames)` merging defaults + custom into `state.categories`
    - Implement `addCustom(name)` -- validate, update state, persist via `StorageService`, re-render selector
    - Implement `getAll()` and `getColorForCategory(name)` (palette index = category index mod palette length)
    - _Requirements: 1.2, 6.1, 6.2, 6.4, 6.5, 4.5_
  - [ ]* 5.2 Write property test for `CategoryManager.getColorForCategory` -- Property 7
    - **Property 7: All rendered chart segments have distinct colors**
    - **Validates: Requirements 4.5, 6.5**
    - Use `fc.integer({min:1, max:20})` to generate N categories; assert all assigned colors are distinct strings
    - Tag: `// Feature: expense-budget-visualizer, Property 7: All rendered chart segments have distinct colors`
  - [~] 5.3 Write `ThemeManager` module
    - Implement `init()` -- reads `ebv_theme` from storage or falls back to `prefers-color-scheme`, then calls `apply()`
    - Implement `apply(theme)` -- sets `document.body.dataset.theme`, updates toggle button icon
    - Implement `toggle()` -- flips theme, calls `apply()`, persists to storage
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_
  - [ ]* 5.4 Write unit tests for `ThemeManager`
    - Test toggle switches `data-theme` attribute on `<body>`
    - Test `init()` applies OS preference when no stored theme exists
    - Test `init()` defaults to light mode when neither storage nor OS preference is available
    - _Requirements: 8.1, 8.4, 8.5_

- [~] 6. Checkpoint -- Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 7. Implement `TransactionManager` and `SortManager`
  - [~] 7.1 Write `SortManager` module
    - Define `SORT_COMPARATORS` object with all five sort keys
    - Implement `setSort(key)` -- updates `state.sortKey`, syncs `#sort-select` value, calls `ListRenderer.render()`
    - Implement `getSort()` returning `state.sortKey`
    - _Requirements: 7.1, 7.2, 7.4_
  - [~] 7.2 Write `TransactionManager` module
    - Implement `add({ name, amount, category })` -- creates a `Transaction` object with `crypto.randomUUID()` and `Date.now()`, pushes to `state.transactions`, persists via `StorageService` (with revert on failure), then calls all renderers
    - Implement `delete(id)` -- removes from `state.transactions` by id, persists (with revert on failure), calls all renderers
    - Implement `getSorted()` -- returns a new sorted array using `SORT_COMPARATORS[state.sortKey]` without mutating `state.transactions`
    - _Requirements: 1.3, 1.6, 2.4, 5.1, 5.2, 7.3_
  - [ ]* 7.3 Write property test for `TransactionManager.add` -- Property 1
    - **Property 1: Valid transaction submission adds to the list**
    - **Validates: Requirements 1.3**
    - Use `fc.record({ name: fc.string({minLength:1, maxLength:100}), amount: fc.float({min:0.01, max:999999999.99}), category: fc.constantFrom('Food','Transport','Fun') })`; assert list length increases by 1 and new entry matches input
    - Tag: `// Feature: expense-budget-visualizer, Property 1: Valid transaction submission adds to the list`
  - [ ]* 7.4 Write property test for `TransactionManager.getSorted` -- Property 8
    - **Property 8: Sort produces a correctly ordered list**
    - **Validates: Requirements 7.2, 7.3**
    - Use `fc.array(validTransactionArb, {minLength:2, maxLength:30})` and `fc.constantFrom('amount-asc','amount-desc','category-az','category-za','default')`; assert rendered order matches comparator
    - Tag: `// Feature: expense-budget-visualizer, Property 8: Sort produces a correctly ordered list`
  - [ ]* 7.5 Write property test for `TransactionManager` persistence -- Property 5
    - **Property 5: Transaction persistence round-trip**
    - **Validates: Requirements 5.1, 5.2, 5.3**
    - Use `fc.array(validTransactionArb, {minLength:0, maxLength:20})`; after add/delete sequence assert `JSON.parse(localStorage.getItem('ebv_transactions'))` deep-equals `state.transactions`
    - Tag: `// Feature: expense-budget-visualizer, Property 5: Transaction persistence round-trip`

- [ ] 8. Implement `BalanceRenderer` and `ListRenderer`
  - [~] 8.1 Write `BalanceRenderer` module
    - Instantiate `Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })` once as a module-level constant `fmt`
    - Implement `render()` -- sums `state.transactions[].amount`, formats with `fmt`, sets `#balance-display` `textContent`
    - _Requirements: 3.1, 3.2, 3.3, 3.4_
  - [ ]* 8.2 Write property test for `BalanceRenderer` -- Property 3
    - **Property 3: Balance always equals the sum of all transaction amounts**
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4**
    - Use `fc.array(validTransactionArb, {minLength:0, maxLength:50})`; assert `BalanceRenderer` output equals `fmt.format(sum)` for any transaction set
    - Tag: `// Feature: expense-budget-visualizer, Property 3: Balance always equals the sum of all transaction amounts`
  - [~] 8.3 Write `ListRenderer` module
    - Implement `render()` -- clears `#transaction-list`, calls `TransactionManager.getSorted()`, builds `<li>` elements (name truncated at 50 chars, formatted amount, category badge, delete button with `aria-label`), toggles `#empty-placeholder` visibility
    - _Requirements: 2.1, 2.2, 2.4, 2.5_
  - [ ]* 8.4 Write unit tests for `ListRenderer`
    - Test empty transaction list shows `#empty-placeholder` and hides list
    - Test `$0.00` balance when no transactions exist
    - Test name truncation at 50 characters with ellipsis
    - _Requirements: 2.5, 3.4_

- [ ] 9. Implement `ChartManager`
  - [~] 9.1 Write `ChartManager` module
    - Implement `init()` -- creates Chart.js pie chart instance on `#spending-chart` with the configuration from the design (legend at bottom, tooltip showing name + formatted amount + percentage, `responsive: true`, `maintainAspectRatio: true`)
    - Implement `update()` -- aggregates `state.transactions` by category, mutates `chart.data.labels`, `chart.data.datasets[0].data`, and `chart.data.datasets[0].backgroundColor` in place, calls `chart.update('none')`; when no transactions exist, hides canvas and shows `#chart-placeholder`
    - Add Chart.js availability check in `App.init()`: if `typeof Chart === 'undefined'`, show notification and skip `ChartManager.init()`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 9.6_
  - [ ]* 9.2 Write property test for `ChartManager` -- Property 4
    - **Property 4: Chart data always reflects current transaction totals**
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4**
    - Use `fc.array(validTransactionArb, {minLength:0, maxLength:50})`; assert chart dataset has exactly one entry per category with non-zero total, values equal aggregated sums
    - Tag: `// Feature: expense-budget-visualizer, Property 4: Chart data always reflects current transaction totals`

- [ ] 10. Implement `FormController` and wire `App` bootstrap
  - [~] 10.1 Write `FormController` module
    - Implement `init()` -- attaches `submit` listener to `#transaction-form` and `click` listener to `#save-category-btn`
    - Implement `showErrors(errors)` -- populates inline `<span class="error">` elements for name, amount, and category fields
    - Implement `clearErrors()` -- clears all inline error spans
    - Implement `reset()` -- resets form fields to empty / first option
    - On submit: call `Validator.validateTransaction`, if invalid call `showErrors` and return; otherwise call `clearErrors`, `TransactionManager.add()`, and `reset()`
    - On save-category: call `Validator.validateCategory`, if invalid show `#error-custom-category`; otherwise call `CategoryManager.addCustom()`
    - _Requirements: 1.1, 1.4, 1.5, 1.6, 6.1, 6.2, 6.3_
  - [~] 10.2 Write `App` bootstrap module
    - Implement `App.init()` as the entry point called at the bottom of `app.js`
    - Call `ThemeManager.init()` first
    - Call `StorageService.isAvailable()`; if false, set empty state and show persistent warning banner
    - Read `ebv_transactions`, `ebv_custom_categories`, and `ebv_theme` from storage; filter invalid transaction records
    - Call `CategoryManager.init(customNames)`, `FormController.init()`, `SortManager` event wiring, `ThemeManager` toggle wiring
    - Call `BalanceRenderer.render()`, `ListRenderer.render()`, and `ChartManager.init()` / `ChartManager.update()` for initial render
    - Implement `showNotification(message, type)` with auto-dismiss after 5 seconds and cancellation of previous timeout
    - _Requirements: 2.2, 5.3, 5.4, 8.4, 9.5_
  - [ ]* 10.3 Write property test for invalid localStorage records -- Property 9
    - **Property 9: Invalid localStorage records are skipped on load**
    - **Validates: Requirements 2.6**
    - Use `fc.array(fc.oneof(validTransactionArb, invalidTransactionArb), {minLength:1, maxLength:20})`; assert only valid records appear in rendered list after init
    - Tag: `// Feature: expense-budget-visualizer, Property 9: Invalid localStorage records are skipped on load`
  - [ ]* 10.4 Write property test for custom category persistence -- Property 6
    - **Property 6: Custom category persistence round-trip**
    - **Validates: Requirements 6.2, 6.4**
    - Use `fc.array(fc.string({minLength:1, maxLength:50}), {minLength:1, maxLength:20})` (unique names); assert `localStorage` contains all added names and init loads them into the selector
    - Tag: `// Feature: expense-budget-visualizer, Property 6: Custom category persistence round-trip`
  - [ ]* 10.5 Write unit tests for `App` bootstrap and error paths
    - Test `localStorage` unavailable -- app starts with empty state and shows warning banner
    - Test `localStorage` write failure -- in-memory state reverted, error banner shown
    - Test Chart.js unavailable -- notification shown, chart canvas hidden
    - _Requirements: 5.4, 5.5, 9.6_

- [~] 11. Checkpoint -- Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 12. Set up Vitest test runner and configure test environment
  - [x] 12.1 Configure Vitest with JSDOM environment
    - Add `vitest.config.js` (or `package.json` `"test"` script) pointing to `tests/` with `environment: 'jsdom'`
    - Add `package.json` with `vitest` as a dev dependency (pinned version) and `"test": "vitest --run"` script
    - Ensure `js/app.js` modules are importable as ES modules in the test environment
    - _Requirements: 9.1, 9.4_
  - [ ]* 12.2 Write integration smoke tests
    - Test that adding a transaction updates the list, balance, and chart in a single render cycle (within 300ms)
    - Test that deleting a transaction updates the list, balance, and chart
    - _Requirements: 10.2_

- [~] 13. Final checkpoint -- Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP delivery
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation at key milestones
- Property tests validate universal correctness properties using fast-check (loaded via CDN or Node.js)
- Unit tests validate specific examples and edge cases
- The design uses plain HTML/CSS/Vanilla JS -- no transpilation or bundling is needed; Vitest runs tests in a JSDOM environment importing the modules directly
- `StorageService.write` reverts in-memory state on failure to keep state and storage in sync (Requirements 5.5, 6.6)

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["12.1"] },
    { "id": 1, "tasks": ["2.1", "2.2", "3.1"] },
    { "id": 2, "tasks": ["3.2", "4.1", "4.3", "5.3"] },
    { "id": 3, "tasks": ["4.2", "4.4", "5.1", "5.4"] },
    { "id": 4, "tasks": ["5.2", "7.1", "8.1"] },
    { "id": 5, "tasks": ["7.2", "8.3"] },
    { "id": 6, "tasks": ["7.3", "7.4", "7.5", "8.2", "8.4"] },
    { "id": 7, "tasks": ["9.1"] },
    { "id": 8, "tasks": ["9.2", "10.1"] },
    { "id": 9, "tasks": ["10.2"] },
    { "id": 10, "tasks": ["10.3", "10.4", "10.5", "12.2"] }
  ]
}
```
