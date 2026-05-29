# Requirements Document

## Introduction

The Expense & Budget Visualizer is a mobile-friendly, client-side web application that helps users track their daily spending. It provides an input form for logging transactions, a scrollable transaction list with delete capability, a live total balance display, and a pie chart showing spending distribution by category. All data is persisted in the browser's Local Storage. The app is built with plain HTML, CSS, and Vanilla JavaScript — no frameworks or backend required.

Three optional enhancements are included in scope:
- Custom categories (user-defined, in addition to the defaults)
- Sort transactions by amount or category
- Dark/light mode toggle

---

## Glossary

- **App**: The Expense & Budget Visualizer web application.
- **Transaction**: A single spending record consisting of an item name, a monetary amount, and a category.
- **Category**: A label grouping transactions by type. Default categories are Food, Transport, and Fun. Users may also define custom categories.
- **Transaction_List**: The scrollable UI component that displays all recorded transactions.
- **Balance_Display**: The UI component at the top of the page that shows the running total of all transaction amounts.
- **Chart**: The pie chart component that visualises spending distribution across categories.
- **Local_Storage**: The browser's built-in `localStorage` API used for client-side data persistence.
- **Input_Form**: The UI form used to enter a new transaction (item name, amount, category).
- **Validator**: The client-side logic that checks Input_Form fields before a transaction is saved.
- **Sort_Control**: The UI control that allows the user to reorder the Transaction_List.
- **Theme_Toggle**: The UI control that switches the App between dark and light visual modes.
- **Spending_Limit**: A per-category monetary threshold set by the user, above which the App highlights overspending.

---

## Requirements

### Requirement 1: Transaction Input

**User Story:** As a user, I want to fill in a form with an item name, amount, and category so that I can log a new spending transaction.

#### Acceptance Criteria

1. THE Input_Form SHALL contain a text field for item name (maximum 100 characters), a numeric field for amount, and a category selector.
2. THE Input_Form SHALL populate the category selector with at least the default categories: Food, Transport, and Fun.
3. WHEN the user submits the Input_Form with all fields filled and a valid positive amount (a numeric value between 0.01 and 999,999,999.99 inclusive), THE App SHALL add the transaction to the Transaction_List and persist it to Local_Storage.
4. WHEN the user submits the Input_Form with one or more empty fields, THE Validator SHALL display an inline error message naming each missing field and SHALL NOT add a transaction.
5. WHEN the user submits the Input_Form with an amount that is not a numeric value between 0.01 and 999,999,999.99 inclusive, THE Validator SHALL display an inline error message and SHALL NOT add a transaction.
6. WHEN a transaction is successfully added, THE Input_Form SHALL reset the item name field to empty, the amount field to empty, and the category selector to the first option in the list.

---

### Requirement 2: Transaction List

**User Story:** As a user, I want to see a scrollable list of all my transactions so that I can review my spending history.

#### Acceptance Criteria

1. THE Transaction_List SHALL display all stored transactions, each showing the item name (truncated at 50 characters if longer), amount (formatted as a number with exactly two decimal places and a locale-appropriate currency symbol), and category.
2. WHILE transactions exist in Local_Storage, THE Transaction_List SHALL render them on page load without requiring user action.
3. IF the total height of all transaction entries exceeds the visible viewport area, THEN THE Transaction_List SHALL be scrollable.
4. WHEN the user activates the delete control on a transaction, THE App SHALL remove that transaction from the Transaction_List and from Local_Storage.
5. WHEN the Transaction_List contains no transactions, THE App SHALL display a placeholder message indicating that no transactions have been recorded.
6. IF a transaction record loaded from Local_Storage is missing required fields (item name, amount, or category) or contains a non-numeric amount, THEN THE App SHALL skip that record and continue rendering the remaining valid transactions.

---

### Requirement 3: Total Balance

**User Story:** As a user, I want to see my total spending at the top of the page so that I always know how much I have spent in total.

#### Acceptance Criteria

1. THE Balance_Display SHALL show the arithmetic sum of all transaction amounts, formatted as a number with exactly two decimal places and a locale-appropriate currency symbol (e.g., $1,234.56).
2. WHEN a transaction is added, THE Balance_Display SHALL update to reflect the arithmetic sum of all transaction amounts including the newly added one, without requiring a page reload.
3. WHEN a transaction is deleted, THE Balance_Display SHALL update to reflect the arithmetic sum of all remaining transaction amounts, without requiring a page reload.
4. WHEN no transactions exist, THE Balance_Display SHALL show a value of zero formatted as a number with exactly two decimal places and a locale-appropriate currency symbol (e.g., $0.00).

---

### Requirement 4: Visual Spending Chart

**User Story:** As a user, I want to see a pie chart of my spending by category so that I can understand where my money is going.

#### Acceptance Criteria

1. THE Chart SHALL render as a pie chart where each segment represents a category, sized proportionally to that category's share of total spending; categories with zero spending SHALL be excluded from the chart.
2. WHEN a transaction is added, THE Chart SHALL update to reflect the new spending distribution without requiring a page reload.
3. WHEN a transaction is deleted, THE Chart SHALL update to reflect the new spending distribution without requiring a page reload.
4. WHEN no transactions exist, THE Chart SHALL display a placeholder message and render no segments.
5. THE Chart SHALL assign colours such that no two currently rendered segments share the same colour.
6. THE Chart SHALL display the category name and its percentage share of total spending for each rendered segment.

---

### Requirement 5: Data Persistence

**User Story:** As a user, I want my transactions to be saved between sessions so that I do not lose my data when I close or refresh the browser.

#### Acceptance Criteria

1. WHEN a transaction is added, THE App SHALL write the updated transaction list to Local_Storage.
2. WHEN a transaction is deleted, THE App SHALL write the updated transaction list to Local_Storage.
3. WHEN the App initialises, THE App SHALL read all transactions from Local_Storage and render them in the Transaction_List, Balance_Display, and Chart.
4. IF Local_Storage is unavailable, throws a security error, returns a parse error, or the write quota is exceeded, THEN THE App SHALL initialise with an empty transaction list and display a non-blocking warning that is visible to the user but does not disable form interaction.
5. IF a write to Local_Storage fails when adding or deleting a transaction, THEN THE App SHALL display a non-blocking error message to the user and SHALL NOT update the in-memory transaction list to prevent it from diverging from the persisted state.

---

### Requirement 6: Custom Categories

**User Story:** As a user, I want to add my own spending categories so that I can track expenses beyond the default options.

#### Acceptance Criteria

1. THE Input_Form SHALL provide a control that allows the user to enter and save a new custom category name of up to 50 characters.
2. WHEN the user saves a custom category with a non-empty, unique name (maximum 50 characters), THE App SHALL add it to the category selector and persist it to Local_Storage, up to a maximum of 20 custom categories.
3. WHEN the user attempts to save a custom category with an empty name, a name that already exists (case-insensitive), or a name exceeding 50 characters, THE Validator SHALL display an inline error message and SHALL NOT add the category.
4. WHEN the App initialises, THE App SHALL load all previously saved custom categories from Local_Storage and include them in the category selector.
5. THE Chart SHALL assign each category (default or custom) a unique colour drawn from a fixed palette, cycling through the palette if the number of categories exceeds the palette size, such that no two currently rendered segments share the same colour.
6. IF a write to Local_Storage fails when saving a custom category, THEN THE App SHALL display a non-blocking error message to the user and SHALL NOT add the category to the in-memory selector.

---

### Requirement 7: Sort Transactions

**User Story:** As a user, I want to sort my transaction list by amount or category so that I can find and compare entries more easily.

#### Acceptance Criteria

1. THE Sort_Control SHALL offer the following sort options: by amount ascending, by amount descending, by category A–Z, and by category Z–A; the default state SHALL be no active sort (insertion order).
2. WHEN the user selects a sort option, THE Transaction_List SHALL reorder to reflect the selected sort without requiring a page reload.
3. WHEN a new transaction is added while a sort option is active, THE Transaction_List SHALL insert the new transaction in the position that maintains the active sort order.
4. THE Sort_Control SHALL visually distinguish the currently active sort option from inactive options (e.g., via a highlighted or checked state) so that the active option is identifiable at a glance.

---

### Requirement 8: Dark/Light Mode Toggle

**User Story:** As a user, I want to switch between dark and light visual modes so that I can use the app comfortably in different lighting conditions.

#### Acceptance Criteria

1. THE App SHALL provide a Theme_Toggle control that switches between dark mode and light mode and visually reflects the currently active theme (e.g., a sun icon for light mode, a moon icon for dark mode).
2. WHEN the user activates the Theme_Toggle, THE App SHALL apply the selected theme to all visible UI components — including any dynamically rendered components such as modals, tooltips, and overlays — without requiring a page reload.
3. WHEN the user activates the Theme_Toggle, THE App SHALL persist the selected theme preference to Local_Storage.
4. WHEN the App initialises, THE App SHALL read the theme preference from Local_Storage and explicitly apply the corresponding theme to all UI components before rendering content, preventing a flash of the wrong theme.
5. IF no theme preference is stored in Local_Storage, THEN THE App SHALL apply the theme that matches the user's operating system preference (via `prefers-color-scheme`); IF neither Local_Storage nor OS preference is available, THEN THE App SHALL default to light mode.

---

### Requirement 9: Technology Stack

**User Story:** As a developer, I want the app built with plain HTML, CSS, and Vanilla JavaScript so that it has no build step, no framework dependencies, and can run as a standalone file or browser extension.

#### Acceptance Criteria

1. THE App SHALL be implemented using only HTML, CSS, and Vanilla JavaScript with no front-end frameworks (e.g., React, Vue, Angular).
2. THE App SHALL require no backend server; all logic SHALL execute client-side.
3. THE App SHALL use exactly one CSS file located at `css/style.css`.
4. THE App SHALL use exactly one JavaScript file located at `js/app.js`.
5. THE App SHALL function correctly in Chrome ≥ 110, Firefox ≥ 110, Edge ≥ 110, and Safari ≥ 16, where "function correctly" means all MVP features (input form, transaction list, balance display, and chart) operate without JavaScript errors or broken layout.
6. WHERE Chart.js or an equivalent charting library is used, THE App SHALL load it via a CDN `<script>` tag with a pinned version; THE App SHALL also include a local fallback copy of the library so that the chart renders when the CDN is unreachable.
7. THE App SHALL be deployable as a standalone web page by opening `index.html` directly in a browser without any build step, package installation, or local server.

---

### Requirement 10: Performance and Responsiveness

**User Story:** As a user, I want the app to load quickly and respond instantly to my interactions so that tracking expenses feels effortless.

#### Acceptance Criteria

1. WHEN the page load event fires, THE App SHALL have rendered all visible UI components — including persisted transactions, the balance display, and the chart — within 3 seconds, assuming total uncompressed asset size does not exceed 200 KB.
2. WHEN the user adds or deletes a transaction, THE App SHALL update the Transaction_List, Balance_Display, and Chart within 300 milliseconds.
3. THE App SHALL display without horizontal scrolling or overlapping elements on viewport widths from 320px to 1920px.
4. THE App SHALL use a base font size of at least 16px for body text on viewport widths of 320px and above.
5. THE App SHALL provide interactive touch targets (buttons, links, form controls) with a minimum size of 44×44 CSS pixels on viewport widths of 320px to 768px.
